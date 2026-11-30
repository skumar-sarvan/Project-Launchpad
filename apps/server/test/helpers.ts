import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type Anthropic from '@anthropic-ai/sdk';
import type { ClientLike } from '../src/agent.ts';
import { mergeScans, parseDts, slugify } from '../src/libscan.ts';
import type { RunOptions, RunResult, Runner } from '../src/runner.ts';
import { type SkillFiles, type SkillManifest, renderEntryPage } from '../src/skills.ts';

export function tempDir(prefix = 'lp-test-'): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** A small Angular project on disk. */
export function makeProject(extra: Record<string, string> = {}): string {
  const root = tempDir('lp-proj-');
  const files: Record<string, string> = {
    'package.json': JSON.stringify({ name: 'demo', dependencies: { '@angular/core': '^22.3.0', '@ck-core/ck-controls': '22.3.3' } }),
    'src/app/app.ts': 'export class App {}\n',
    'src/app/home/home.component.ts': 'export class Home {}\n',
    'src/environments/environment.local.ts': "export const environment = { apiKey: 'sk-secret-123' };\n",
    ...extra,
  };
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return root;
}

type Block = Anthropic.Beta.BetaContentBlock;

let counter = 0;
export const text = (t: string): Block => ({ type: 'text', text: t, citations: null }) as Block;
export const toolUse = (name: string, input: unknown): Block => ({ type: 'tool_use', id: `toolu_${++counter}`, name, input }) as Block;

export function message(content: Block[], stop_reason: string = 'tool_use'): Anthropic.Beta.BetaMessage {
  return {
    id: `msg_${++counter}`,
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  } as unknown as Anthropic.Beta.BetaMessage;
}

/** A stand-in for Claude. Each call returns the next scripted reply (or throws it, if it is an Error). */
export function fakeClient(script: (Anthropic.Beta.BetaMessage | Error)[]) {
  const calls: any[] = [];
  const client: ClientLike = {
    beta: {
      messages: {
        stream(params: any) {
          // Keep what matters, small. The start of the instructions is kept so a test can tell which instructions were sent.
          calls.push({ ...structuredClone({ ...params, system: undefined, tools: undefined }), systemHead: String(params.system?.[0]?.text ?? '').slice(0, 2500) });
          const next = script.shift();
          if (!next) throw new Error('The fake client ran out of scripted replies.');
          return {
            on(_event: 'text', listener: (d: string) => void) {
              if (!(next instanceof Error)) for (const b of next.content) if (b.type === 'text') listener(b.text);
              return this;
            },
            async finalMessage() {
              if (next instanceof Error) throw next;
              return next;
            },
          };
        },
      },
    },
  };
  return { client, calls };
}

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'ng22');

/** Copies real files made by `ng new` (Angular 22.3) into a folder. A ".fixture" ending is dropped. */
export function copyAngularFixture(into: string): void {
  const copy = (from: string, to: string) => {
    for (const e of fs.readdirSync(from, { withFileTypes: true })) {
      const dest = path.join(to, e.name.replace(/\.fixture$/, ''));
      if (e.isDirectory()) {
        fs.mkdirSync(dest, { recursive: true });
        copy(path.join(from, e.name), dest);
      } else {
        fs.mkdirSync(to, { recursive: true });
        fs.copyFileSync(path.join(from, e.name), dest);
      }
    }
  };
  copy(FIXTURES, into);
}

export interface RunCall {
  command: string;
  args: string[];
  cwd: string;
  env?: Record<string, string>;
}

/**
 * A stand-in for npm and the Angular tool. It writes what they would write, so the real
 * wiring code runs against real files, and it can be told to fail a command.
 */
export function fakeRunner(fail: (call: RunCall) => RunResult | null = () => null) {
  const calls: RunCall[] = [];
  const run: Runner = async (command, args, options: RunOptions) => {
    const call = { command, args, cwd: options.cwd, env: options.env };
    calls.push(call);
    options.onLog(`$ ${command} ${args.join(' ')}`);
    const failure = fail(call);
    if (failure) return failure;
    // "Can this computer see the CoreKit feed?" Yes, unless a test says otherwise.
    if (command === 'npm' && args[0] === 'view') return { code: 0, output: '22.3.3\n' };
    if (command === 'npx' && args.includes('new')) copyAngularFixture(options.cwd);
    if (command === 'npm' && args.includes('@ck-core/ck-controls@~22.3.0')) {
      const dir = path.join(options.cwd, 'node_modules', '@ck-core', 'ck-controls');
      fs.mkdirSync(dir, { recursive: true });
      for (const f of ['ck-theme.scss', 'ck-dropdown-global.scss', 'ck-date-picker-global.scss']) fs.writeFileSync(path.join(dir, f), '');
      // npm records what it installs in package.json
      const pkgFile = path.join(options.cwd, 'package.json');
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
      pkg.dependencies = { ...pkg.dependencies, '@ck-core/ck-controls': '~22.3.3' };
      fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2));
    }
    return { code: 0, output: '' };
  };
  return { run, calls };
}

/** The typings of a small pretend library, in the exact form Angular's compiler writes them. */
export const ACME_DTS = `import * as i0 from '@angular/core';
import { ControlValueAccessor } from '@angular/forms';
import { EventEmitter } from '@angular/core';

/** A button with a loading state. It is not a form control. */
export declare class AcmeButtonComponent {
  /** Fires when the button is pressed. */
  pressed: EventEmitter<MouseEvent>;
  /** Shows a spinner and blocks clicks. */
  set loading(value: boolean);
  get loading(): boolean;
  variant: 'primary' | 'secondary';
  private _spin;
  static ɵfac: i0.ɵɵFactoryDeclaration<AcmeButtonComponent, never>;
  static ɵcmp: i0.ɵɵComponentDeclaration<AcmeButtonComponent, "acme-button", never, {
    "loading": {
      "alias": "loading";
      "required": false;
    };
    "variant": {
      "alias": "variant";
      "required": false;
    };
  }, {
    "pressed": "pressed";
  }, never, ["*"], false, never>;
}

/** A text field that works with Angular forms. */
export declare class AcmeInputComponent implements ControlValueAccessor, OnInit {
  /** The visible label. */
  label: string;
  /** Hint under the field. */
  hint: string;
  writeValue(v: any): void;
  static ɵfac: i0.ɵɵFactoryDeclaration<AcmeInputComponent, never>;
  static ɵcmp: i0.ɵɵComponentDeclaration<AcmeInputComponent, "acme-input", never, {
    "label": {
      "alias": "label";
      "required": true;
    };
    "hint": {
      "alias": "hint";
      "required": false;
    };
  }, {}, never, never, true, never>;
}

/** Shows a tooltip. */
export declare class AcmeTooltipDirective {
  text: string;
  static ɵfac: i0.ɵɵFactoryDeclaration<AcmeTooltipDirective, never>;
  static ɵdir: i0.ɵɵDirectiveDeclaration<AcmeTooltipDirective, "[acmeTooltip]", never, {
    "acmeTooltip": {
      "alias": "acmeTooltip";
      "required": false;
    };
  }, {}, never, never, false, never>;
}

export declare class AcmeFormatPipe {
  transform(v: unknown): string;
  static ɵfac: i0.ɵɵFactoryDeclaration<AcmeFormatPipe, never>;
  static ɵpipe: i0.ɵɵPipeDeclaration<AcmeFormatPipe, "acmeFormat", false>;
}

/** Shows short messages. */
export declare class AcmeToastService {
  private _items;
  /** Shows a success message. */
  success(text: string, delay?: number): void;
  error(text: string): void;
  static ɵfac: i0.ɵɵFactoryDeclaration<AcmeToastService, never>;
  static ɵprov: i0.ɵɵInjectableDeclaration<AcmeToastService>;
}

/** An internal helper that is not exported. */
declare class AcmeSecretComponent {
  static ɵcmp: i0.ɵɵComponentDeclaration<AcmeSecretComponent, "acme-secret", never, {}, {}, never, never, false, never>;
}

export declare class AcmeModule {
  static ɵfac: i0.ɵɵFactoryDeclaration<AcmeModule, never>;
  static ɵmod: i0.ɵɵNgModuleDeclaration<AcmeModule, [typeof AcmeButtonComponent, typeof AcmeTooltipDirective, typeof AcmeFormatPipe, typeof AcmeSecretComponent], never, [typeof AcmeButtonComponent, typeof AcmeTooltipDirective, typeof AcmeFormatPipe]>;
}
`;

/** Installs the pretend library into a project's node_modules. */
export function installAcme(projectRoot: string, name = 'acme-ui'): void {
  const dir = path.join(projectRoot, 'node_modules', ...name.split('/'));
  fs.mkdirSync(path.join(dir, 'types'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name, version: '3.1.0', description: 'A small pretend UI library.', types: 'types/acme.d.ts', peerDependencies: { '@angular/core': '^22.0.0', '@angular/forms': '^22.0.0' } }),
  );
  fs.writeFileSync(path.join(dir, 'types', 'acme.d.ts'), ACME_DTS);
  fs.writeFileSync(path.join(dir, 'README.md'), '# Acme UI\n\nA small pretend UI library for tests. Import AcmeModule.\n');
}

/** A project that depends on the pretend library (and has it installed). */
export function makeAcmeProject(): string {
  const root = makeProject({
    'package.json': JSON.stringify({ name: 'acme-app', dependencies: { '@angular/core': '^22.3.0', 'acme-ui': '^3.1.0' } }),
  });
  installAcme(root);
  return root;
}

/** A taught skill for the pretend library, made without any AI. */
export function acmeSkillFiles(patch: Partial<SkillManifest> = {}): SkillFiles {
  const scan = mergeScans([parseDts(ACME_DTS)]);
  const reference: Record<string, string> = {};
  for (const e of scan.entries) {
    reference[`reference/components/${slugify(e.kind === 'pipe' ? `pipe-${e.selector}` : e.selector.split(',')[0])}.md`] = renderEntryPage(e, { package: 'acme-ui', version: '3.1.0' });
  }
  reference['reference/docs/readme.md'] = '# Acme UI\n\nImport AcmeModule.';
  return {
    manifest: {
      version: 1, id: 'acme-ui', name: 'Acme UI', description: 'A small pretend UI library.', bundled: false,
      library: { package: 'acme-ui', version: '3.1.0' }, detect: ['acme-ui'], strict: true,
      source: { type: 'package', label: 'acme-ui 3.1.0, read from its typings' },
      stats: { components: 2, directives: 1, pipes: 1, services: 1, docs: 1 },
      selectorPrefixes: ['acme-'], aiGuide: true, learnedAt: '2026-11-30T00:00:00.000Z',
      layout: { inventory: 'inventory.json', docs: ['reference/components', 'reference/docs'], guide: 'guide.md' },
      ...patch,
    },
    guide: '# Acme UI\n\n## Rules\n- Use Acme components for every control.\n\n## Which component for which need\n\n| I need | Use |\n| --- | --- |\n| A button | acme-button |',
    inventory: scan.entries,
    reference,
  };
}
