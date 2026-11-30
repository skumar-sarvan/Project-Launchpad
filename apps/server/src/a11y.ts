import fs from 'node:fs';
import path from 'node:path';

/**
 * Accessibility checks for Angular templates and styles. They read the source only (no browser), so they find the
 * mistakes that can be seen in the code: missing text alternatives, controls with no name, click handlers that a
 * keyboard cannot use, skipped heading levels, tables with no headers, a removed focus outline.
 * They never block a page. They are shown as things to look at, each with a plain-words fix.
 */

export interface A11yFinding {
  line: number;
  rule: string;
  message: string;
}

interface Tag {
  name: string;
  attrs: string;
  index: number;
  end: number;
}

const FORM_CK = /^ck-(input|select|multi-select|multi-select-2|textarea|checkbox|radio|date|time|date-time|datepicker|timepicker|upload|file-upload|toggle|switch|autocomplete|number|password|phone|mask)/;
const NON_INTERACTIVE = new Set(['div', 'span', 'li', 'td', 'tr', 'p', 'img', 'section', 'article', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'i', 'b', 'strong', 'em']);
const LABELLED_BY_CONTENT = new Set(['button', 'a']);

/** Reads tags with a quote-aware scan, so ">" inside a binding does not end a tag early. */
function tagsOf(html: string): Tag[] {
  const out: Tag[] = [];
  const re = /<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) out.push({ name: m[1].toLowerCase(), attrs: m[2], index: m.index, end: m.index + m[0].length });
  return out;
}

const has = (attrs: string, ...names: string[]) => names.some((n) => new RegExp(`(?:^|\\s)(?:\\[?(?:attr\\.)?${n}\\]?)(?==|\\s|$|/)`, 'i').test(attrs));
const value = (attrs: string, name: string): string | null => {
  const m = new RegExp(`(?:^|\\s)\\[?${name}\\]?\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attrs);
  return m ? (m[1] ?? m[2] ?? '') : null;
};

/** The text inside an element, up to its closing tag (nested tags of the same name are not followed). */
function innerText(html: string, tag: Tag): string {
  const close = html.indexOf(`</${tag.name}`, tag.end);
  const inner = close === -1 ? '' : html.slice(tag.end, close);
  return inner
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\{\{\s*[\s\S]*?\}\}/g, 'x') // a binding is text, even if its value is not known here
    .trim();
}

export function checkTemplateAccessibility(source: string): A11yFinding[] {
  const html = source.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
  const lineAt = (i: number) => html.slice(0, i).split('\n').length;
  const out: A11yFinding[] = [];
  const add = (index: number, rule: string, message: string) => out.push({ line: lineAt(index), rule, message });
  const tags = tagsOf(html);
  const labelFor = new Set(tags.filter((t) => t.name === 'label').map((t) => value(t.attrs, 'for')).filter((v): v is string => !!v));

  let lastHeading = 0;
  let h1Count = 0;
  for (const t of tags) {
    const { name, attrs } = t;
    const named = has(attrs, 'aria-label', 'aria-labelledby', 'title');

    if (name === 'img' && !has(attrs, 'alt') && !has(attrs, 'role')) {
      add(t.index, 'img-alt', 'Image has no alt text. Describe it with alt="…", or use alt="" if it is only decoration.');
    }
    if (name === 'iframe' && !has(attrs, 'title') && !named) add(t.index, 'iframe-title', 'This frame has no title, so a screen reader cannot say what it is.');

    if (LABELLED_BY_CONTENT.has(name) && !named && !innerText(html, t) && !has(attrs, 'label', 'text')) {
      add(t.index, `${name}-name`, name === 'a' ? 'Link has no text a screen reader can read. Add text or aria-label.' : 'Button has no text a screen reader can read. Add text or aria-label (an icon alone is not a name).');
    }
    if (name === 'ck-button' && !named && !has(attrs, 'text', 'label', 'title') && !innerText(html, t)) {
      add(t.index, 'button-name', 'This button has no text or label. An icon-only button needs an aria-label.');
    }
    if (name === 'a' && !has(attrs, 'href', 'routerLink')) add(t.index, 'link-target', 'A link with no destination. If it does something, make it a button.');

    if (has(attrs, '\\(click\\)') && NON_INTERACTIVE.has(name) && !(has(attrs, 'role') && has(attrs, 'tabindex')) && !has(attrs, '\\(keydown\\)', '\\(keyup\\)', '\\(keydown\\.enter\\)', '\\(keyup\\.enter\\)', '\\(keypress\\)')) {
      add(t.index, 'click-keyboard', `A <${name}> reacts to a click but not to the keyboard. Use a <button>, or add role="button", tabindex="0" and an Enter key handler.`);
    }
    const tab = value(attrs, 'tabindex');
    if (tab !== null && /^[1-9]\d*$/.test(tab.trim())) add(t.index, 'tabindex', 'A tabindex above 0 forces a keyboard order that is hard to keep right. Use 0, or none.');
    if (has(attrs, 'autofocus')) add(t.index, 'autofocus', 'autofocus moves a screen reader user\'s place without warning. Only use it where the page has one obvious field.');

    // Form fields need a name
    const isNativeField = name === 'select' || name === 'textarea' || (name === 'input' && !/^(hidden|submit|button|reset|image)$/i.test(value(attrs, 'type') ?? 'text'));
    if (isNativeField && !named) {
      const id = value(attrs, 'id');
      if (!(id && labelFor.has(id)) && !has(attrs, 'label')) add(t.index, 'field-label', `This <${name}> has no label. Add a <label for="…">, or aria-label. A placeholder is not a label.`);
    }
    if (FORM_CK.test(name) && !named && !has(attrs, 'label')) {
      add(t.index, 'field-label', `<${name}> has no label. Give it a label so every field is named for screen readers.`);
    }

    if (/^h[1-6]$/.test(name)) {
      const level = Number(name[1]);
      if (level === 1) h1Count++;
      if (lastHeading && level > lastHeading + 1) add(t.index, 'heading-order', `Heading jumps from h${lastHeading} to h${level}. Do not skip levels.`);
      if (!innerText(html, t) && !named) add(t.index, 'heading-empty', 'An empty heading. Remove it or give it text.');
      lastHeading = level;
    }
  }
  if (h1Count > 1) out.push({ line: 1, rule: 'h1-count', message: `This page has ${h1Count} h1 headings. Use one h1 for the page title.` });

  // A data table needs header cells
  const tables = tags.filter((t) => t.name === 'table');
  for (const table of tables) {
    const close = html.indexOf('</table', table.end);
    const inner = close === -1 ? '' : html.slice(table.end, close);
    if (!/<th[\s>]/i.test(inner) && !/role\s*=\s*["']presentation["']/i.test(table.attrs)) {
      add(table.index, 'table-headers', 'This table has no header cells (<th>), so a screen reader cannot tell what each column is.');
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

export function checkStylesAccessibility(source: string): A11yFinding[] {
  const out: A11yFinding[] = [];
  source.split('\n').forEach((line, i) => {
    if (/^\s*\/\//.test(line)) return;
    if (/outline\s*:\s*(none|0)\b/.test(line) && !/focus-visible|:focus-within/.test(line)) {
      out.push({ line: i + 1, rule: 'focus-outline', message: 'The focus outline is removed. Keep it, or replace it with another clear focus style, so keyboard users can see where they are.' });
    }
  });
  return out;
}

/** Findings for a whole file, whichever kind it is. Inline templates in components are checked too. */
export function checkFileAccessibility(rel: string, content: string): A11yFinding[] {
  const ext = path.extname(rel).slice(1);
  if (ext === 'html') {
    const found = checkTemplateAccessibility(content);
    if (/(^|\/)index\.html$/.test(rel) && !/<html[^>]*\blang\s*=/i.test(content)) found.unshift({ line: 1, rule: 'html-lang', message: 'The page has no language (<html lang="en-AU">), so screen readers may read it in the wrong voice.' });
    return found;
  }
  if (ext === 'scss' || ext === 'css') return checkStylesAccessibility(content);
  if (ext === 'ts') {
    const inline = /template\s*:\s*`([\s\S]*?)`/.exec(content);
    return inline ? checkTemplateAccessibility(inline[1]) : [];
  }
  return [];
}

/* ------------------------------------------------------------------------------------------------ */

export interface A11yFileReport {
  file: string;
  findings: A11yFinding[];
}

export interface A11yReport {
  scanned: number;
  files: A11yFileReport[];
  total: number;
  byRule: Record<string, number>;
  truncated: boolean;
}

const SKIP_DIRS = new Set(['node_modules', 'dist', '.angular', '.git', '.launchpad']);
const MAX_FILES = 600;

/** Looks through a project's pages and styles. Reads only; changes nothing. */
export function scanProjectAccessibility(root: string): A11yReport {
  const found: string[] = [];
  let truncated = false;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || SKIP_DIRS.has(entry.name)) continue;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(abs);
      else if (/\.(html|scss|css|component\.ts|ts)$/.test(entry.name)) {
        if (found.length >= MAX_FILES) truncated = true;
        else found.push(abs);
      }
    }
  };
  const src = path.join(root, 'src');
  if (fs.existsSync(src)) walk(src);

  const files: A11yFileReport[] = [];
  const byRule: Record<string, number> = {};
  let scanned = 0;
  for (const abs of found) {
    const rel = path.relative(root, abs).split(path.sep).join('/');
    if (/\.spec\.ts$/.test(rel)) continue;
    let text: string;
    try {
      if (fs.statSync(abs).size > 400_000) continue;
      text = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    scanned++;
    const findings = checkFileAccessibility(rel, text);
    if (!findings.length) continue;
    for (const f of findings) byRule[f.rule] = (byRule[f.rule] ?? 0) + 1;
    files.push({ file: rel, findings });
  }
  files.sort((a, b) => b.findings.length - a.findings.length);
  return { scanned, files, total: files.reduce((n, f) => n + f.findings.length, 0), byRule, truncated };
}
