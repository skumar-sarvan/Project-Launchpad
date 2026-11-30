import fs from 'node:fs';
import path from 'node:path';
import { PathError, maskSecrets, readBlockReason, resolveInside, toPosix } from './paths.ts';

export class ProjectError extends Error {}

const SKIP_DIRS = new Set(['node_modules', '.git', '.angular', 'dist', '.launchpad', 'coverage', '.vscode', '.idea', 'out-tsc']);
const MAX_FILES = 400;
const MAX_READ_BYTES = 60_000;

/**
 * What Launchpad found in a folder, and so what it will do next:
 *  ready         an Angular project that uses a library Launchpad knows (CoreKit, or one it was taught): start prompting
 *  needs-library an Angular project that uses no library Launchpad knows: offer CoreKit, teaching it a library, or plain Angular
 *  empty       nothing in it: offer to create an Angular project
 *  not-angular files that are not an Angular project: offer a new project in a sub-folder
 */
export type FolderKind = 'ready' | 'needs-library' | 'empty' | 'not-angular';

export interface ProjectInfo {
  kind: FolderKind;
  /** The dependencies that switched a library skill on. */
  matchedDeps: string[];
  /** True when the folder has nothing in it (a .git folder alone still counts as empty). */
  isEmpty: boolean;
  /** A valid Angular project name made from the folder name. */
  suggestedName: string;
  root: string;
  name: string;
  isAngular: boolean;
  angularVersion: string | null;
  ckControlsDeclared: string | null;
  ckControlsInstalled: string | null;
  /** CkControlsModule.forRoot found in the source. */
  ckConfigured: boolean;
  /** <ck-toasts> found in a template. */
  hasToasts: boolean;
  /** The shared page styles (.lp-page) exist in the project. */
  hasPageStyles: boolean;
  /** The unsaved-changes guard exists in the project. */
  hasUnsavedGuard: boolean;
  hasSrcApp: boolean;
  fileCount: number;
  files: string[];
  warnings: string[];
}

function readJson(file: string): Record<string, any> | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Lists files under a project folder, skipping build output and packages. Paths use forward slashes. */
export function listProjectFiles(root: string, dir = 'src', limit = MAX_FILES): { files: string[]; truncated: boolean } {
  const start = resolveInside(root, dir);
  const out: string[] = [];
  let truncated = false;
  const walk = (abs: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return;
    }
    for (const e of entries) {
      if (out.length >= limit) {
        truncated = true;
        return;
      }
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(path.join(abs, e.name));
      } else if (e.isFile()) {
        out.push(toPosix(path.relative(root, path.join(abs, e.name))));
      }
    }
  };
  if (fs.existsSync(start) && fs.statSync(start).isDirectory()) walk(start);
  return { files: out, truncated };
}

/** Reads a file for the assistant. Secrets are masked, and files that can hold secrets are refused. */
export function readProjectFile(root: string, relative: string): { ok: true; text: string; truncated: boolean } | { ok: false; reason: string } {
  const blocked = readBlockReason(relative);
  if (blocked) return { ok: false, reason: blocked };
  let abs: string;
  try {
    abs = resolveInside(root, relative);
  } catch (e) {
    return { ok: false, reason: e instanceof PathError ? e.message : 'Invalid path.' };
  }
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return { ok: false, reason: `"${relative}" does not exist.` };
  const buf = fs.readFileSync(abs);
  if (buf.includes(0)) return { ok: false, reason: 'This looks like a binary file.' };
  const truncated = buf.length > MAX_READ_BYTES;
  return { ok: true, text: maskSecrets(buf.subarray(0, MAX_READ_BYTES).toString('utf8')), truncated };
}

function grepSource(root: string, files: string[], re: RegExp, limit = 250): boolean {
  let scanned = 0;
  for (const f of files) {
    if (!/\.(ts|html)$/.test(f)) continue;
    if (scanned++ >= limit) break;
    try {
      const abs = path.join(root, f);
      if (fs.statSync(abs).size > 200_000) continue;
      if (re.test(fs.readFileSync(abs, 'utf8'))) return true;
    } catch {
      /* unreadable file: ignore */
    }
  }
  return false;
}

/** Looks at a folder and says what it is. Throws ProjectError if it is not a usable folder. */
/** @param detect package names that mean "this project uses a library Launchpad knows" */
export function inspectProject(input: string, detect: string[] = ['@ck-core/ck-controls']): ProjectInfo {
  const cleaned = input.trim().replace(/^["']|["']$/g, '');
  if (!cleaned) throw new ProjectError('Enter the folder of the project.');
  const root = path.resolve(cleaned);
  if (!fs.existsSync(root)) throw new ProjectError(`The folder "${root}" does not exist.`);
  if (!fs.statSync(root).isDirectory()) throw new ProjectError(`"${root}" is a file, not a folder.`);
  const realRoot = fs.realpathSync(root);

  const pkg = readJson(path.join(realRoot, 'package.json'));
  const deps = { ...(pkg?.['devDependencies'] ?? {}), ...(pkg?.['dependencies'] ?? {}) } as Record<string, string>;
  const installedCk = readJson(path.join(realRoot, 'node_modules', '@ck-core', 'ck-controls', 'package.json'))?.['version'] as string | undefined;
  const { files, truncated } = listProjectFiles(realRoot, 'src');

  const warnings: string[] = [];
  const isAngular = !!deps['@angular/core'];
  if (!pkg) warnings.push('There is no package.json here. Is this the project folder?');
  else if (!isAngular) warnings.push('This does not look like an Angular project (no @angular/core).');
  const matchedDeps = detect.filter((d) => d in deps);
  if (isAngular && !matchedDeps.length) warnings.push('This project does not use a UI library Launchpad knows yet (CoreKit, or one it was taught).');
  const ckVersion = installedCk ?? deps['@ck-core/ck-controls']?.replace(/^[\^~]/, '');
  if (ckVersion && !ckVersion.startsWith('22.3.')) {
    warnings.push(`The project uses ck-controls ${ckVersion}. This assistant's knowledge is for 22.3.x, so some controls may not match.`);
  }
  if (!fs.existsSync(path.join(realRoot, 'src', 'app'))) warnings.push('There is no src/app folder.');
  if (truncated) warnings.push(`Only the first ${MAX_FILES} files of src/ are listed.`);

  const entries = fs.readdirSync(realRoot);
  const isEmpty = entries.every((n) => n === '.git');
  const kind: FolderKind = isEmpty ? 'empty' : isAngular && matchedDeps.length ? 'ready' : isAngular ? 'needs-library' : 'not-angular';

  return {
    kind,
    matchedDeps,
    isEmpty,
    suggestedName: suggestProjectName(path.basename(realRoot)),
    root: realRoot,
    name: (pkg?.['name'] as string | undefined) ?? path.basename(realRoot),
    isAngular,
    angularVersion: deps['@angular/core'] ?? null,
    ckControlsDeclared: deps['@ck-core/ck-controls'] ?? null,
    ckControlsInstalled: installedCk ?? null,
    ckConfigured: grepSource(realRoot, files, /CkControlsModule\s*\.\s*forRoot/),
    hasToasts: grepSource(realRoot, files, /<ck-toasts\b/),
    hasPageStyles: files.some((f) => f.endsWith('.scss')) && grepSource(realRoot, files.filter((f) => f.endsWith('.scss')), /\.lp-page\b/),
    hasUnsavedGuard: files.some((f) => /unsaved-changes\.guard\.ts$/.test(f)),
    hasSrcApp: fs.existsSync(path.join(realRoot, 'src', 'app')),
    fileCount: files.length,
    files,
    warnings,
  };
}

/** Turns a folder name into a name Angular accepts: lower case letters, numbers and dashes, starting with a letter. */
export function suggestProjectName(folder: string): string {
  const cleaned = folder.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!cleaned) return 'my-app';
  return /^[a-z]/.test(cleaned) ? cleaned : `app-${cleaned}`;
}

/** A short, factual summary of the project, given to the assistant as the first message. */
export function projectBrief(info: ProjectInfo, libraries: { name: string; package: string | null }[] = [], notes: string[] = []): string {
  const lines = [
    `Project: ${info.name}`,
    `Angular: ${info.angularVersion ?? 'not found'}`,
    `UI libraries in use (skills): ${libraries.length ? libraries.map((l) => (l.package ? `${l.name} (${l.package})` : l.name)).join(', ') : 'none Launchpad knows'}`,
    `@ck-core/ck-controls: declared ${info.ckControlsDeclared ?? 'no'}, installed ${info.ckControlsInstalled ?? 'no'}`,
    `CkControlsModule.forRoot configured: ${info.ckConfigured ? 'yes' : 'not found'}`,
    `<ck-toasts> in a template: ${info.hasToasts ? 'yes' : 'not found'}`,
    `Shared page styles (.lp-page) present: ${info.hasPageStyles ? 'yes' : 'no. Add templates/page-layout.scss if a page needs it'}`,
    `Unsaved-changes guard present: ${info.hasUnsavedGuard ? 'yes' : 'no. Add templates/unsaved-changes.guard.ts if a page needs it'}`,
  ];
  if (info.warnings.length) lines.push('Warnings:', ...info.warnings.map((w) => `- ${w}`));
  if (notes.length) lines.push('', ...notes);
  lines.push('', `Files under src/ (${info.fileCount}):`, ...info.files.slice(0, 250));
  return lines.join('\n');
}
