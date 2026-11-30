import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { scanPages } from './pages.ts';
import { maskSecrets, readBlockReason } from './paths.ts';

/**
 * Reads a developer's own project to find out how it is written: the folder layout, the controls it uses most,
 * its habits (signals or not, how forms are built, how services are placed) and a few representative pages.
 * This is what turns an existing project into a "house style" skill, so new pages match what is already there.
 * Read only. Nothing in the project is changed.
 */

export interface ProjectStyle {
  name: string;
  dir: string;
  angularVersion: string | null;
  fileCount: number;
  pageCount: number;
  folders: string[];
  /** The elements used most in templates, for example ck-input (41). */
  topElements: { tag: string; count: number }[];
  /** Plain statements about habits, each backed by counts. */
  habits: string[];
  /** Pages to learn from: project-relative path and text. */
  samples: { rel: string; title: string; text: string }[];
  truncated: boolean;
}

const SKIP = new Set(['node_modules', 'dist', '.angular', '.git', '.launchpad']);
const MAX_FILES = 1500;

function walk(dir: string, out: string[]): boolean {
  let truncated = false;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink() || SKIP.has(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) truncated = walk(abs, out) || truncated;
    else if (/\.(ts|html|scss|css)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      if (out.length >= MAX_FILES) return true;
      out.push(abs);
    }
  }
  return truncated;
}

const read = (abs: string): string => {
  try {
    return fs.statSync(abs).size > 300_000 ? '' : fs.readFileSync(abs, 'utf8');
  } catch {
    return '';
  }
};

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * A short hash of what shapes a house style: the folders, the elements used most, the pages chosen as examples and how many pages
 * there are. It changes when the project has changed enough to be worth learning again, not with every edit.
 */
export function styleFingerprint(style: ProjectStyle): string {
  const basis = JSON.stringify({ folders: style.folders, tags: style.topElements.slice(0, 15).map((e) => e.tag), samples: style.samples.map((s) => s.title), pages: style.pageCount });
  return crypto.createHash('sha1').update(basis).digest('hex').slice(0, 16);
}

export function scanProjectStyle(root: string): ProjectStyle {
  const dir = path.resolve(root);
  const appDir = path.join(dir, 'src', 'app');
  if (!fs.existsSync(appDir)) throw new Error('This folder has no src/app, so there are no pages to learn from.');
  let pkg: { name?: string; dependencies?: Record<string, string> } = {};
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  } catch {
    /* a project without a readable package.json is still read */
  }
  const files: string[] = [];
  const truncated = walk(appDir, files);
  const rel = (abs: string) => path.relative(dir, abs).split(path.sep).join('/');

  // Folder layout: two levels under src/app
  const folders = new Set<string>();
  for (const f of files) {
    const parts = path.relative(appDir, f).split(path.sep).slice(0, -1);
    if (parts[0]) folders.add(parts.slice(0, 2).join('/'));
  }

  const tags = new Map<string, number>();
  let components = 0, standalone = 0, onPush = 0, signals = 0, injectFn = 0, ctorInject = 0, reactive = 0, templateDriven = 0, services = 0, lazyRoutes = 0, specs = 0, inlineTemplates = 0;
  let usesEnvironment = 0, httpInComponents = 0;
  for (const abs of files) {
    const r = rel(abs);
    const text = read(abs);
    if (!text) continue;
    if (r.endsWith('.spec.ts')) specs++;
    if (r.endsWith('.html')) {
      for (const m of text.matchAll(/<([a-z][\w-]*-[\w-]*)[\s>/]/g)) tags.set(m[1], (tags.get(m[1]) ?? 0) + 1);
      if (/\[\(ngModel\)\]/.test(text)) templateDriven++;
      if (/formGroup|formControlName/.test(text)) reactive++;
    }
    if (r.endsWith('.ts')) {
      if (/@Component\(/.test(text)) {
        components++;
        if (/standalone\s*:\s*false/.test(text)) {
          /* an NgModule component */
        } else standalone++;
        if (/ChangeDetectionStrategy\.OnPush/.test(text)) onPush++;
        if (/\bsignal\(|\bcomputed\(|\binput\(|\binput\.required\(/.test(text)) signals++;
        if (/\binject\(/.test(text)) injectFn++;
        else if (/constructor\s*\([^)]*(private|public|protected|readonly)\s/.test(text)) ctorInject++;
        if (/template\s*:\s*`/.test(text)) inlineTemplates++;
        if (/\bHttpClient\b/.test(text)) httpInComponents++;
      }
      if (/@Injectable\(/.test(text) && /\.service\.ts$/.test(r)) services++;
      if (/loadComponent\s*:|loadChildren\s*:/.test(text)) lazyRoutes++;
      if (/environments\/environment/.test(text)) usesEnvironment++;
    }
  }

  const topElements = [...tags].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([tag, count]) => ({ tag, count }));
  const habits: string[] = [];
  if (components) {
    habits.push(`${plural(components, 'component')}: ${pct(standalone, components)}% standalone, ${pct(onPush, components)}% use OnPush, ${pct(signals, components)}% use signals.`);
    if (injectFn || ctorInject) habits.push(injectFn >= ctorInject ? `Dependencies are taken with inject() (${plural(injectFn, 'component')}) rather than constructor parameters (${ctorInject}).` : `Dependencies are taken as constructor parameters (${plural(ctorInject, 'component')}) more than inject() (${injectFn}).`);
    if (inlineTemplates) habits.push(`${plural(inlineTemplates, 'component')} keep${inlineTemplates === 1 ? 's' : ''} the template inline; the rest use a separate .html file.`);
  }
  if (reactive || templateDriven) habits.push(reactive >= templateDriven ? `Forms are mostly reactive forms (${plural(reactive, 'template')}) rather than ngModel (${templateDriven}).` : `Forms are mostly template-driven with ngModel (${plural(templateDriven, 'template')}) rather than reactive forms (${reactive}).`);
  if (services) habits.push(`${plural(services, 'service')}. ${httpInComponents ? `${plural(httpInComponents, 'component')} use${httpInComponents === 1 ? 's' : ''} HttpClient directly.` : 'No component uses HttpClient directly: calls go through services.'}`);
  if (lazyRoutes) habits.push('Routes load pages lazily (loadComponent or loadChildren).');
  if (usesEnvironment) habits.push(`${plural(usesEnvironment, 'file')} read${usesEnvironment === 1 ? 's' : ''} the environment file for settings.`);
  habits.push(specs ? `${plural(specs, 'spec file')} (tests) ${specs === 1 ? 'is' : 'are'} kept next to the code.` : 'There are no spec files.');

  // A few pages to learn from: a routed form, a routed list or table, and a small routed page. Smallest first so they fit.
  const pages = scanPages(dir);
  const pick: typeof pages = [];
  const add = (p?: (typeof pages)[number]) => {
    if (p && !pick.includes(p)) pick.push(p);
  };
  const routed = pages.filter((p) => p.route);
  const pool = routed.length >= 3 ? routed : pages;
  add(pool.filter((p) => p.hasForm).sort((a, b) => a.lines - b.lines)[0]);
  add(pool.filter((p) => p.hasTable).sort((a, b) => a.lines - b.lines)[0]);
  add(pool.filter((p) => p.hasForm).sort((a, b) => b.lines - a.lines)[0]);
  add(pool.filter((p) => p.lines > 5).sort((a, b) => a.lines - b.lines)[0]);
  for (const p of pool) if (pick.length < 5) add(p);

  const samples = pick.slice(0, 5).map((p) => {
    const text = p.files
      .filter((f) => !f.endsWith('.scss') && !f.endsWith('.css'))
      .filter((f) => !readBlockReason(f))
      .map((f) => `// ${f}\n${maskSecrets(read(path.join(dir, f)).slice(0, 3500))}`)
      .join('\n\n');
    return { rel: p.files[0], title: `${p.name}${p.route ? ` (${p.route})` : ''}`, text };
  });

  return {
    name: pkg.name ?? path.basename(dir),
    dir,
    angularVersion: pkg.dependencies?.['@angular/core'] ?? null,
    fileCount: files.length,
    pageCount: pages.length,
    folders: [...folders].sort().slice(0, 40),
    topElements,
    habits,
    samples,
    truncated,
  };
}
