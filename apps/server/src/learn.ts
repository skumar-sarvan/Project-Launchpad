import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { type DocsScan, type LibEntry, type PackageScan, ScanError, scanDocs, scanPackage, slugify } from './libscan.ts';
import { type ModelCaller, friendlyError } from './modelcall.ts';
import { type ProjectStyle, scanProjectStyle, styleFingerprint } from './projectstyle.ts';
import { type SkillFiles, type SkillManifest, SkillError, renderEntryPage } from './skills.ts';

/** Teaches Launchpad a new library: reads it, writes reference pages from what it finds, and asks Claude for the judgement parts. */

export type LearnSource =
  | { type: 'package'; projectPath: string; package: string }
  | { type: 'docs'; path: string; package?: string }
  /** The developer's own project: learn how it is written, so new pages match. */
  | { type: 'project'; path: string };

export interface SourceSummary {
  kind: 'package' | 'docs' | 'project';
  name: string;
  version: string | null;
  description: string | null;
  components: number;
  directives: number;
  pipes: number;
  services: number;
  docs: number;
  typingsFiles: number;
  hasReadme: boolean;
  sample: string[];
  notes: string[];
}

export type LearnEvent =
  | { type: 'step'; id: 'scan' | 'write' | 'finish'; label: string; state: 'running' | 'done' | 'failed' | 'skipped' }
  | { type: 'draft'; draft: DraftView }
  | { type: 'failed'; message: string };

export interface DraftView {
  draftId: string;
  manifest: SkillManifest;
  guide: string;
  aiUsed: boolean;
  notes: string[];
  sample: { selector: string; kind: string }[];
}

interface Draft extends SkillFiles {
  aiUsed: boolean;
  notes: string[];
}

/* ------------------------------------------------------------------------------------------------ */

type Scanned = { kind: 'package'; scan: PackageScan } | { kind: 'docs'; scan: DocsScan; dir: string; package: string | null } | { kind: 'project'; style: ProjectStyle };

function scanSource(source: LearnSource): Scanned {
  if (source.type === 'package') return { kind: 'package', scan: scanPackage(source.projectPath, source.package) };
  if (source.type === 'project') return { kind: 'project', style: scanProjectStyle(source.path) };
  const dir = path.resolve(source.path);
  return { kind: 'docs', scan: scanDocs(dir), dir, package: source.package?.trim() || null };
}

/** A quick look, with no AI, so the developer can check it found the right thing before anything is written. */
export function summariseSource(source: LearnSource): SourceSummary {
  const s = scanSource(source);
  if (s.kind === 'package') {
    const { scan } = s.scan;
    const count = (k: LibEntry['kind']) => scan.entries.filter((e) => e.kind === k).length;
    const notes: string[] = [];
    if (!scan.entries.length) notes.push('No components were found in the typings. This may not be an Angular library, or it may be built in a way Launchpad cannot read. A docs folder will work instead.');
    if (!s.scan.readme) notes.push('This package has no README, so the guide will rely on the typings alone.');
    return {
      kind: 'package', name: s.scan.name, version: s.scan.version, description: s.scan.description,
      components: count('component'), directives: count('directive'), pipes: count('pipe'), services: scan.services.length,
      docs: 0, typingsFiles: s.scan.typingsFiles, hasReadme: !!s.scan.readme, sample: scan.entries.slice(0, 8).map((e) => e.selector), notes,
    };
  }
  if (s.kind === 'project') {
    const st = s.style;
    return {
      kind: 'project', name: st.name, version: null, description: `How ${st.name} is written: ${st.pageCount} pages in ${st.fileCount} files.`,
      components: st.pageCount, directives: 0, pipes: 0, services: 0, docs: st.samples.length, typingsFiles: 0, hasReadme: false,
      sample: st.topElements.slice(0, 8).map((e) => `${e.tag} (${e.count})`),
      notes: [
        ...st.habits.slice(0, 4),
        ...(st.samples.length ? [] : ['No pages were found to learn from, so the guide will only describe the folders and habits.']),
        ...(st.truncated ? ['Only the first 1500 files were read.'] : []),
      ],
    };
  }
  return {
    kind: 'docs', name: path.basename(s.dir), version: null, description: null,
    components: 0, directives: 0, pipes: 0, services: 0, docs: s.scan.files.length, typingsFiles: 0, hasReadme: false,
    sample: s.scan.files.slice(0, 8).map((f) => f.title),
    notes: [
      ...(s.scan.truncated ? ['Only the first 400 documents were read.'] : []),
      ...(s.package ? [] : ['No package name was given, so this skill will not switch on by itself. You can turn it on for a project by hand.']),
    ],
  };
}

export interface Candidate {
  name: string;
  version: string | null;
  isAngularLibrary: boolean;
  hasTypings: boolean;
}

/** The libraries a project has installed, so the developer can pick one to teach Launchpad. */
export function listCandidates(projectRoot: string): Candidate[] {
  let deps: Record<string, string> = {};
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
    deps = { ...pkg.devDependencies, ...pkg.dependencies };
  } catch {
    return [];
  }
  const out: Candidate[] = [];
  for (const name of Object.keys(deps)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'node_modules', ...name.split('/'), 'package.json'), 'utf8'));
      const peers = Object.keys(pkg.peerDependencies ?? {});
      out.push({
        name,
        version: pkg.version ?? null,
        isAngularLibrary: peers.includes('@angular/core') && !name.startsWith('@angular/'),
        hasTypings: !!(pkg.types || pkg.typings),
      });
    } catch {
      /* not installed: left out */
    }
  }
  return out.filter((c) => c.hasTypings).sort((a, b) => Number(b.isAngularLibrary) - Number(a.isAngularLibrary) || a.name.localeCompare(b.name));
}

/* ------------------------------------------------------------------------------------------------ */

const GuideInput = z.object({
  summary: z.string().max(600),
  selectionGuide: z.string().max(14000),
  conventions: z.string().max(10000),
  fieldMapping: z.string().max(8000).default(''),
  rules: z.array(z.string().max(300)).max(14),
  gaps: z.array(z.string().max(200)).max(12).default([]),
});
type GuideInput = z.infer<typeof GuideInput>;

const GUIDE_SYSTEM = `You are helping Launchpad, a tool that builds Angular pages for developers, learn a UI library it has not seen before.
You are given what could be read from the library: its components, directives and pipes with their inputs and outputs (read from the typings, so these are facts), and possibly its README and documentation.

Write the knowledge a developer's assistant needs to use this library correctly, then call save_skill_guide once.

Rules:
- Only state things the material supports. If something is not in the material, say it is unknown rather than guessing. Never invent a component, input or output.
- Use the exact selectors and input names from the material.
- selectionGuide: a Markdown table "I need ... | Use | Notes" covering the common needs (text, choices, dates, buttons, dialogs, tables, navigation, feedback, files), using only components that exist.
- conventions: how to set the library up and import it (note which components are standalone and which need a module), how forms bind (formControlName, ngModel) for form components, how theming works if the material says, accessibility notes, and gotchas.
- fieldMapping: for form libraries, which component to use for each kind of field (text, email, number, date, select, multi-select, checkbox, radio, toggle, file, textarea, password) and how to add validation. Leave it empty if the library has no form components.
- rules: 6 to 12 short hard rules for building pages with this library, each a single sentence.
- gaps: common page needs the library does not seem to cover (for example a data table or a stepper), so the assistant can raise them early.
- Use Australian English. Plain, short sentences.`;

const HOUSE_SYSTEM = `You are helping Launchpad, a tool that builds Angular pages for developers, learn how one developer's existing project is written, so that new pages match it.
You are given facts measured from the project (folders, the elements used most, habits with counts) and a few of its real pages.

Write a "house style" guide for the developer's assistant, then call save_skill_guide once.

Rules:
- Only state what the material shows. Quote real file and folder names. If you are not sure, say so. Never invent a convention.
- summary: one or two sentences on what kind of project this is and how it is built.
- selectionGuide: a Markdown table "I need ... | Do this | Copy from" that maps common page types (list, form, detail, wizard, dashboard, sign in) to the sample page that is closest, and the controls it uses. Use only pages and elements in the material.
- conventions: the project's habits as instructions: folder layout and where new files go, file and class naming, component style (standalone, signals, OnPush, inject()), how forms and validation are done, where API calls live, how settings are read, how tests are kept.
- fieldMapping: how form fields are built in this project (which element for which kind of field). Leave it empty if the material has no forms.
- rules: 6 to 12 short rules a new page must follow to look like it belongs, each one sentence.
- gaps: things a new page may need that the project has no example of.
- Use Australian English. Plain, short sentences.`;

export function guideTool() {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(GuideInput) as Record<string, unknown>;
  return { name: 'save_skill_guide', description: 'Save the guide for this library. Call it once, with everything.', input_schema: schema };
}

/** What Claude is shown. Kept inside a budget, so a large library does not become a large bill. */
export function buildMaterial(s: Scanned, name: string): string {
  const parts: string[] = [`Library: ${name}`];
  if (s.kind === 'package') {
    const p = s.scan;
    parts.push(`Package: ${p.name}${p.version ? ` ${p.version}` : ''}`, p.description ? `Description: ${p.description}` : '', p.peerDependencies.length ? `Peer dependencies: ${p.peerDependencies.join(', ')}` : '');
    if (p.readme) parts.push('\n## README\n' + p.readme.slice(0, 14000));
    const lines = p.scan.entries.slice(0, 160).map((e) => {
      const how = e.kind === 'pipe' ? 'pipe' : e.standalone ? `${e.kind}, standalone` : `${e.kind}, import ${e.module ?? 'its module'}`;
      const inputs = e.inputs.slice(0, 18).map((i) => `${i.name}${i.type ? `: ${i.type}` : ''}${i.required ? ' (required)' : ''}`).join(', ');
      const outputs = e.outputs.map((o) => o.name).join(', ');
      return `- ${e.selector} (${how}${e.cva ? ', works with forms' : ''})${e.description ? ` ${e.description}` : ''}${inputs ? `\n    inputs: ${inputs}` : ''}${outputs ? `\n    outputs: ${outputs}` : ''}`;
    });
    parts.push(`\n## What the typings show (${p.scan.entries.length} entries${p.scan.entries.length > 160 ? ', first 160 listed' : ''})`, ...lines);
    if (p.scan.services.length) {
      parts.push('\n## Services', ...p.scan.services.slice(0, 30).map((sv) => `- ${sv.className}${sv.description ? `: ${sv.description}` : ''}${sv.methods.length ? `\n    ${sv.methods.slice(0, 6).map((m) => m.signature).join('\n    ')}` : ''}`));
    }
  } else if (s.kind === 'project') {
    const st = s.style;
    parts.push(`Project: ${st.name}${st.angularVersion ? ` (Angular ${st.angularVersion})` : ''}, ${st.pageCount} pages, ${st.fileCount} files read`);
    parts.push('\n## Folders under src/app', ...st.folders.map((f) => `- ${f}`));
    parts.push('\n## Elements used most in templates', ...st.topElements.map((e) => `- ${e.tag}: ${e.count}`));
    parts.push('\n## Habits measured from the code', ...st.habits.map((h) => `- ${h}`));
    parts.push('\n## Sample pages');
    let used = 0;
    for (const sample of st.samples) {
      const excerpt = sample.text.slice(0, 7000);
      if (used + excerpt.length > 40_000) break;
      used += excerpt.length;
      parts.push(`\n### ${sample.title}\n${excerpt}`);
    }
  } else {
    parts.push(s.package ? `Package: ${s.package}` : '', '\n## Documentation pages');
    let used = 0;
    s.scan.files.forEach((f, i) => {
      const room = i < 40 ? 1500 : 500;
      const excerpt = f.text.slice(0, room);
      if (used + excerpt.length > 70_000) return;
      used += excerpt.length;
      parts.push(`\n### ${f.title} (${f.rel})\n${excerpt}`);
    });
  }
  return parts.filter(Boolean).join('\n');
}

/** Used when there is no API key, or Claude could not be reached. It lists what exists, and says that no judgement was added. */
export function plainGuide(name: string, s: Scanned): string {
  const lines = [`# ${name}`, '', s.kind === 'project' ? '_This guide was made automatically from the project\'s code, without AI. Press "Improve with AI" for a fuller one written by Claude._' : '_This guide was made without AI, from what could be read. Add the AI step later by teaching the library again with Claude set up._', ''];
  if (s.kind === 'package') {
    const rows = s.scan.scan.entries.slice(0, 120).map((e) => `| \`${e.selector}\` | ${e.kind} | ${e.kind === 'pipe' ? '' : e.standalone ? 'standalone' : (e.module ?? 'module')} | ${e.inputs.slice(0, 6).map((i) => i.name).join(', ')} |`);
    lines.push('## What it offers', '', '| Selector | Kind | Import | Main inputs |', '| --- | --- | --- | --- |', ...rows, '');
    lines.push('## Using it', '', '- Use only the components, inputs and outputs listed here. Check a component\'s reference page before using it.');
  } else if (s.kind === 'project') {
    const st = s.style;
    lines.push('## How this project is written', '', ...st.habits.map((h) => `- ${h}`), '', '## Folders', '', ...st.folders.map((f) => `- ${f}`), '', '## Elements used most', '', ...st.topElements.slice(0, 15).map((e) => `- \`${e.tag}\` (${e.count})`), '', '## Using it', '', '- Follow the habits above and copy the layout of the sample pages. Read a sample page before writing a similar one.');
  } else {
    lines.push('## Documentation pages', '', ...s.scan.files.slice(0, 120).map((f) => `- ${f.title} (${f.rel})`), '', '## Using it', '', '- Read the matching documentation page before using any component.');
  }
  return lines.join('\n');
}

function assembleGuide(name: string, g: GuideInput): string {
  const out = [`# ${name}`, '', g.summary, ''];
  if (g.rules.length) out.push('## Rules', '', ...g.rules.map((r) => `- ${r}`), '');
  out.push('## Which component for which need', '', g.selectionGuide.trim(), '', '## How to use it', '', g.conventions.trim(), '');
  if (g.fieldMapping.trim()) out.push('## Form fields', '', g.fieldMapping.trim(), '');
  if (g.gaps.length) out.push('## Not covered by this library', '', ...g.gaps.map((x) => `- ${x}`), '');
  return out.join('\n');
}

function derivePrefixes(entries: LibEntry[]): string[] {
  const names = entries.filter((e) => e.kind === 'component' && !e.selector.startsWith('[')).map((e) => e.selector.split(',')[0].trim());
  if (!names.length) return [];
  const counts = new Map<string, number>();
  for (const n of names) {
    const m = /^([a-z]+-)/.exec(n);
    if (m) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  }
  return [...counts].filter(([, c]) => c / names.length >= 0.3).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => p);
}

/* ------------------------------------------------------------------------------------------------ */

/** The id of the house style skill for one project: its name and a short mark of its folder, so two projects with one name do not clash. */
export function houseSkillId(dir: string, name: string): string {
  const slug = slugify(name.replace(/^@/, '')).replace(/^[^a-z]+/, '').slice(0, 24) || 'project';
  const mark = crypto.createHash('sha1').update(path.resolve(dir).toLowerCase()).digest('hex').slice(0, 6);
  return `house-${slug}-${mark}`.replace(/-+/g, '-');
}

export function skillId(name: string): string {
  const slug = slugify(name.replace(/^@/, '')).slice(0, 38);
  const id = /^[a-z]/.test(slug) ? slug : `lib-${slug}`;
  return id.length < 2 ? `lib-${id}` : id;
}

export interface LearnDeps {
  caller: ModelCaller;
  /** The assistant can be reached (a Claude Code sign-in or an API key). */
  hasKey: boolean;
  /** Writes the guide through Claude Code. When given, it is used instead of the API caller. Returns the guide input, or null. */
  codeGuide?: (system: string, material: string, signal?: AbortSignal) => Promise<unknown>;
}

/** Scans the source, writes the reference pages, and (if there is a key) asks Claude for the guide. */
export async function buildDraft(
  source: LearnSource,
  options: { name?: string; strict?: boolean; useAi: boolean },
  deps: LearnDeps,
  emit: (e: LearnEvent) => void,
  signal?: AbortSignal,
): Promise<Draft & { draftId: string }> {
  emit({ type: 'step', id: 'scan', label: 'Reading the library', state: 'running' });
  const s = scanSource(source);
  const baseName = s.kind === 'package' ? s.scan.name.replace(/^@[^/]+\//, '') : s.kind === 'project' ? `${s.style.name} house style` : path.basename(s.dir);
  const displayName = (options.name?.trim() || baseName).slice(0, 80);
  const id = skillId(options.name?.trim() || (s.kind === 'package' ? s.scan.name : s.kind === 'project' ? `house-${s.style.name}` : path.basename(s.dir)));
  const finalId = s.kind === 'project' && !options.name?.trim() ? houseSkillId(s.style.dir, s.style.name) : id;
  if (id === 'corekit') throw new SkillError('"corekit" is the built-in CoreKit skill. Choose another name.');

  const reference: Record<string, string> = {};
  let inventory: LibEntry[] = [];
  let library: SkillManifest['library'] = null;
  const detect: string[] = [];
  let description = '';
  const notes: string[] = [];

  if (s.kind === 'package') {
    const p = s.scan;
    inventory = p.scan.entries;
    library = { package: p.name, version: p.version };
    detect.push(p.name);
    description = p.description ?? '';
    const used = new Set<string>();
    for (const e of inventory) {
      let slug = slugify(e.kind === 'pipe' ? `pipe-${e.selector}` : e.selector.split(',')[0]);
      while (used.has(slug)) slug += '-2';
      used.add(slug);
      reference[`reference/components/${slug}.md`] = renderEntryPage(e, library);
    }
    if (p.readme) reference['reference/docs/readme.md'] = p.readme;
    if (!inventory.length) notes.push('No components were found in the typings, so the guide has little to go on.');
  } else if (s.kind === 'project') {
    const used = new Set<string>();
    for (const sample of s.style.samples) {
      let slug = slugify(sample.title);
      while (used.has(slug)) slug += '-2';
      used.add(slug);
      reference[`reference/docs/${slug}.md`] = `# ${sample.title}\n\nFrom this project, as an example of how it is written.\n\n\`\`\`\n${sample.text}\n\`\`\`\n`;
    }
    reference['reference/docs/habits.md'] = `# How ${s.style.name} is written\n\n${s.style.habits.map((h) => `- ${h}`).join('\n')}\n\n## Folders\n\n${s.style.folders.map((f) => `- ${f}`).join('\n')}\n`;
    description = `How ${s.style.name} is written: its folders, habits and a few pages to copy from.`;
    if (!s.style.samples.length) notes.push('No pages were found to use as examples.');
  } else {
    if (s.package) {
      detect.push(s.package);
      library = { package: s.package, version: null };
    }
    const used = new Set<string>();
    for (const f of s.scan.files) {
      let slug = slugify(f.rel.replace(/\.\w+$/, ''));
      while (used.has(slug)) slug += '-2';
      used.add(slug);
      reference[`reference/docs/${slug}.md`] = f.text;
    }
  }
  emit({ type: 'step', id: 'scan', label: 'Reading the library', state: 'done' });

  // The judgement parts
  let guide = '';
  let aiUsed = false;
  if (options.useAi && deps.hasKey) {
    emit({ type: 'step', id: 'write', label: 'Writing the guide with Claude (about a minute)', state: 'running' });
    try {
      const system = s.kind === 'project' ? HOUSE_SYSTEM : GUIDE_SYSTEM;
      const material = buildMaterial(s, displayName);
      let raw: unknown = null;
      if (deps.codeGuide) {
        // through Claude Code (the developer's own sign-in)
        raw = await deps.codeGuide(system, material, signal);
      } else {
        const message = await deps.caller.call(
          (fallbacks) =>
            deps.caller.baseParams(
              { system, tools: [guideTool()], messages: [{ role: 'user', content: material }], output_config: { effort: 'medium' } },
              fallbacks,
            ),
          () => undefined,
          signal,
        );
        raw = (message.content.find((b) => b.type === 'tool_use' && b.name === 'save_skill_guide') as { input: unknown } | undefined)?.input ?? null;
      }
      const parsed = raw ? GuideInput.safeParse(raw) : null;
      if (parsed?.success) {
        guide = assembleGuide(displayName, parsed.data);
        description = description || parsed.data.summary;
        aiUsed = true;
      } else {
        notes.push('Claude did not return a usable guide, so a plain one was made instead. You can teach the library again to retry.');
      }
      emit({ type: 'step', id: 'write', label: 'Writing the guide with Claude (about a minute)', state: aiUsed ? 'done' : 'failed' });
    } catch (e) {
      if (signal?.aborted) throw e;
      notes.push(`Claude could not write the guide (${friendlyError(e)}) so a plain one was made instead.`);
      emit({ type: 'step', id: 'write', label: 'Writing the guide with Claude (about a minute)', state: 'failed' });
    }
  } else {
    emit({ type: 'step', id: 'write', label: 'Writing the guide with Claude', state: 'skipped' });
    notes.push(deps.hasKey ? 'You chose to skip the AI step, so a plain guide was made.' : 'There is no Claude key yet, so a plain guide was made. Add a key in Settings and teach the library again for the full guide.');
  }
  if (!guide) guide = plainGuide(displayName, s);

  emit({ type: 'step', id: 'finish', label: 'Getting it ready to review', state: 'running' });
  const manifest: SkillManifest = {
    version: 1,
    id: finalId,
    name: displayName,
    description: (description || `The ${displayName} library.`).slice(0, 800),
    bundled: false,
    library,
    detect,
    strict: s.kind === 'project' ? false : (options.strict ?? true),
    ...(s.kind === 'project' ? { house: true, fingerprint: styleFingerprint(s.style) } : {}),
    source:
      s.kind === 'package'
        ? { type: 'package', label: `${s.scan.name}${s.scan.version ? ` ${s.scan.version}` : ''}, read from its typings` }
        : s.kind === 'project'
          ? { type: 'docs', label: `Learned from the project ${s.style.name} (${s.style.samples.length} sample pages)` }
          : { type: 'docs', label: `A folder of ${s.scan.files.length} documents` },
    stats: {
      components: inventory.filter((e) => e.kind === 'component').length,
      directives: inventory.filter((e) => e.kind === 'directive').length,
      pipes: inventory.filter((e) => e.kind === 'pipe').length,
      services: s.kind === 'package' ? s.scan.scan.services.length : 0,
      docs: s.kind === 'docs' ? s.scan.files.length : s.kind === 'project' ? s.style.samples.length + 1 : s.scan.readme ? 1 : 0,
    },
    selectorPrefixes: derivePrefixes(inventory),
    aiGuide: aiUsed,
    learnedAt: new Date().toISOString(),
    layout: {
      inventory: inventory.length ? 'inventory.json' : null,
      docs: s.kind === 'package' ? ['reference/components', 'reference/docs'] : ['reference/docs'],
      guide: 'guide.md',
    },
  };
  emit({ type: 'step', id: 'finish', label: 'Getting it ready to review', state: 'done' });
  return { draftId: crypto.randomUUID(), manifest, guide, inventory, reference, aiUsed, notes };
}

export function toView(draft: Draft & { draftId: string }): DraftView {
  return {
    draftId: draftId(draft),
    manifest: draft.manifest,
    guide: draft.guide,
    aiUsed: draft.aiUsed,
    notes: draft.notes,
    sample: draft.inventory.slice(0, 12).map((e) => ({ selector: e.selector, kind: e.kind })),
  };
}
const draftId = (d: { draftId: string }) => d.draftId;

export { ScanError };
