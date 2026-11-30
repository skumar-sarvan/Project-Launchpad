import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { lpDir } from './apply.ts';
import type { LibEntry } from './libscan.ts';
import { slugify } from './libscan.ts';

/**
 * A skill is what Launchpad knows about one UI library: its components, which one to use for which need, and the
 * rules for using it. CoreKit controls is built in. Others are taught from an installed package or a folder of docs.
 */

export const SkillManifestSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(/^[a-z][a-z0-9-]{1,40}$/, 'Use lower case letters, numbers and dashes.'),
  name: z.string().min(1).max(80),
  description: z.string().max(800),
  bundled: z.boolean().default(false),
  library: z.object({ package: z.string().max(214), version: z.string().max(40).nullable() }).nullable(),
  /** Package names. A project that depends on one of them gets this skill switched on. */
  detect: z.array(z.string().max(214)).max(10),
  /** Every UI control on a page must come from this library. */
  strict: z.boolean(),
  /** A "house style" skill: how one project is written. It is not a library, and it belongs to that project. */
  house: z.boolean().optional(),
  /** What the project looked like when a house style skill was learned (a short hash), to tell when it is out of date. */
  fingerprint: z.string().max(64).optional(),
  source: z.object({ type: z.enum(['bundled', 'package', 'docs']), label: z.string().max(300) }),
  stats: z.object({
    components: z.number().int().min(0),
    directives: z.number().int().min(0),
    pipes: z.number().int().min(0),
    services: z.number().int().min(0),
    docs: z.number().int().min(0),
  }),
  selectorPrefixes: z.array(z.string().max(30)).max(10),
  aiGuide: z.boolean(),
  learnedAt: z.string().optional(),
  layout: z.object({
    inventory: z.string().nullable(),
    docs: z.array(z.string()).max(6),
    guide: z.string().nullable(),
  }),
});
export type SkillManifest = z.infer<typeof SkillManifestSchema>;

/** One thing a library offers, in one shape, whatever the skill came from. */
export interface CatalogueEntry {
  selector: string;
  /** The page name, when the library's own inventory gives one. */
  slug?: string;
  className: string;
  kind: 'component' | 'directive' | 'pipe';
  standalone: boolean;
  module: string | null;
  cva: boolean;
  description: string | null;
  inputs: { name: string; type: string | null; required: boolean; description: string | null; alias?: string | null }[];
  outputs: { name: string; payload: string | null; description: string | null }[];
  contentSlots: string[];
}

/** The CoreKit wiki's inventory.json uses an older shape. This turns either shape into the same one. */
function toCatalogue(raw: any[]): CatalogueEntry[] {
  return raw.map((e) => ({
    selector: String(e.selector),
    slug: e.slug ? String(e.slug) : undefined,
    className: String(e.className ?? ''),
    kind: e.kind ?? (e.isDirective ? 'directive' : 'component'),
    standalone: !!e.standalone,
    module: e.module ?? null,
    cva: !!e.cva,
    description: e.description ?? (e.overview ? String(e.overview) : null) ?? null,
    inputs: (e.inputs ?? []).map((i: any) => ({
      name: String(i.name),
      type: i.type && i.type !== 'see component setter' ? String(i.type) : null,
      required: !!i.required,
      description: i.description ?? null,
      alias: i.alias ?? null,
    })),
    outputs: (e.outputs ?? []).map((o: any) => ({ name: String(o.name), payload: o.payload ?? null, description: o.description ?? null })),
    contentSlots: e.contentSlots ?? [],
  }));
}

export class SkillPack {
  readonly dir: string;
  readonly manifest: SkillManifest;
  private catalogueCache: CatalogueEntry[] | null = null;
  private docIndexCache: Map<string, string> | null = null;

  constructor(dir: string, manifest: SkillManifest) {
    this.dir = dir;
    this.manifest = manifest;
  }

  get id(): string {
    return this.manifest.id;
  }

  /** What the library offers, for the checks, the browser and the assistant. */
  catalogue(): CatalogueEntry[] {
    if (!this.catalogueCache) {
      const rel = this.manifest.layout.inventory;
      const file = rel ? path.join(this.dir, rel) : null;
      this.catalogueCache = file && fs.existsSync(file) ? toCatalogue(JSON.parse(fs.readFileSync(file, 'utf8'))) : [];
    }
    return this.catalogueCache;
  }

  /** The skill's own guide (which component for which need, rules). The bundled CoreKit skill's lives in the base instructions. */
  guide(): string {
    const rel = this.manifest.layout.guide;
    const file = rel ? path.join(this.dir, rel) : null;
    return file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  }

  private docIndex(): Map<string, string> {
    if (this.docIndexCache) return this.docIndexCache;
    const map = new Map<string, string>();
    for (const rel of this.manifest.layout.docs) {
      const dir = path.join(this.dir, rel);
      if (!fs.existsSync(dir)) continue;
      for (const f of fs.readdirSync(dir)) if (/\.(md|txt)$/i.test(f)) map.set(f.replace(/\.\w+$/, '').toLowerCase(), path.join(dir, f));
    }
    // A component's page can be found by any of its selectors, whichever one the page is named after.
    for (const e of this.catalogue()) {
      const selectors = e.selector.split(',').map((s) => s.trim().replace(/^\[|\]$/g, ''));
      const file = selectors.map((s) => map.get(s.toLowerCase()) ?? map.get(slugify(s))).find(Boolean) ?? (e.slug ? map.get(e.slug.toLowerCase()) : undefined);
      if (file) for (const s of selectors) map.set(s.toLowerCase(), file);
    }
    this.docIndexCache = map;
    return map;
  }

  docNames(): string[] {
    return [...new Set([...this.docIndex().values()].map((f) => path.basename(f).replace(/\.\w+$/, '')))].sort();
  }

  getDoc(name: string): { name: string; text: string } | null {
    const key = name.trim().toLowerCase().replace(/^<|>$/g, '').replace(/^\[|\]$/g, '').replace(/\.(md|txt)$/, '');
    const file = this.docIndex().get(key) ?? this.docIndex().get(slugify(key));
    return file ? { name: path.basename(file), text: fs.readFileSync(file, 'utf8') } : null;
  }
}

/* ------------------------------------------------------------------------------------------------ */

export interface SkillFiles {
  manifest: SkillManifest;
  guide: string;
  inventory: LibEntry[];
  /** Relative path (inside the skill folder) -> Markdown. */
  reference: Record<string, string>;
}

const MAX_SKILL_BYTES = 20 * 1024 * 1024;
const ALLOWED_FILE = /\.(md|json|txt)$/i;

export class SkillError extends Error {}

export interface ProjectSkillOverrides {
  enable: string[];
  disable: string[];
}

export class SkillStore {
  private readonly bundledDirs: string[];
  readonly userDir: string;

  /** @param bundledDirs folders that each hold one built-in skill (with a skill.json) */
  constructor(options: { bundledDirs: string[]; userDir: string }) {
    this.bundledDirs = options.bundledDirs;
    this.userDir = path.join(options.userDir, 'skills');
  }

  private readPack(dir: string): SkillPack | null {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, 'skill.json'), 'utf8'));
      return new SkillPack(dir, SkillManifestSchema.parse(raw));
    } catch {
      return null; // a skill folder that is damaged is left out rather than breaking everything
    }
  }

  list(): SkillPack[] {
    const bundled = this.bundledDirs.map((d) => this.readPack(d)).filter((p): p is SkillPack => !!p);
    const learned = fs.existsSync(this.userDir)
      ? fs
          .readdirSync(this.userDir, { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => this.readPack(path.join(this.userDir, e.name)))
          .filter((p): p is SkillPack => !!p)
          .sort((a, b) => a.manifest.name.localeCompare(b.manifest.name))
      : [];
    return [...bundled, ...learned.filter((l) => !bundled.some((b) => b.id === l.id))];
  }

  get(id: string): SkillPack | null {
    return this.list().find((p) => p.id === id) ?? null;
  }

  /** Every package name that switches a skill on. */
  detectNames(): string[] {
    return [...new Set(this.list().flatMap((p) => p.manifest.detect))];
  }

  /** The skills in use in a project: those its packages switch on, plus any the developer turned on, minus any turned off. */
  forProject(root: string): SkillPack[] {
    let deps: Record<string, string> = {};
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
      deps = { ...pkg.devDependencies, ...pkg.dependencies };
    } catch {
      /* a folder with no package.json uses no library */
    }
    const overrides = readOverrides(root);
    return this.list().filter((p) => {
      if (overrides.disable.includes(p.id)) return false;
      return overrides.enable.includes(p.id) || p.manifest.detect.some((d) => d in deps);
    });
  }

  /** Writes a taught skill into the developer's own skills folder (replacing an earlier one of the same name). */
  saveLearned(files: SkillFiles): SkillPack {
    const { manifest } = files;
    if (this.bundledDirs.some((d) => this.readPack(d)?.id === manifest.id)) throw new SkillError(`"${manifest.id}" is a built-in skill. Choose another name.`);
    const target = path.join(this.userDir, manifest.id);
    const temp = `${target}.tmp-${process.pid}`;
    fs.rmSync(temp, { recursive: true, force: true });
    fs.mkdirSync(temp, { recursive: true });
    let bytes = 0;
    const write = (rel: string, text: string) => {
      const dest = path.join(temp, rel);
      if (!dest.startsWith(temp + path.sep)) throw new SkillError('A file in the skill points outside its folder.');
      bytes += Buffer.byteLength(text);
      if (bytes > MAX_SKILL_BYTES) throw new SkillError('This skill is too large to save (over 20 MB). Teach it from fewer docs.');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, text, 'utf8');
    };
    try {
      write('skill.json', JSON.stringify(SkillManifestSchema.parse(manifest), null, 2));
      write('guide.md', files.guide);
      write('inventory.json', JSON.stringify(files.inventory));
      for (const [rel, text] of Object.entries(files.reference)) write(rel, text);
      fs.rmSync(target, { recursive: true, force: true });
      fs.renameSync(temp, target);
    } catch (e) {
      fs.rmSync(temp, { recursive: true, force: true });
      throw e;
    }
    return this.readPack(target)!;
  }

  /** Removes a taught skill. A built-in skill cannot be removed. */
  remove(id: string): boolean {
    const pack = this.get(id);
    if (!pack) return false;
    if (pack.manifest.bundled) throw new SkillError('A built-in skill cannot be removed.');
    fs.rmSync(pack.dir, { recursive: true, force: true });
    return true;
  }

  /** Copies a skill into a folder (for example a shared drive or a git repository), so a team can use the same one. */
  exportSkill(id: string, destFolder: string): string {
    const pack = this.get(id);
    if (!pack) throw new SkillError('That skill was not found.');
    if (!fs.existsSync(destFolder) || !fs.statSync(destFolder).isDirectory()) throw new SkillError(`The folder "${destFolder}" does not exist.`);
    const target = path.join(destFolder, pack.manifest.bundled ? `${pack.id}-skill` : pack.id);
    if (fs.existsSync(target)) throw new SkillError(`There is already a folder called "${path.basename(target)}" there. Remove it first, or choose another folder.`);
    fs.cpSync(pack.dir, target, { recursive: true, filter: (src) => !fs.lstatSync(src).isSymbolicLink() });
    return target;
  }

  /** Adds a skill from a folder that was exported earlier. The folder is checked first, because it may have come from anyone. */
  importSkill(folder: string): SkillPack {
    const manifestFile = path.join(folder, 'skill.json');
    if (!fs.existsSync(manifestFile)) throw new SkillError('That folder is not a Launchpad skill (there is no skill.json in it).');
    let manifest: SkillManifest;
    try {
      manifest = SkillManifestSchema.parse(JSON.parse(fs.readFileSync(manifestFile, 'utf8')));
    } catch {
      throw new SkillError('The skill.json in that folder is not valid.');
    }
    if (manifest.bundled) throw new SkillError('That is a built-in skill and cannot be imported.');
    if (this.bundledDirs.some((d) => this.readPack(d)?.id === manifest.id)) throw new SkillError(`"${manifest.id}" is the name of a built-in skill. Rename it in skill.json first.`);

    // Only plain text files, no links, nothing large.
    const files: string[] = [];
    let bytes = 0;
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isSymbolicLink()) throw new SkillError('The folder contains a link, so it was not imported.');
        if (e.isDirectory()) walk(full);
        else if (!ALLOWED_FILE.test(e.name)) throw new SkillError(`The folder contains "${e.name}", which a skill cannot include (only .md, .json and .txt).`);
        else {
          bytes += fs.statSync(full).size;
          if (bytes > MAX_SKILL_BYTES) throw new SkillError('The folder is over 20 MB, so it was not imported.');
          files.push(full);
        }
      }
    };
    walk(folder);

    const target = path.join(this.userDir, manifest.id);
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(target, { recursive: true });
    for (const f of files) {
      const dest = path.join(target, path.relative(folder, f));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(f, dest);
    }
    const pack = this.readPack(target);
    if (!pack) {
      fs.rmSync(target, { recursive: true, force: true });
      throw new SkillError('The skill could not be read after copying.');
    }
    return pack;
  }
}

/* ------------------------------------------------------------------------------------------------ */
/* Per-project switches, kept in the project's git-ignored .launchpad folder. */

export function readOverrides(root: string): ProjectSkillOverrides {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(root, '.launchpad', 'skills.json'), 'utf8'));
    return { enable: Array.isArray(raw.enable) ? raw.enable.map(String) : [], disable: Array.isArray(raw.disable) ? raw.disable.map(String) : [] };
  } catch {
    return { enable: [], disable: [] };
  }
}

/** Turns a skill on or off for one project, whether or not its package switches it on by itself. */
export function setProjectSkill(root: string, id: string, enabled: boolean): ProjectSkillOverrides {
  const current = readOverrides(root);
  const next = {
    enable: current.enable.filter((x) => x !== id),
    disable: current.disable.filter((x) => x !== id),
  };
  (enabled ? next.enable : next.disable).push(id);
  fs.writeFileSync(path.join(lpDir(root), 'skills.json'), JSON.stringify(next, null, 2));
  return next;
}

/* ------------------------------------------------------------------------------------------------ */

/** The skills that are libraries. A project's own house style is a skill too, but it is not a library. */
export function libraryPacks(skills: SkillPack[]): SkillPack[] {
  return skills.filter((s) => !s.manifest.house);
}

/** A reference page for one component, written from its typings. */
export function renderEntryPage(entry: LibEntry | CatalogueEntry, library: { package: string; version: string | null } | null): string {
  const lines: string[] = [`# ${entry.selector}`, ''];
  if (entry.description) lines.push(entry.description, '');
  const facts = [
    library ? `Library: \`${library.package}\`${library.version ? ` ${library.version}` : ''}` : null,
    `Kind: ${entry.kind}`,
    `Class: \`${entry.className}\``,
    entry.kind === 'pipe' ? null : entry.standalone ? 'Standalone: yes (add it to the component `imports`)' : entry.module ? `Standalone: no (import \`${entry.module}\`)` : 'Standalone: no',
    entry.kind === 'component' ? `Works with forms (formControlName, ngModel): ${entry.cva ? 'yes' : 'no'}` : null,
  ].filter(Boolean);
  lines.push(...facts.map((f) => `- ${f}`), '');
  if (entry.inputs.length) {
    lines.push('## Inputs', '', '| Input | Type | Required | Notes |', '| --- | --- | --- | --- |');
    for (const i of entry.inputs) lines.push(`| \`${i.name}\`${i.alias ? ` (alias \`${i.alias}\`)` : ''} | ${i.type ? `\`${i.type.replace(/\|/g, '\\|')}\`` : ''} | ${i.required ? 'yes' : ''} | ${(i.description ?? '').replace(/\|/g, '\\|')} |`);
    lines.push('');
  }
  if (entry.outputs.length) {
    lines.push('## Outputs', '', '| Event | Carries | Notes |', '| --- | --- | --- |');
    for (const o of entry.outputs) lines.push(`| \`${o.name}\` | ${o.payload ? `\`${o.payload.replace(/\|/g, '\\|')}\`` : ''} | ${(o.description ?? '').replace(/\|/g, '\\|')} |`);
    lines.push('');
  }
  if (entry.contentSlots.length) lines.push('## Content slots', '', ...entry.contentSlots.map((s) => `- \`${s}\``), '');
  lines.push('_Written from the library\'s typings. Only the inputs and outputs above exist._');
  return lines.join('\n');
}
