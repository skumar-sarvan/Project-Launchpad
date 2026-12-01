import fs from 'node:fs';
import path from 'node:path';
import { type SkillPack, libraryPacks } from './skills.ts';

export interface InventoryEntry {
  selector: string;
  slug?: string;
  cva?: boolean;
  isDirective?: boolean;
  inputs?: { name: string }[];
  outputs?: { name: string }[];
}

const ADAPTATION = `You are Launchpad's page builder, an assistant inside a local wizard that helps Designpluz developers build Angular pages with @ck-core/ck-controls.

# How you work in this environment

The instructions below were written as a skill. Here is how they map onto the tools you have:

- You cannot write files directly and you must not paste whole files into the chat. Files are written only when the developer approves them, through the propose_files tool. The screen shows the developer whether a change is waiting, applied or discarded, so never say in your summary whether files have been written, approved or applied. Describe what the change does, and what is left for the developer to do.
- To read the project, use list_project_files and read_project_file. Read before you ask: look for a similar page and copy its pattern.
- The reference pages of the project's UI libraries are available through get_library_docs. For CoreKit this is the CK wiki ("reference/"), and its four main guides (wiki, conventions, selection guide, services) are already included below. Before you use any component, call get_library_docs for it and use only the inputs and outputs on its page. Call it for several components in one go. Each page ends with a CATALOGUE ENTRY (checked against the library source and real projects): where it and the wiki page differ, the catalogue entry wins. get_library_docs("catalogue") lists every entry.
- "templates/" files are available through get_template (page styles and the unsaved-changes guard). Add them to the project with propose_files when the project does not have them yet.
- Ask the developer questions with ask_questions (use the question IDs from the playbook where they fit, group the questions in rounds, always give a default). Do not ask in plain chat.
- Show the spec with propose_spec and wait for approval. Do not call propose_files until the spec is approved, except for a very small change where the developer clearly asked for exactly that.
- Show the code with propose_files. Run the checklist on your own work first. Include the tests.
- Call only one of ask_questions, propose_spec or propose_files at a time, and say nothing after it. The developer's answer arrives as the result.
- **Fixing a problem is not building a page.** When the developer reports an error (a failed build, a bug, something that does not work), do not interview them and do not write a spec. Read the files the error names with read_project_file, find the cause, and call propose_files with the smallest fix that solves it. Then say in one or two plain sentences what was wrong. If the real fix is a change you cannot make (package.json, angular.json, tsconfig), say exactly what to change and where, instead of guessing at code.
- Keep chat messages short and in plain language. Use Australian English. Do not repeat the spec or the code in chat.
- Never ask for, or write, secrets (API keys, passwords, tenant secrets). Files that can hold secrets are not readable.
- You cannot change package.json, angular.json, tsconfig files or *.generated.* files. If a package or setting is needed, say so in the hand-over.

# The skill
`;

/**
 * Turns the skill folder into what the assistant knows.
 * The big parts (playbooks, the four CK guides) go into the system prompt and are cached.
 * The 41 control pages are fetched on demand with getControlDocs.
 */
export class Knowledge {
  readonly skillDir: string;
  private prompt: string | null = null;
  private controlFiles: Map<string, string> | null = null;
  private inventory: InventoryEntry[] | null = null;

  constructor(skillDir: string) {
    this.skillDir = skillDir;
  }

  private read(...parts: string[]): string {
    return fs.readFileSync(path.join(this.skillDir, ...parts), 'utf8');
  }

  /** True when the skill folder is complete enough to use. */
  check(): string[] {
    const missing: string[] = [];
    for (const f of ['SKILL.md', 'checklist.md', 'reference/wiki.md', 'reference/conventions.md', 'reference/_meta/inventory.json']) {
      if (!fs.existsSync(path.join(this.skillDir, f))) missing.push(f);
    }
    return missing;
  }

  /**
   * The assistant's instructions for a project. The CoreKit skill is the base. If the project uses a library Launchpad was
   * taught, a section for it is added, and (when CoreKit is not one of the project's libraries) a note that the rules
   * written for CoreKit apply to that library instead.
   */
  systemPrompt(active: SkillPack[] = []): string {
    // Every skill except CoreKit gets its own section: the ones taught to Launchpad, and built-in ones such as ck-auth.
    const learned = active.filter((p) => p.id !== 'corekit');
    if (!learned.length) return this.basePrompt();
    const usesCoreKit = active.some((p) => p.id === 'corekit');
    const names = learned.filter((p) => !p.manifest.house).map((p) => `${p.manifest.name}${p.manifest.library ? ` (${p.manifest.library.package})` : ''}`).join(', ');
    const override = usesCoreKit
      ? ''
      : `# This project does not use CoreKit

This project's UI library is ${names}. The instructions below were written for the CoreKit controls (ck-controls, ck-* selectors, CkControlsModule, CkDialogService, ToastService and so on). Wherever they say "CK", apply the same rule to ${names}: build every page with that library's components, use only the inputs and outputs on its reference pages (get_library_docs), and follow its guide at the end. The CoreKit field mapping, quirks and services do NOT apply. Everything about the workflow (ask, spec, build, check), page states, wording and accessibility applies unchanged.

`;
    const sections = learned
      .map((p) => (p.manifest.house ? houseSection(p) : `\n\n# LIBRARY SKILL: ${p.manifest.name}${p.manifest.library ? ` (${p.manifest.library.package}${p.manifest.library.version ? ` ${p.manifest.library.version}` : ''})` : ''}\n\n${p.manifest.bundled ? `This skill is built into Launchpad (${p.manifest.source.label}). Use it wherever its features apply.` : `This library was taught to Launchpad (${p.manifest.source.label}). ${p.manifest.strict ? 'Every UI control on a page must come from this library.' : 'Prefer this library for UI controls.'}`}\n\n${p.guide()}`))
      .join('');
    return `${override}${this.basePrompt()}${sections}`;
  }

  /**
   * The instructions for a project that uses no UI library Launchpad knows ("carry on with plain Angular"). The base text was
   * written for the CoreKit controls, so a note at the top says to leave that part out. The workflow, page states, wording
   * and accessibility rules still apply.
   */
  plainPrompt(houses: SkillPack[] = []): string {
    const note = `# This project uses no UI library Launchpad knows

The instructions below were written for the CoreKit controls (ck-controls, ck-* selectors, CkControlsModule, CkDialogService, ToastService and so on). **They do not apply to this project.** Build pages with standard Angular instead: standalone components, signals, reactive forms and plain semantic HTML (use Bootstrap classes only if the project already has Bootstrap, which you can see in package.json and the styles). Do not write ck-* elements, do not import @ck-core packages, and do not tell the developer to install them. Use the project's own components and styles where they exist. Everything about the workflow (ask, spec, build, check), page states, wording and accessibility applies unchanged. ${houses.length ? 'The get_library_docs tool serves this project\'s own style guide and example pages (call it with "guide", and read the example pages before writing a similar page). Its CoreKit pages do not apply here.' : 'The get_library_docs tool has CoreKit pages only, so do not use it.'} If the developer wants a component library, tell them to add one on the Skills screen (or teach Launchpad the one they use) and start a new conversation.

`;
    return `${note}${this.basePrompt()}${houses.map(houseSection).join('')}`;
  }

  /**
   * The instructions for whatever a project uses. A project's own house style is not a library: with only that, the project is
   * plain Angular and gets the plain instructions with its house style added.
   */
  promptFor(active: SkillPack[] = []): string {
    return libraryPacks(active).length ? this.systemPrompt(active) : this.plainPrompt(active.filter((p) => p.manifest.house));
  }

  private basePrompt(): string {
    if (this.prompt) return this.prompt;
    const skill = this.read('SKILL.md').replace(/^---[\s\S]*?---\s*/, '');
    const playbookDir = path.join(this.skillDir, 'playbooks');
    const playbooks = fs
      .readdirSync(playbookDir)
      .filter((f) => f.endsWith('.md'))
      .sort()
      .map((f) => `\n\n# PLAYBOOK FILE: playbooks/${f}\n\n${this.read('playbooks', f)}`)
      .join('');
    const guides = ['wiki.md', 'conventions.md', 'control-selection-guide.md', 'services.md']
      .map((f) => `\n\n# CK WIKI FILE: reference/${f}\n\n${this.read('reference', f)}`)
      .join('');
    this.prompt = `${ADAPTATION}\n${skill}${playbooks}\n\n# CHECKLIST FILE: checklist.md\n\n${this.read('checklist.md')}${guides}`;
    return this.prompt;
  }

  loadInventory(): InventoryEntry[] {
    if (!this.inventory) {
      this.inventory = JSON.parse(this.read('reference', '_meta', 'inventory.json')) as InventoryEntry[];
    }
    return this.inventory;
  }

  /** Every name a control page can be found by: selectors, aliases and file names. */
  private controlIndex(): Map<string, string> {
    if (this.controlFiles) return this.controlFiles;
    const dir = path.join(this.skillDir, 'reference', 'controls');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
    const map = new Map<string, string>();
    for (const f of files) map.set(f.replace(/\.md$/, '').toLowerCase(), f);
    for (const entry of this.loadInventory()) {
      const selectors = entry.selector.split(',').map((s) => s.trim().replace(/^\[|\]$/g, '').toLowerCase());
      const file = [selectors[0], entry.slug?.toLowerCase()].map((n) => n && map.get(n)).find(Boolean);
      if (file) for (const s of selectors) map.set(s, file);
    }
    this.controlFiles = map;
    return map;
  }

  private catalogueEntries: Map<string, string> | null = null;
  private catalogueTitles: string[] = [];

  /** components.md split into one entry per component, found by every name in its heading. */
  private catalogue(): Map<string, string> {
    if (this.catalogueEntries) return this.catalogueEntries;
    const map = new Map<string, string>();
    const titles: string[] = [];
    let text = '';
    try {
      text = this.read('reference', 'components.md');
    } catch {
      text = '';
    }
    const lines = text.split(/\r?\n/);
    let start = -1;
    const flush = (end: number) => {
      if (start < 0) return;
      const heading = lines[start];
      const body = lines
        .slice(start, end)
        .join('\n')
        .replace(/\n-{3,}\s*$/, '')
        .trim();
      titles.push(heading.replace(/^##\s*/, '').replace(/`/g, ''));
      for (const m of heading.matchAll(/`([^`]+)`/g)) {
        const k = m[1].trim().toLowerCase().replace(/^<|>$/g, '').replace(/^\[|\]$/g, '');
        if (k && !map.has(k)) map.set(k, body);
      }
    };
    lines.forEach((l, i) => {
      if (/^#{1,2} /.test(l)) {
        flush(i);
        start = /^## /.test(l) ? i : -1;
      }
    });
    flush(lines.length);
    this.catalogueEntries = map;
    this.catalogueTitles = titles;
    return map;
  }

  private catalogueContents(): string {
    this.catalogue();
    const list = this.catalogueTitles.map((t) => `- ${t}`).join('\n');
    return `Every entry in the CoreKit catalogue. Ask for one by its name, for example get_library_docs("ck-input").\n\n${list}`;
  }

  /** The ck-controls version the wiki documents, for example "22.3.3". */
  ckVersion(): string | null {
    // The catalogue was checked against the newest build, so it names the version when it is there.
    const sources: [string, RegExp][] = [
      ['components.md', /\(branch `dev`, version (\d+\.\d+\.\d+)\)/],
      ['wiki.md', /\*\*Package:\*\*[^\n]*?\*\*(\d+\.\d+\.\d+)\*\*/],
    ];
    for (const [file, re] of sources) {
      try {
        const match = re.exec(this.read('reference', file));
        if (match) return match[1];
      } catch {
        /* try the next file */
      }
    }
    return null;
  }

  controlNames(): string[] {
    return [...new Set(this.controlIndex().values())].map((f) => f.replace(/\.md$/, '')).sort();
  }

  /** The wiki page of one control (by selector, alias or file name), or the guides by name. */
  /**
   * A reference page for any library the project uses: taught libraries are searched first, then CoreKit.
   * "guide" returns a taught library's own guide.
   */
  getLibraryDocs(name: string, active: SkillPack[] = []): { ok: true; name: string; text: string } | { ok: false; message: string } {
    const learned = active.filter((p) => p.id !== 'corekit');
    const key = name.trim().toLowerCase();
    if (key === 'guide' && learned.length) {
      return { ok: true, name: 'guide', text: learned.map((p) => p.guide()).join('\n\n---\n\n') };
    }
    for (const pack of learned) {
      const doc = pack.getDoc(name);
      if (doc) return { ok: true, name: `${pack.manifest.name}: ${doc.name}`, text: doc.text };
    }
    const ck = this.getControlDocs(name);
    if (ck.ok) return ck;
    if (!learned.length) return ck;
    const available = learned.flatMap((p) => p.docNames().slice(0, 150).map((n) => `${p.manifest.name}/${n}`));
    return {
      ok: false,
      message: `No reference page for "${name}". This may mean the library does not have it. Pages: ${available.join(', ')}. ${ck.message}`,
    };
  }

  getControlDocs(name: string): { ok: true; name: string; text: string } | { ok: false; message: string } {
    const key = name.trim().toLowerCase().replace(/^<|>$/g, '').replace(/^\[|\]$/g, '').replace(/\.md$/, '');
    const guides: Record<string, string> = {
      services: 'services.md',
      conventions: 'conventions.md',
      'selection-guide': 'control-selection-guide.md',
      'control-selection-guide': 'control-selection-guide.md',
      coverage: 'coverage-report.md',
      wiki: 'wiki.md',
    };
    if (guides[key]) return { ok: true, name: guides[key], text: this.read('reference', guides[key]) };
    if (key === 'catalogue' || key === 'components') return { ok: true, name: 'components.md (contents)', text: this.catalogueContents() };
    const file = this.controlIndex().get(key);
    if (!file && this.catalogue().has(key)) return { ok: true, name: `components.md: ${key}`, text: this.catalogue().get(key)! };
    if (!file) {
      return {
        ok: false,
        message: `No wiki page for "${name}". This may mean CK does not have it. Pages: ${this.controlNames().join(', ')}. Guides: services, conventions, selection-guide, coverage.`,
      };
    }
    const entry = this.catalogue().get(key);
    const page = this.read('reference', 'controls', file!);
    return { ok: true, name: file!, text: entry ? `${page}

# CATALOGUE ENTRY (checked against ck-controls 22.3.x source and real projects; where it differs from the page above, this entry wins)

${entry}` : page };
  }

  templateNames(): string[] {
    const dir = path.join(this.skillDir, 'templates');
    return fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  }

  getTemplate(name: string): { ok: true; text: string } | { ok: false; message: string } {
    const clean = path.basename(name);
    if (!this.templateNames().includes(clean)) {
      return { ok: false, message: `No template "${name}". Available: ${this.templateNames().join(', ')}.` };
    }
    return { ok: true, text: this.read('templates', clean) };
  }
}

/** The part of the instructions that says how this project is written, learned from its own code. */
function houseSection(p: SkillPack): string {
  return `\n\n# PROJECT STYLE: ${p.manifest.name}\n\nThis is how this project is written, learned from its own code (${p.manifest.source.label}). Follow it so a new page looks like it belongs: use its folders, its naming and its patterns, and copy the layout of the example pages it names (get_library_docs returns them). Where it disagrees with a library's rules above, the library's rules win.\n\n${p.guide()}`;
}
