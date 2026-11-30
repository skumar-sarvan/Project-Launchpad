import fs from 'node:fs';
import path from 'node:path';
import type { Knowledge } from './knowledge.ts';
import type { SkillPack } from './skills.ts';
import { checkFileAccessibility } from './a11y.ts';
import { toPosix, writeBlockReason } from './paths.ts';

export interface ProposedFile {
  path: string;
  content: string;
}

export interface Finding {
  level: 'error' | 'warn';
  file: string;
  message: string;
}

interface Known {
  inputs: Set<string>;
  outputs: Set<string>;
}

/** Names that are fine on any element, so they are never reported as unknown inputs. */
const COMMON = new Set([
  'class', 'id', 'style', 'name', 'hidden', 'slot', 'role', 'tabindex', 'title', 'type', 'formControlName', 'formControl', 'ngModel',
  'label', 'hint', 'tooltip', 'placeholder', 'required', 'disabled', 'hasMargin', 'formGroup', 'formGroupName', 'formArrayName',
  'routerLink', 'click', 'ngSubmit', 'submit', 'ngClass', 'ngStyle', 'for', 'href', 'target', 'rel', 'novalidate', 'autocomplete',
]);

/** Directives and pipes used in a template, and the symbol the component must import for each. */
const GENERIC_IMPORT_RULES: { re: RegExp; symbol: string; why: string }[] = [
  { re: /routerLink/, symbol: 'RouterLink', why: 'routerLink' },
  { re: /<router-outlet/, symbol: 'RouterOutlet', why: '<router-outlet>' },
  { re: /\|\s*async\b/, symbol: 'AsyncPipe', why: 'the async pipe' },
  { re: /\|\s*date\b/, symbol: 'DatePipe', why: 'the date pipe' },
  { re: /\|\s*currency\b/, symbol: 'CurrencyPipe', why: 'the currency pipe' },
  { re: /\|\s*number\b/, symbol: 'DecimalPipe', why: 'the number pipe' },
  { re: /\[ngClass\]/, symbol: 'NgClass', why: 'ngClass' },
  { re: /\[ngStyle\]/, symbol: 'NgStyle', why: 'ngStyle' },
  { re: /\[formGroup\]|formControlName|\[formControl\]/, symbol: 'ReactiveFormsModule', why: 'reactive forms' },
  { re: /\[\(ngModel\)\]/, symbol: 'FormsModule', why: 'ngModel' },
];

/** Only for projects that use the CoreKit controls. */
const CK_IMPORT_RULES: { re: RegExp; symbol: string; why: string }[] = [
  { re: /<(app-ck-|ck-|cy-)/, symbol: 'CkControlsModule', why: 'CK elements' },
  { re: /<ck-side-nav|<app-side-nav-item/, symbol: 'SideNavModule', why: 'side nav' },
];

/** UI libraries a project must not mix in, unless one of them is the library the project uses. */
const OTHER_UI_LIBRARIES = ['@angular/material', 'primeng', '@ngneat', 'ng-zorro-antd', 'ng-zorro', '@ng-select', '@syncfusion', '@progress/kendo'];

const RAW_CONTROLS = ['input', 'select', 'textarea', 'button'];

/** What the checks need to know about the libraries a project uses. */
interface Context {
  known: Map<string, Known>;
  /** CoreKit is one of the project's libraries (or nothing else is known). */
  ckActive: boolean;
  /** Every UI control must come from the library, so plain HTML form controls are refused. */
  strict: boolean;
  /** Element name prefixes of taught libraries, for spotting a component that does not exist. */
  prefixes: string[];
  /** Attribute selectors of taught libraries (for example matInput), which make a plain <input> a library control. */
  libAttrs: Set<string>;
  forbiddenImports: RegExp;
  libraryNames: string;
}

function forbiddenImportsFor(allowed: string[]): RegExp {
  const banned = OTHER_UI_LIBRARIES.filter((lib) => !allowed.some((a) => a.startsWith(lib) || lib.startsWith(a)));
  const escaped = banned.map((l) => l.replace(/[/@.-]/g, '\\$&'));
  return new RegExp(`from\\s+['"](${escaped.join('|')})`);
}

/** Checks proposed files against the libraries' reference pages and the rules, before a developer sees them. */
export class Guard {
  private readonly known = new Map<string, Known>();
  private readonly learnedCache = new Map<string, { known: Map<string, Known>; attrs: Set<string> }>();

  constructor(knowledge: Knowledge) {
    const refDir = path.join(knowledge.skillDir, 'reference', 'controls');
    for (const c of knowledge.loadInventory()) {
      const selectors = c.selector.split(',').map((s) => s.trim().replace(/^\[|\]$/g, ''));
      const inputs = new Set((c.inputs ?? []).map((i) => i.name));
      const outputs = new Set((c.outputs ?? []).map((o) => o.name));
      // The wiki pages list more inputs than the static inventory (setters are under-counted), so read them too.
      for (const s of [selectors[0], c.slug]) {
        const file = s && path.join(refDir, `${s}.md`);
        if (file && fs.existsSync(file)) {
          for (const m of fs.readFileSync(file, 'utf8').matchAll(/^\| `([^`]+)`(?: \/ `([^`]+)`)? \|/gm)) {
            inputs.add(m[1]);
            if (m[2]) inputs.add(m[2]);
            outputs.add(m[1]);
          }
          break;
        }
      }
      for (const s of selectors) this.known.set(s, { inputs, outputs });
    }
  }

  /** What a taught library offers, read from its catalogue. Cached until the library is taught again. */
  private learned(pack: SkillPack): { known: Map<string, Known>; attrs: Set<string> } {
    const key = `${pack.id}:${pack.manifest.learnedAt ?? ''}`;
    const cached = this.learnedCache.get(key);
    if (cached) return cached;
    const known = new Map<string, Known>();
    const attrs = new Set<string>();
    for (const e of pack.catalogue()) {
      const inputs = new Set(e.inputs.flatMap((i) => [i.name, ...(i.alias ? [i.alias] : [])]));
      const outputs = new Set(e.outputs.map((o) => o.name));
      for (const selector of e.selector.split(',').map((s) => s.trim())) {
        if (/^[a-z][\w-]*$/.test(selector)) known.set(selector, { inputs, outputs });
        for (const a of selector.matchAll(/\[([\w-]+)/g)) attrs.add(a[1]);
      }
    }
    const result = { known, attrs };
    this.learnedCache.set(key, result);
    return result;
  }

  private context(skills: SkillPack[], plain = false): Context {
    if (plain) {
      // No library: standard Angular. No CoreKit rules, plain controls are fine, and no library is off limits.
      return { known: new Map(), ckActive: false, strict: false, prefixes: [], libAttrs: new Set(), forbiddenImports: /(?!)/, libraryNames: 'plain Angular' };
    }
    const ckActive = skills.length === 0 || skills.some((s) => s.id === 'corekit');
    const learned = skills.filter((s) => s.id !== 'corekit');
    const named = learned.filter((s) => !s.manifest.bundled && !s.manifest.house);
    const known = new Map<string, Known>(ckActive ? this.known : []);
    const libAttrs = new Set<string>();
    for (const pack of learned) {
      const l = this.learned(pack);
      l.known.forEach((v, k) => known.set(k, v));
      l.attrs.forEach((a) => libAttrs.add(a));
    }
    return {
      known,
      ckActive,
      strict: skills.length === 0 || skills.some((s) => s.manifest.strict),
      prefixes: learned.flatMap((s) => s.manifest.selectorPrefixes),
      libAttrs,
      forbiddenImports: forbiddenImportsFor(learned.flatMap((s) => s.manifest.detect)),
      libraryNames: named.length ? named.map((s) => s.manifest.name).join(' or ') : '@ck-core/ck-controls',
    };
  }

  /**
   * @param files the proposed files
   * @param readExisting reads a project file that is not part of the proposal (for the sibling .ts of a template)
   * @param skills the libraries the project uses. With none given, the checks are the CoreKit ones.
   * @param plain the project deliberately uses no library: standard Angular rules only
   */
  check(files: ProposedFile[], readExisting: (rel: string) => string | null = () => null, skills: SkillPack[] = [], plain = false): Finding[] {
    const out: Finding[] = [];
    const ctx = this.context(skills, plain);
    const byPath = new Map(files.map((f) => [toPosix(f.path), f.content]));
    const add = (level: Finding['level'], file: string, message: string) => out.push({ level, file, message });

    for (const f of files) {
      const rel = toPosix(f.path);
      const blocked = writeBlockReason(rel);
      if (blocked) add('error', rel, `Cannot write this file. ${blocked}`);
      const ext = path.extname(rel).slice(1);
      for (const a of checkFileAccessibility(rel, f.content)) add('warn', rel, `Accessibility, line ${a.line}: ${a.message}`);

      if (ext === 'html') this.checkTemplate(rel, f.content, siblingTs(rel, byPath, readExisting), add, ctx);
      if (ext === 'scss' || ext === 'css') this.checkStyles(rel, f.content, add);
      if (ext === 'ts') {
        if (ctx.forbiddenImports.test(f.content)) {
          add('error', rel, ctx.ckActive && ctx.libraryNames === '@ck-core/ck-controls' ? 'Imports a non-CK UI library. Use @ck-core/ck-controls.' : `Imports a UI library other than the one this project uses. Use ${ctx.libraryNames}.`);
        }
        if (/\.component\.ts$/.test(rel) && /\bHttpClient\b/.test(f.content)) {
          add('error', rel, 'A component uses HttpClient directly. Call a service that does.');
        }
        const inline = /template\s*:\s*`([\s\S]*?)`/.exec(f.content);
        if (inline) this.checkTemplate(rel, inline[1], f.content, add, ctx);
        const styles = /styles\s*:\s*\[\s*`([\s\S]*?)`\s*\]/.exec(f.content);
        if (styles) this.checkStyles(rel, styles[1], add);
      }
    }
    return out;
  }

  private checkTemplate(file: string, source: string, ts: string | null, add: (l: Finding['level'], f: string, m: string) => void, ctx: Context): void {
    const html = source.replace(/<!--[\s\S]*?-->/g, '');
    for (const { tag, attrs } of tagsOf(html)) {
      if (ctx.strict && RAW_CONTROLS.includes(tag)) {
        // A plain <button matButton> is a library control, because the library's attribute makes it one.
        const isLibraryControl = attrNames(attrs).some((a) => ctx.libAttrs.has(a.replace(/^\[|\]$/g, '')));
        if (!isLibraryControl) add('error', file, `Raw <${tag}> is not allowed. Use the ${ctx.libraryNames === '@ck-core/ck-controls' ? 'CK' : "library's"} control.`);
      }
      const ckPrefixed = ctx.ckActive && (/^(ck-|cy-)/.test(tag) || tag === 'tag-input');
      const learnedPrefixed = ctx.prefixes.some((p) => tag.startsWith(p));
      const k = ctx.known.get(tag);
      if (!k && !ckPrefixed && !learnedPrefixed) continue;
      if (!k) {
        if (ckPrefixed) add('error', file, `Unknown CK selector <${tag}>. It is not in the wiki.`);
        else add('warn', file, `<${tag}> is not in the library's reference pages. Check that it exists.`);
        continue;
      }
      for (const raw of attrNames(attrs)) {
        if (/^[*#@]/.test(raw)) continue;
        const isOutput = raw.startsWith('(');
        const name = raw.replace(/^\[\(|\)\]$|^[[(]|[\])]$/g, '');
        if (COMMON.has(name) || name.startsWith('aria-') || name.startsWith('data-')) continue;
        if (isOutput ? k.outputs.has(name) || ['click', 'blur', 'focus'].includes(name) : k.inputs.has(name)) continue;
        add('warn', file, `<${tag}> ${isOutput ? 'output' : 'input'} "${name}" is not in the reference pages. Check the component's page.`);
      }
    }
    if (ts !== null) {
      const imports = (/imports\s*:\s*\[([\s\S]*?)\]/.exec(ts) ?? [, ''])[1] ?? '';
      for (const rule of ctx.ckActive ? [...GENERIC_IMPORT_RULES, ...CK_IMPORT_RULES] : GENERIC_IMPORT_RULES) {
        if (rule.re.test(html) && !new RegExp(`\\b${rule.symbol}\\b`).test(imports)) {
          add('error', file, `The template uses ${rule.why}, but ${rule.symbol} is not in the component's imports.`);
        }
      }
    }
  }

  private checkStyles(file: string, source: string, add: (l: Finding['level'], f: string, m: string) => void): void {
    source.split('\n').forEach((line, i) => {
      const n = i + 1;
      if (/^\s*\/\//.test(line)) return;
      if (/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(line)) add('error', file, `Line ${n}: raw colour. Use a token or Bootstrap/CK variable. ${line.trim()}`);
      if (/font-family\s*:(?!\s*var)/.test(line)) add('error', file, `Line ${n}: raw font. ${line.trim()}`);
      if (/(margin|padding|gap|border-radius)[\w-]*\s*:[^;]*\d+px/.test(line)) add('warn', file, `Line ${n}: pixel spacing or radius. Prefer a token or a Bootstrap utility class. ${line.trim()}`);
      for (const m of line.matchAll(/var\(--([\w-]+)/g)) {
        if (!/^(bs|ck|lp)-/.test(m[1])) add('warn', file, `Line ${n}: variable --${m[1]} is not from Bootstrap or CK. Confirm it exists in the project.`);
      }
    });
  }
}

function siblingTs(htmlRel: string, byPath: Map<string, string>, readExisting: (rel: string) => string | null): string | null {
  if (!/\.component\.html$/.test(htmlRel)) return null;
  const tsRel = htmlRel.replace(/\.html$/, '.ts');
  return byPath.get(tsRel) ?? readExisting(tsRel);
}

/** Reads tags with a quote-aware scan, so ">" inside a binding does not end a tag early. */
function tagsOf(html: string): { tag: string; attrs: string }[] {
  const out: { tag: string; attrs: string }[] = [];
  const re = /<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) out.push({ tag: m[1], attrs: m[2] });
  return out;
}

function attrNames(attrs: string): string[] {
  const stripped = attrs.replace(/=\s*("[^"]*"|'[^']*')/g, '=""');
  return [...stripped.matchAll(/(?:^|\s)([[(*#@][^\s=]*|[\w:.-]+)(?==|\s|$|\/)/g)].map((x) => x[1]);
}

export function summarise(findings: Finding[]): { errors: number; warnings: number } {
  return { errors: findings.filter((f) => f.level === 'error').length, warnings: findings.filter((f) => f.level === 'warn').length };
}
