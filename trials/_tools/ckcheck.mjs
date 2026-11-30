// Prototype CK check. Usage: node ckcheck.mjs <wikiDir> <pagesDir>
// ERROR = must fix. WARN = verify against the control page.
import fs from 'node:fs';
import path from 'node:path';

const [wikiDir, pagesDir] = process.argv.slice(2);
const inv = JSON.parse(fs.readFileSync(path.join(wikiDir, '_meta/inventory.json'), 'utf8'));

const known = new Map(); // selector -> {inputs:Set, outputs:Set}
for (const c of inv) {
  const sels = c.selector.split(',').map(s => s.trim().replace(/^\[|\]$/g, ''));
  const inputs = new Set((c.inputs || []).map(i => i.name));
  const outputs = new Set((c.outputs || []).map(o => o.name));
  // add every backticked first-column name from the control's wiki page
  for (const s of [sels[0], c.slug]) {
    const f = path.join(wikiDir, 'controls', `${s}.md`);
    if (s && fs.existsSync(f)) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/^\| `([^`]+)`(?: \/ `([^`]+)`)? \|/gm)) {
        inputs.add(m[1]); if (m[2]) inputs.add(m[2]); outputs.add(m[1]);
      }
      break;
    }
  }
  for (const s of sels) known.set(s, { inputs, outputs, directive: c.isDirective });
}
const COMMON = new Set(['class', 'id', 'style', 'name', 'hidden', 'slot', 'role', 'tabindex', 'title', 'type', 'formControlName', 'formControl', 'ngModel', 'label', 'hint', 'tooltip', 'placeholder', 'required', 'disabled', 'hasMargin', 'formGroup', 'formGroupName', 'routerLink', 'click', 'ngSubmit', 'submit', 'ngClass', 'ngStyle', 'for', 'href', 'target', 'rel', 'novalidate', 'aria-live', 'aria-label', 'aria-current', 'aria-describedby', 'aria-busy', 'aria-hidden', 'autocomplete']);
const SOURCES = ['html', 'scss', 'ts'];
const out = []; let errors = 0, warns = 0;
const add = (lvl, file, msg) => { out.push(`${lvl.padEnd(5)} ${path.relative(pagesDir, file)}: ${msg}`); lvl === 'ERROR' ? errors++ : warns++; };

function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); }

function tags(html) {
  const res = []; const re = /<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g; let m;
  while ((m = re.exec(html))) res.push({ tag: m[1], attrs: m[2] });
  return res;
}
function attrNames(a) { a = a.replace(/=\s*("[^"]*"|'[^']*')/g, '=""'); return [...a.matchAll(/(?:^|\s)([\[\(\*#@][^\s=]*|[\w:.-]+)(?==|\s|$|\/)/g)].map(x => x[1]); }

for (const file of walk(pagesDir)) {
  const ext = path.extname(file).slice(1); if (!SOURCES.includes(ext)) continue;
  const src = fs.readFileSync(file, 'utf8');
  if (ext === 'html') {
    const html = src.replace(/<!--[\s\S]*?-->/g, '');
    for (const { tag, attrs } of tags(html)) {
      if (['input', 'select', 'textarea', 'button'].includes(tag)) add('ERROR', file, `raw <${tag}> not allowed`);
      if (/^(ck-|cy-)/.test(tag) || tag === 'tag-input' || (tag.startsWith('app-') && known.has(tag)) || known.has(tag)) {
        const k = known.get(tag);
        if (!k) { add('ERROR', file, `unknown CK selector <${tag}>`); continue; }
        for (const raw of attrNames(attrs)) {
          const isOut = raw.startsWith('(');
          const n = raw.replace(/^\[\(|\)\]$|^[\[\(\*#@]|[\]\)]$/g, '');
          if (raw.startsWith('#') || raw.startsWith('*') || raw.startsWith('@')) continue;
          if (COMMON.has(n) || n.startsWith('aria-') || n.startsWith('data-')) continue;
          if (isOut ? (k.outputs.has(n) || ['click', 'blur', 'focus'].includes(n)) : k.inputs.has(n)) continue;
          add('WARN', file, `<${tag}> ${isOut ? 'output' : 'input'} "${n}" not in wiki tables, verify on the control page`);
        }
      }
    }
  }
  if (ext === 'html' && /\.component\.html$/.test(file)) {
    const tsFile = file.replace(/\.html$/, '.ts');
    if (fs.existsSync(tsFile)) {
      const ts = fs.readFileSync(tsFile, 'utf8');
      const importsBlock = (ts.match(/imports:\s*\[([\s\S]*?)\]/) || [, ''])[1];
      const need = (re, sym, why) => { if (re.test(src) && !new RegExp(`\\b${sym}\\b`).test(importsBlock)) add('ERROR', file, `template uses ${why} but ${sym} is not in the component imports`); };
      need(/routerLink/, 'RouterLink', 'routerLink');
      need(/<router-outlet/, 'RouterOutlet', '<router-outlet>');
      need(/\|\s*async\b/, 'AsyncPipe', 'the async pipe');
      need(/\|\s*date\b/, 'DatePipe', 'the date pipe');
      need(/\|\s*currency\b/, 'CurrencyPipe', 'the currency pipe');
      need(/\|\s*number\b/, 'DecimalPipe', 'the number pipe');
      need(/\[ngClass\]/, 'NgClass', 'ngClass');
      need(/\[ngStyle\]/, 'NgStyle', 'ngStyle');
      need(/\[formGroup\]|formControlName|\[formControl\]/, 'ReactiveFormsModule', 'reactive forms');
      need(/\[\(ngModel\)\]/, 'FormsModule', 'ngModel');
      need(/<(app-ck-|ck-|cy-)/, 'CkControlsModule', 'CK elements');
      need(/<ck-side-nav|<app-side-nav-item/, 'SideNavModule', 'side nav');
    }
  }
  if (ext === 'scss') {
    src.split('\n').forEach((l, i) => {
      if (/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(l)) add('ERROR', file, `line ${i + 1} raw colour: ${l.trim()}`);
      if (/font-family\s*:(?!\s*var)/.test(l)) add('ERROR', file, `line ${i + 1} raw font: ${l.trim()}`);
      if (/(margin|padding|gap|border-radius)[\w-]*\s*:[^;]*\d+px/.test(l)) add('WARN', file, `line ${i + 1} pixel spacing/radius: ${l.trim()}`);
      for (const m of l.matchAll(/var\(--([\w-]+)/g)) if (!/^(bs|ck)-/.test(m[1])) add('WARN', file, `line ${i + 1} token --${m[1]} not from Bootstrap or CK, confirm it exists in the project tokens`);
    });
  }
  if (ext === 'ts') {
    if (/from\s+['"](@angular\/material|primeng|@ngneat|ng-zorro|@ng-select)/.test(src)) add('ERROR', file, 'non-CK UI library import');
    if (/\.component\.ts$/.test(file) && /HttpClient/.test(src)) add('ERROR', file, 'component uses HttpClient directly');
    if (/\.generated\./.test(file)) add('ERROR', file, 'generated file edited');
  }
}
console.log(out.join('\n') || 'no findings');
console.log(`\nSummary: ${errors} error(s), ${warns} warning(s) in ${pagesDir}`);
process.exit(errors ? 1 : 0);
