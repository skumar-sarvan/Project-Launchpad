import fs from 'node:fs';
import path from 'node:path';

/**
 * Reads an Angular library's typings (.d.ts) and lists what it offers: components, directives, pipes and services,
 * with their inputs, outputs and the doc comments the authors wrote. Angular's compiler writes this in a fixed,
 * machine-readable form (ɵɵComponentDeclaration and friends), so nothing here is guessed.
 */

export interface LibInput {
  name: string;
  alias: string | null;
  type: string | null;
  required: boolean;
  signal: boolean;
  description: string | null;
}

export interface LibOutput {
  name: string;
  /** What the event carries, for example MouseEvent. */
  payload: string | null;
  description: string | null;
}

export interface LibEntry {
  kind: 'component' | 'directive' | 'pipe';
  className: string;
  selector: string;
  exportAs: string | null;
  standalone: boolean;
  /** The NgModule to import, for components that are not standalone. */
  module: string | null;
  /** Works with Angular forms (formControlName, ngModel). */
  cva: boolean;
  description: string | null;
  inputs: LibInput[];
  outputs: LibOutput[];
  contentSlots: string[];
}

export interface LibService {
  className: string;
  description: string | null;
  methods: { signature: string; description: string | null }[];
}

export interface DtsScan {
  entries: LibEntry[];
  services: LibService[];
  /** Names the library exports. Null if the typings do not say. */
  exported: Set<string> | null;
}

/* ------------------------------------------------------------------------------------------------ */
/* Small readers for TypeScript text */

/** Index of the "}" that closes the "{" at `open`. Skips strings and comments. */
export function matchBrace(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      const q = c;
      for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++;
    } else if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end < 0 ? src.length : end + 1;
    } else if (c === '/' && src[i + 1] === '/') {
      const end = src.indexOf('\n', i);
      i = end < 0 ? src.length : end;
    } else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

/** The comma-separated parts inside the "<...>" that starts at `lt`, and where it ends. */
export function genericArgs(src: string, lt: number): { args: string[]; end: number } | null {
  let depth = 0;
  let start = lt + 1;
  const args: string[] = [];
  for (let i = lt; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      const q = c;
      for (i++; i < src.length && src[i] !== q; i++) if (src[i] === '\\') i++;
    } else if (c === '<' || c === '{' || c === '[' || c === '(') depth++;
    else if (c === '>' && src[i - 1] === '=') continue; // the arrow in a function type
    else if (c === '>' || c === '}' || c === ']' || c === ')') {
      depth--;
      if (depth === 0) {
        args.push(src.slice(start, i).trim());
        return { args, end: i };
      }
    } else if (c === ',' && depth === 1) {
      args.push(src.slice(start, i).trim());
      start = i + 1;
    }
  }
  return null;
}

const unquote = (s: string | undefined) => (s ?? '').trim().replace(/^["']|["']$/g, '');

/** The first sentence of a doc comment, tidied. */
function tidyDoc(lines: string[]): string | null {
  const text = lines
    .map((l) => l.replace(/^\s*\/?\*+\/?\s?/, '').replace(/\*\/\s*$/, '').trim())
    .filter((l) => l && !l.startsWith('@'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;
  const sentence = /^(.+?[.!?])(\s|$)/.exec(text)?.[1] ?? text;
  return sentence.length > 240 ? sentence.slice(0, 237) + '...' : sentence;
}

function docBefore(src: string, index: number): string | null {
  const before = src.slice(Math.max(0, index - 2000), index).trimEnd();
  if (!before.endsWith('*/')) return null;
  const start = before.lastIndexOf('/**');
  return start < 0 ? null : tidyDoc(before.slice(start).split('\n'));
}

function cleanType(type: string | undefined): string | null {
  if (!type) return null;
  let t = type.replace(/\s+/g, ' ').trim();
  const signal = /(?:\w+\.)?(?:InputSignal|InputSignalWithTransform|ModelSignal)<([^,>]+(?:<[^>]*>)?)/.exec(t);
  if (signal) t = signal[1].trim();
  t = t.replace(/import\("[^"]+"\)\./g, '');
  return t.length > 120 ? t.slice(0, 117) + '...' : t;
}

interface Member {
  type: string | null;
  description: string | null;
}

/** Public properties, setters, getters and methods of a class body, with the doc comment above each. */
function readMembers(body: string): { props: Map<string, Member>; methods: { signature: string; description: string | null }[] } {
  const props = new Map<string, Member>();
  const methods: { signature: string; description: string | null }[] = [];
  let doc: string[] | null = null;
  let inDoc = false;
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (inDoc) {
      doc!.push(line);
      if (line.includes('*/')) inDoc = false;
      continue;
    }
    if (line.startsWith('/**')) {
      doc = [line];
      inDoc = !line.includes('*/');
      continue;
    }
    if (!line || line.startsWith('//') || /^(private|protected)\b/.test(line) || line.startsWith('static ') || line.startsWith('constructor')) {
      doc = null;
      continue;
    }
    const description = doc ? tidyDoc(doc) : null;
    doc = null;
    let m: RegExpExecArray | null;
    if ((m = /^set\s+(\w+)\(\s*\w+\??:\s*(.+?)\s*\);?$/.exec(line))) {
      props.set(m[1], { type: cleanType(m[2]), description: description ?? props.get(m[1])?.description ?? null });
    } else if ((m = /^get\s+(\w+)\(\):\s*(.+?);$/.exec(line))) {
      if (!props.has(m[1])) props.set(m[1], { type: cleanType(m[2]), description });
      else if (description && !props.get(m[1])!.description) props.get(m[1])!.description = description;
    } else if ((m = /^(?:readonly\s+)?(\w+)\??:\s*(.+?);$/.exec(line))) {
      props.set(m[1], { type: cleanType(m[2]), description });
    } else if ((m = /^(\w+)(?:<[^>]*>)?\((.*)\):\s*(.+?);$/.exec(line))) {
      if (!/^ng[A-Z]/.test(m[1]) && !m[1].startsWith('_')) methods.push({ signature: line.replace(/;$/, ''), description });
    }
  }
  return { props, methods };
}

/* ------------------------------------------------------------------------------------------------ */

const CLASS_HEADER = /^(export\s+)?declare\s+(?:abstract\s+)?class\s+(\w+)([^{]*)\{/gm;

/** Reads one typings file. */
export function parseDts(text: string): DtsScan {
  const entries: LibEntry[] = [];
  const services: LibService[] = [];
  const moduleOf = new Map<string, string>(); // class -> NgModule that declares it
  const listed = new Set<string>();
  let hasExportList = false;

  for (const m of text.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    hasExportList = true;
    for (const part of m[1].split(',')) {
      const local = part.trim().split(/\s+as\s+/)[0]?.trim();
      if (local) listed.add(local);
    }
  }

  CLASS_HEADER.lastIndex = 0;
  let h: RegExpExecArray | null;
  while ((h = CLASS_HEADER.exec(text))) {
    const [, exportKeyword, className, heading] = h;
    const open = h.index + h[0].length - 1;
    const close = matchBrace(text, open);
    if (close < 0) continue;
    const body = text.slice(open + 1, close);
    const classDescription = docBefore(text, h.index);
    if (exportKeyword) listed.add(className);

    const decl = /ɵɵ(Component|Directive|Pipe|NgModule|Injectable)Declaration</.exec(body);
    if (!decl) continue;
    const generics = genericArgs(body, decl.index + decl[0].length - 1);
    if (!generics) continue;
    const a = generics.args;

    if (decl[1] === 'NgModule') {
      for (const t of (a[1] ?? '').matchAll(/typeof\s+(\w+)/g)) if (!moduleOf.has(t[1])) moduleOf.set(t[1], className);
      continue;
    }
    if (decl[1] === 'Injectable') {
      const { methods } = readMembers(body);
      if (/^[A-Z]\w*(Service|Store|Client|Helper|Provider|Manager)\b/.test(className) || methods.length) {
        services.push({ className, description: classDescription, methods: methods.slice(0, 14) });
      }
      continue;
    }

    const members = readMembers(body);
    if (decl[1] === 'Pipe') {
      entries.push({
        kind: 'pipe', className, selector: unquote(a[1]), exportAs: null, standalone: /true/.test(a[2] ?? ''), module: null,
        cva: false, description: classDescription, inputs: [], outputs: [], contentSlots: [],
      });
      continue;
    }

    const inputs: LibInput[] = [];
    const inputsText = a[3] ?? '';
    // Newer typings: "name": { "alias": "x"; "required": false; "isSignal": true; }. Older: "name": "alias";
    for (const im of inputsText.matchAll(/"([^"]+)":\s*(\{[^}]*\}|"[^"]*")/g)) {
      const info = im[2];
      const alias = /"alias":\s*"([^"]*)"/.exec(info)?.[1] ?? (info.startsWith('"') ? unquote(info) : null);
      const member = members.props.get(im[1]);
      inputs.push({
        name: im[1],
        alias: alias && alias !== im[1] ? alias : null,
        type: member?.type ?? null,
        required: /"required":\s*true/.test(info),
        signal: /"isSignal":\s*true/.test(info),
        description: member?.description ?? null,
      });
    }
    const outputs: LibOutput[] = [];
    for (const om of (a[4] ?? '').matchAll(/"([^"]+)":\s*"([^"]*)"/g)) {
      const member = members.props.get(om[1]);
      const payload = /(?:EventEmitter|OutputEmitterRef|OutputRef)<(.+)>/.exec(member?.type ?? '')?.[1] ?? null;
      outputs.push({ name: om[1], payload: payload && payload !== 'void' ? payload : null, description: member?.description ?? null });
    }
    entries.push({
      kind: decl[1] === 'Component' ? 'component' : 'directive',
      className,
      selector: unquote(a[1]),
      exportAs: a[2] && a[2] !== 'never' ? unquote(a[2]) : null,
      standalone: decl[1] === 'Component' ? /^true$/.test((a[7] ?? '').trim()) : /^true$/.test((a[6] ?? '').trim()),
      module: null,
      cva: /\bControlValueAccessor\b/.test(heading),
      description: classDescription,
      inputs,
      outputs,
      contentSlots: [...(a[6] ?? '').matchAll(/"([^"]+)"/g)].map((s) => s[1]).filter(() => decl[1] === 'Component'),
    });
  }

  for (const e of entries) e.module = e.standalone ? null : (moduleOf.get(e.className) ?? null);
  return { entries, services, exported: hasExportList || listed.size ? listed : null };
}

/** Merges the results of several typings files. A name that appears twice is kept once. */
export function mergeScans(scans: DtsScan[]): DtsScan {
  const entries = new Map<string, LibEntry>();
  const services = new Map<string, LibService>();
  const exported = new Set<string>();
  let anyExports = false;
  for (const s of scans) {
    for (const e of s.entries) if (!entries.has(e.className)) entries.set(e.className, e);
    for (const sv of s.services) if (!services.has(sv.className)) services.set(sv.className, sv);
    if (s.exported) {
      anyExports = true;
      s.exported.forEach((n) => exported.add(n));
    }
  }
  const ex = anyExports ? exported : null;
  const keep = <T extends { className: string }>(x: T) => !ex || ex.has(x.className);
  return {
    entries: [...entries.values()].filter(keep).sort((a, b) => a.selector.localeCompare(b.selector)),
    services: [...services.values()].filter(keep).sort((a, b) => a.className.localeCompare(b.className)),
    exported: ex,
  };
}

/* ------------------------------------------------------------------------------------------------ */
/* Packages and folders on disk */

export interface PackageScan {
  name: string;
  version: string | null;
  description: string | null;
  homepage: string | null;
  peerDependencies: string[];
  readme: string;
  scan: DtsScan;
  typingsFiles: number;
}

export class ScanError extends Error {}

export const PACKAGE_NAME = /^(@[a-z0-9~][a-z0-9-._~]*\/)?[a-z0-9~][a-z0-9-._~]*$/;
const MAX_DTS_FILES = 4000;
const MAX_README = 40_000;

function walkFiles(dir: string, accept: (f: string) => boolean, limit: number, skipDirs = new Set(['node_modules', '.git', 'schematics'])): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (out.length >= limit) return;
      if (e.isDirectory()) {
        if (!skipDirs.has(e.name) && !e.name.startsWith('.')) walk(path.join(d, e.name));
      } else if (e.isFile() && accept(e.name)) out.push(path.join(d, e.name));
    }
  };
  walk(dir);
  return out;
}

/** Scans a package installed in a project's node_modules. */
export function scanPackage(projectRoot: string, pkgName: string): PackageScan {
  if (!PACKAGE_NAME.test(pkgName)) throw new ScanError(`"${pkgName}" is not a valid package name.`);
  const dir = path.join(projectRoot, 'node_modules', ...pkgName.split('/'));
  const pkgFile = path.join(dir, 'package.json');
  if (!fs.existsSync(pkgFile)) throw new ScanError(`${pkgName} is not installed in this project. Run npm install first.`);
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')) as Record<string, any>;

  const files = walkFiles(dir, (f) => f.endsWith('.d.ts') && !f.endsWith('.spec.d.ts'), MAX_DTS_FILES);
  if (!files.length) throw new ScanError(`${pkgName} has no typings (.d.ts files), so Launchpad cannot read what it offers. Teach it from the library's docs folder instead.`);
  const scan = mergeScans(files.map((f) => parseDts(fs.readFileSync(f, 'utf8'))));

  const readmeFile = ['README.md', 'readme.md', 'Readme.md'].map((n) => path.join(dir, n)).find((f) => fs.existsSync(f));
  return {
    name: pkg['name'] ?? pkgName,
    version: pkg['version'] ?? null,
    description: pkg['description'] ?? null,
    homepage: typeof pkg['homepage'] === 'string' ? pkg['homepage'] : null,
    peerDependencies: Object.keys(pkg['peerDependencies'] ?? {}),
    readme: readmeFile ? fs.readFileSync(readmeFile, 'utf8').slice(0, MAX_README) : '',
    scan,
    typingsFiles: files.length,
  };
}

export interface DocFile {
  rel: string;
  title: string;
  text: string;
}

export interface DocsScan {
  files: DocFile[];
  totalChars: number;
  truncated: boolean;
}

const MAX_DOC_FILES = 400;
const MAX_DOC_CHARS = 200_000;

/** Scans a folder of Markdown docs (a wiki, a docs site export). */
export function scanDocs(dir: string): DocsScan {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new ScanError(`The folder "${dir}" does not exist.`);
  const found = walkFiles(dir, (f) => /\.(md|mdx|txt)$/i.test(f), MAX_DOC_FILES + 1, new Set(['node_modules', '.git']));
  if (!found.length) throw new ScanError('There are no Markdown (.md) files in that folder.');
  const files: DocFile[] = found.slice(0, MAX_DOC_FILES).map((f) => {
    const text = fs.readFileSync(f, 'utf8').slice(0, MAX_DOC_CHARS);
    return { rel: path.relative(dir, f).replace(/\\/g, '/'), title: /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? path.basename(f).replace(/\.\w+$/, ''), text };
  });
  return { files, totalChars: files.reduce((n, f) => n + f.text.length, 0), truncated: found.length > MAX_DOC_FILES };
}

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
