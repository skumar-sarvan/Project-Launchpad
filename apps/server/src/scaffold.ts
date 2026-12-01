import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_NAME } from './libscan.ts';
import type { RunResult, Runner } from './runner.ts';

/** The Angular version the CK controls and Launchpad's knowledge are made for. */
export const RECOMMENDED_ANGULAR = '22.3';
const CORE_KIT_REGISTRY = 'https://pkgs.dev.azure.com/microknot/CoreKit/_packaging/CoreKit/npm/registry/';

/**
 * The CoreKit modules a new project can include. CK Controls is always installed (the others build on it). One line
 * here adds a module to the checklist and to the install. Version ranges follow the Angular major, like the controls.
 */
export interface CkModule {
  id: string;
  package: string;
  label: string;
  description: string;
  /** Always installed, and cannot be unticked. */
  required: boolean;
  /** Ticked when the developer has not chosen. */
  default: boolean;
  /** Something the developer should know before choosing it. */
  note?: string;
}

export const CK_MODULES: CkModule[] = [
  { id: 'controls', package: '@ck-core/ck-controls', label: 'CK Controls', description: 'Form fields, selects, date and time pickers, upload, dialogs, toasts and navigation.', required: true, default: true },
  { id: 'auth', package: '@ck-core/ck-auth', label: 'CK Auth', description: 'Login, forgot password, account verification, sign-in services and route guards.', required: false, default: true },
  {
    id: 'grid',
    package: '@ck-core/ck-grid',
    label: 'CK Grid',
    description: 'Data grids and tables.',
    required: false,
    default: false,
    note: 'Needs AG Grid 36, which is installed with it. Launchpad has a guide for list pages built with it.',
  },
];

/** The modules to install: the ones asked for, plus the required ones. Unknown names are refused. */
export function chooseModules(ids: string[] | undefined): CkModule[] {
  const wanted = new Set(ids ?? CK_MODULES.filter((m) => m.default).map((m) => m.id));
  for (const id of wanted) if (!CK_MODULES.some((m) => m.id === id)) throw new SetupError(`"${id}" is not a CoreKit module Launchpad knows.`);
  return CK_MODULES.filter((m) => m.required || wanted.has(m.id));
}

/** Packages the CK controls need next to them (from the wiki's "peer dependencies" table). */
const CK_PACKAGES = [
  '@ng-bootstrap/ng-bootstrap@^21.0.0',
  '@popperjs/core@^2.11.8',
  'bootstrap@^5.3.8',
  'bootstrap-icons@^1.13.2',
  'font-awesome@^4.7.0',
  'angular-font-awesome@^3.1.2',
  'angular-moment@^1.3.0',
  'crypto-js@^4.1.1',
  'dayjs@^1.11.10',
  'guid-typescript@^1.0.9',
  'moment@^2.29.4',
  'moment-timezone@^0.6.0',
  'ngx-daterangepicker-material@^22.6.1',
];

/** Native packages the Angular build tool needs. npm 12 and newer will not run their set-up scripts until allowed. */
const BUILD_TOOL_SCRIPTS = new Set(['esbuild', '@parcel/watcher', 'lmdb', 'msgpackr-extract']);

export type StepId = 'access' | 'create' | 'install' | 'ck' | 'wire' | 'verify' | 'login' | 'check';

export const STEP_LABELS: Record<StepId, string> = {
  access: 'Checking CoreKit access',
  create: 'Creating the Angular project',
  install: 'Installing the packages (a few minutes)',
  ck: 'Adding the CK controls',
  wire: 'Setting up the CK controls',
  verify: 'Checking the project builds',
  login: 'Signing in to CoreKit',
  check: 'Checking the sign-in worked',
};

export type SetupEvent =
  | { type: 'step'; id: StepId; label: string; state: 'running' | 'done' | 'failed' | 'skipped'; detail?: string }
  | { type: 'log'; text: string }
  | { type: 'done'; root: string; notes: string[]; warnings: string[] }
  | {
      type: 'failed';
      step: StepId;
      title: string;
      message: string;
      fix: string;
      canRetry: boolean;
      root: string | null;
      log: string;
      /** The screen offers a "Sign in to CoreKit" button. */
      needsLogin?: boolean;
    };

export class SetupError extends Error {}

export interface CreateOptions {
  /** The folder the developer chose. */
  path: string;
  name: string;
  /** "22.3", "21", "latest" or an exact version. */
  angularVersion: string;
  /** Make the project in a new folder inside the chosen one, because the chosen one has files in it. */
  subfolder: boolean;
  /** Which UI library to set up. CoreKit by default. */
  library?: LibraryChoice;
  /** Which CoreKit modules to install (ids from CK_MODULES). CK Controls is always included. Default: the ticked-by-default ones. */
  modules?: string[];
}

/**
 * CoreKit is installed and wired in fully. A library Launchpad was taught is installed, but how to wire it in is
 * specific to that library, so the assistant does that as the project's first task. "none" is plain Angular.
 */
export type LibraryChoice = { kind: 'corekit' } | { kind: 'none' } | { kind: 'package'; package: string; version?: string | null; name?: string };

interface Deps {
  run: Runner;
}

export function validateName(name: string): string {
  const n = name.trim();
  if (!/^[a-z][a-z0-9-]{0,58}[a-z0-9]$|^[a-z]$/.test(n)) {
    throw new SetupError('The project name can use lower case letters, numbers and dashes, and must start with a letter (for example "my-app").');
  }
  return n;
}

export function normaliseAngularVersion(input: string): { spec: string; major: number } {
  const v = input.trim().toLowerCase();
  if (v === 'latest') return { spec: 'latest', major: 99 };
  if (!/^\d{1,2}(\.\d{1,2}){0,2}$/.test(v)) throw new SetupError('Enter an Angular version such as 22.3, 21 or 20.1.0.');
  return { spec: v, major: Number.parseInt(v, 10) };
}

/** Options older Angular versions do not know. Unknown options make "ng new" stop, so only send what the version accepts. */
export function newProjectArgs(name: string, spec: string, major: number, skipGit: boolean): string[] {
  const args = ['--yes', `@angular/cli@${spec}`, 'new', name, '--directory', '.', '--routing', '--style=scss', '--ssr=false', '--defaults', '--skip-install'];
  if (major >= 20) args.push('--zoneless=false'); // the CK controls expect zone.js
  if (major >= 21) args.push('--ai-config=none');
  if (skipGit) args.push('--skip-git');
  return args;
}

const isEmptyFolder = (dir: string) => fs.readdirSync(dir).every((n) => n === '.git');

/** The CoreKit feed address, passed on the command line so a check needs no .npmrc file in the folder. */
const FEED_FLAG = `--@ck-core:registry=${CORE_KIT_REGISTRY}`;

const hasVersion = (r: RunResult) => r.code === 0 && /\d+\.\d+\.\d+/.test(r.output);

/** Can this computer download from the CoreKit feed? Asked first, so a missing login shows up in seconds, not after minutes of installing. */
function checkFeedAccess(runIn: (c: string, a: string[]) => Promise<RunResult>): Promise<RunResult> {
  return runIn('npm', ['view', '@ck-core/ck-controls', 'version', FEED_FLAG]);
}

/** The packages for the CK controls: one install brings in Angular's own packages too, so everything is resolved together, once. */
export function ckPackages(angularMajor: number, ids?: string[]): string[] {
  const chosen = chooseModules(ids);
  const list: string[] = [];
  for (const m of chosen) {
    if (m.id === 'controls') list.push(angularMajor === 22 ? '@ck-core/ck-controls@~22.3.0' : `@ck-core/ck-controls@^${angularMajor}.0.0`);
    else if (m.id === 'auth') list.push('@ck-core/ck-auth@^22.0.1');
    else if (m.id === 'grid') {
      // The grid asks for AG Grid as a peer, and npm does not install peers when it has to fall back to --legacy-peer-deps.
      list.push(angularMajor === 22 ? '@ck-core/ck-grid@~22.3.0' : `${m.package}@^${angularMajor}.0.0`, 'ag-grid-community@^36.3.0', 'ag-grid-angular@^36.3.0');
    } else list.push(`${m.package}@^${angularMajor}.0.0`);
  }
  return [...list, ...CK_PACKAGES];
}

/**
 * Installs the project's packages together with the CK controls and the packages they need, then allows the Angular build
 * tool's own install scripts. If npm cannot agree on peer versions, it tries once more allowing that.
 */
async function installAll(runIn: (c: string, a: string[]) => Promise<RunResult>, log: (t: string) => void, extra: string[]): Promise<RunResult> {
  let result = await runIn('npm', ['install', ...extra]);
  if (result.code !== 0 && /ERESOLVE/.test(result.output)) {
    log('Some packages disagree about versions. Trying again, allowing that.');
    result = await runIn('npm', ['install', '--legacy-peer-deps', ...extra]);
  }
  if (result.code !== 0) return result;
  // npm 12 and newer hold back install scripts until they are allowed. Allow only the Angular build tool's own.
  const list = await runIn('npm', ['install-scripts', 'ls']);
  if (list.code === 0) {
    const blocked = [...list.output.matchAll(/^\s+(@?[\w./-]+?)@\d/gm)].map((m) => m[1]).filter((n) => BUILD_TOOL_SCRIPTS.has(n));
    if (blocked.length) {
      await runIn('npm', ['install-scripts', 'approve', ...blocked]);
      const rebuilt = await runIn('npm', ['rebuild']);
      if (rebuilt.code !== 0) return rebuilt;
    }
  }
  return result;
}

/**
 * Creates an Angular project with the CK controls. The order matters:
 *  1. Check the CoreKit feed lets this computer in (seconds), so a missing login is found before anything is made.
 *  2. Create the Angular project files (no install yet).
 *  3. Install Angular and the CK controls together, in one go.
 *  4. Wire the CK controls into the app.
 *  5. Check it builds.
 */
export async function createProject(
  options: CreateOptions,
  deps: Deps,
  emit: (e: SetupEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  try {
    const name = validateName(options.name);
    const { spec, major } = normaliseAngularVersion(options.angularVersion);
    const base = path.resolve(options.path);
    if (!fs.existsSync(base) || !fs.statSync(base).isDirectory()) throw new SetupError(`The folder "${base}" does not exist.`);

    const target = options.subfolder ? path.join(base, name) : base;
    if (options.subfolder) {
      if (fs.existsSync(target) && !isEmptyFolder(target)) throw new SetupError(`There is already a folder called "${name}" in there with files in it. Choose another name.`);
      fs.mkdirSync(target, { recursive: true });
    } else if (!isEmptyFolder(target)) {
      throw new SetupError('This folder is not empty, so a project cannot be created in it.');
    }
    const log = (text: string) => emit({ type: 'log', text });
    const runIn = (command: string, args: string[]) => deps.run(command, args, { cwd: target, onLog: log, signal });

    const library: LibraryChoice = options.library ?? { kind: 'corekit' };
    if (library.kind === 'corekit') chooseModules(options.modules); // refuse an unknown module before anything is made
    if (library.kind === 'package' && !PACKAGE_NAME.test(library.package)) throw new SetupError(`"${library.package}" is not a valid package name.`);

    // 1. CoreKit access, first (only when the project uses CoreKit)
    if (library.kind === 'corekit') {
      emit({ type: 'step', id: 'access', label: STEP_LABELS.access, state: 'running' });
      const access = await checkFeedAccess(runIn);
      if (!hasVersion(access)) return fail('access', explainCk(access.output), access.output, true, target, emit);
      emit({ type: 'step', id: 'access', label: STEP_LABELS.access, state: 'done' });
    }

    // 2. The Angular project files
    emit({ type: 'step', id: 'create', label: STEP_LABELS.create, state: 'running' });
    const created = await runIn('npx', newProjectArgs(name, spec, major, fs.existsSync(path.join(target, '.git'))));
    if (created.code !== 0) return fail('create', explainCreate(created.output, spec), created.output, false, target, emit);
    emit({ type: 'step', id: 'create', label: STEP_LABELS.create, state: 'done' });

    // 3. Angular and the library, installed together
    emit({ type: 'step', id: 'install', label: STEP_LABELS.install, state: 'running' });
    if (library.kind === 'corekit') ensureScopeRegistry(target);
    const extra = library.kind === 'corekit' ? ckPackages(major, options.modules) : library.kind === 'package' ? [library.version ? `${library.package}@${library.version}` : library.package] : [];
    const installed = await installAll(runIn, log, extra);
    if (installed.code !== 0) return fail('install', explainInstallAll(installed.output), installed.output, true, target, emit);
    emit({ type: 'step', id: 'install', label: STEP_LABELS.install, state: 'done' });

    // 4 and 5. Wire CoreKit in (other libraries are set up by the assistant), and check the build
    const notes =
      library.kind === 'package'
        ? [`Installed ${library.package}. It still needs setting up in the app. The assistant can do that as your first task.`]
        : library.kind === 'none'
          ? ['Created a plain Angular project with no UI library.']
          : [];
    await wireAndVerify(target, { isNew: true, name, angularMajor: major }, runIn, emit, [], 'Everything is set up.', library.kind === 'corekit', notes);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Something went wrong.';
    emit({ type: 'failed', step: 'create', title: 'The project could not be created', message, fix: 'Check the details and try again.', canRetry: false, root: null, log: '' });
  }
}

function readProject(root: string): { name: string; angularMajor: number } {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { dependencies?: Record<string, string>; name?: string };
  const angular = pkg.dependencies?.['@angular/core'];
  if (!angular) throw new SetupError('This does not look like an Angular project.');
  return { name: pkg.name ?? 'app', angularMajor: Number.parseInt(angular.replace(/^[^\d]*/, ''), 10) || 22 };
}

/** Installs a project's packages (npm install), for a project that was opened without node_modules. */
export async function installPackages(root: string, deps: Deps, emit: (e: SetupEvent) => void, signal?: AbortSignal): Promise<void> {
  try {
    readProject(root);
    const log = (text: string) => emit({ type: 'log', text });
    const runIn = (command: string, args: string[]) => deps.run(command, args, { cwd: root, onLog: log, signal });
    emit({ type: 'step', id: 'install', label: STEP_LABELS.install, state: 'running' });
    const installed = await installAll(runIn, log, []);
    if (installed.code !== 0) return fail('install', explainInstallAll(installed.output), installed.output, true, root, emit);
    emit({ type: 'step', id: 'install', label: STEP_LABELS.install, state: 'done' });
    emit({ type: 'done', root, notes: ['The packages are installed.'], warnings: [] });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Something went wrong.';
    emit({ type: 'failed', step: 'install', title: 'The packages could not be installed', message, fix: 'Check that this is an Angular project, then try again.', canRetry: false, root, log: '' });
  }
}

/** Adds the CK controls to an Angular project that does not have them, or finishes one that stopped part-way. */
export async function setupCk(root: string, deps: Deps, emit: (e: SetupEvent) => void, signal?: AbortSignal): Promise<void> {
  try {
    const project = readProject(root);
    const log = (text: string) => emit({ type: 'log', text });
    const runIn = (command: string, args: string[]) => deps.run(command, args, { cwd: root, onLog: log, signal });
    const warnings: string[] = [];
    if (project.angularMajor !== 22) {
      warnings.push(`This project uses Angular ${project.angularMajor}. Launchpad's knowledge of the CK controls is for version 22.3, so some pages may not match.`);
    }

    emit({ type: 'step', id: 'ck', label: STEP_LABELS.ck, state: 'running' });
    ensureScopeRegistry(root);
    const installed = await installAll(runIn, log, ckPackages(project.angularMajor));
    if (installed.code !== 0) return fail('ck', explainCk(installed.output), installed.output, true, root, emit);
    emit({ type: 'step', id: 'ck', label: STEP_LABELS.ck, state: 'done' });

    await wireAndVerify(root, { isNew: false, ...project }, runIn, emit, warnings);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Something went wrong.';
    emit({ type: 'failed', step: 'ck', title: 'The CK controls could not be added', message, fix: 'Check the project and try again.', canRetry: false, root, log: '' });
  }
}

/**
 * "Fix the project": puts back anything Launchpad sets up that is missing or out of date (the CK wiring, the styles,
 * the size limits the CK controls need), then builds again. It never touches the developer's own pages.
 */
export async function repairProject(root: string, deps: Deps, emit: (e: SetupEvent) => void, signal?: AbortSignal): Promise<void> {
  try {
    const project = readProject(root);
    const log = (text: string) => emit({ type: 'log', text });
    const runIn = (command: string, args: string[]) => deps.run(command, args, { cwd: root, onLog: log, signal });
    await wireAndVerify(root, { isNew: false, ...project }, runIn, emit, [], 'Nothing needed changing.');
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Something went wrong.';
    emit({ type: 'failed', step: 'verify', title: 'The project could not be repaired', message, fix: 'Check that this is the right folder.', canRetry: false, root, log: '' });
  }
}

/** Wires the CK controls into the app, then builds it. A failed build keeps the project and says what to do. */
async function wireAndVerify(
  root: string,
  info: { isNew: boolean; name: string; angularMajor: number },
  runIn: (c: string, a: string[]) => Promise<RunResult>,
  emit: (e: SetupEvent) => void,
  warnings: string[],
  nothingChanged = 'Everything is set up.',
  wire = true,
  extraNotes: string[] = [],
): Promise<void> {
  let wired: { notes: string[]; warnings: string[] } = { notes: extraNotes, warnings: [] };
  if (wire) {
    emit({ type: 'step', id: 'wire', label: STEP_LABELS.wire, state: 'running' });
    wired = wireCk(root, info);
    warnings.push(...wired.warnings);
    emit({ type: 'step', id: 'wire', label: STEP_LABELS.wire, state: 'done' });
  } else {
    // No CoreKit to set up, but Angular's sample page is still filler. Leave a clean page outlet for the developer's own pages.
    const htmlFile = path.join(root, 'src', 'app', 'app.html');
    if (fs.existsSync(htmlFile) && PLACEHOLDER_TEMPLATE.test(fs.readFileSync(htmlFile, 'utf8'))) {
      fs.writeFileSync(htmlFile, '<router-outlet />\n');
      wired.notes = [...wired.notes, 'Replaced the sample page in src/app/app.html with the page outlet'];
    }
  }

  emit({ type: 'step', id: 'verify', label: STEP_LABELS.verify, state: 'running' });
  const built = await runIn('npm', ['run', 'build']);
  if (built.code !== 0) return fail('verify', explainBuild(built.output), built.output, false, root, emit);
  emit({ type: 'step', id: 'verify', label: STEP_LABELS.verify, state: 'done' });
  emit({ type: 'done', root, notes: wired.notes.length ? wired.notes : [nothingChanged], warnings });
}

/** Plain-language reasons a build stopped. */
export function explainBuild(output: string): { title: string; message: string; fix: string } {
  if (/exceeded maximum budget/i.test(output)) {
    return {
      title: "The project is bigger than Angular's default size limit",
      message: 'Nothing is broken. Angular stops a build when the main file is over 1 MB, and the CK controls with Bootstrap come to about 1.5 MB.',
      fix: 'Press "Fix the project". Launchpad raises the limit to suit the CK controls and builds again.',
    };
  }
  return {
    title: 'The project was created, but its first build failed',
    message: 'Everything is installed, but the build found a problem. The last lines of the build are below.',
    fix: 'Press "Fix the project". Launchpad first puts back anything it sets up, then builds again. If the build still fails, the assistant can read the errors and fix them.',
  };
}

function explainInstallAll(output: string): { title: string; message: string; fix: string; needsLogin?: boolean } {
  const missing = /E404[^\n]*'?(@ck-core\/ck-[a-z-]+)/.exec(output) ?? /No matching version found for (@ck-core\/ck-[a-z-]+)/.exec(output);
  if (missing && !/ck-controls/.test(missing[1])) {
    return {
      title: `${missing[1]} could not be found for this Angular version`,
      message: 'The CoreKit feed has no version of this module that matches the Angular version you chose.',
      fix: `Create the project again without that module, or choose the Angular version it supports. You can add ${missing[1]} later by hand.`,
    };
  }
  const ck = explainCk(output);
  return ck.needsLogin || /Could not reach/.test(ck.title) ? ck : explainInstall(output);
}

function fail(
  step: StepId,
  why: { title: string; message: string; fix: string; needsLogin?: boolean },
  output: string,
  canRetry: boolean,
  root: string | null,
  emit: (e: SetupEvent) => void,
): void {
  emit({ type: 'step', id: step, label: STEP_LABELS[step], state: 'failed' });
  emit({ type: 'failed', step, ...why, canRetry, root, log: output.slice(-3000) });
}

/**
 * Signs the developer in to the CoreKit package feed (Azure Artifacts), using Microsoft's own tools:
 * vsts-npm-auth on Windows, ado-npm-auth on macOS and Linux. They open the normal Microsoft sign-in and save the
 * login in the developer's own user npm settings. Launchpad never sees or stores the login, and never writes it to a project.
 * It then checks the feed really lets this account in, so "signed in" always means it works.
 */
export async function signInCoreKit(
  root: string,
  deps: Deps,
  emit: (e: SetupEvent) => void,
  signal?: AbortSignal,
  platform: NodeJS.Platform = process.platform,
): Promise<void> {
  const log = (text: string) => emit({ type: 'log', text });
  // The sign-in tools themselves come from the public registry, whatever default registry the developer has set.
  const env = { npm_config_registry: 'https://registry.npmjs.org/' };
  // The tool reads the feed address from an .npmrc. It uses a throwaway one in a temporary folder, so nothing is written into
  // the developer's project (which may be an empty folder waiting for a new project).
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-signin-'));
  fs.writeFileSync(path.join(work, '.npmrc'), `@ck-core:registry=${CORE_KIT_REGISTRY}\n`);
  const runIn = (command: string, args: string[]) => deps.run(command, args, { cwd: work, onLog: log, signal, env });

  try {
    emit({ type: 'step', id: 'login', label: STEP_LABELS.login, state: 'running' });
    // -ReadOnly: Launchpad only downloads packages, so it asks for a read-only token, the least access that does the job.
    // An existing valid token is not replaced. The login is saved in the developer's user .npmrc, not in the project.
    const tool = platform === 'win32' ? ['--yes', 'vsts-npm-auth', '-config', '.npmrc', '-ReadOnly'] : ['--yes', 'ado-npm-auth'];
    const signedIn = await runIn('npx', tool);
    if (signedIn.code !== 0) return fail('login', explainLogin(signedIn.output), signedIn.output, true, root, emit);
    emit({ type: 'step', id: 'login', label: STEP_LABELS.login, state: 'done' });

    emit({ type: 'step', id: 'check', label: STEP_LABELS.check, state: 'running' });
    const checked = await checkFeedAccess(runIn);
    if (!hasVersion(checked)) {
      const auth = explainCk(checked.output);
      const stillBlocked = auth.needsLogin
        ? {
            title: 'You are signed in, but the CoreKit feed still says no',
            message: 'Your Microsoft account signed in fine, but it does not have access to the CoreKit feed.',
            fix: 'Ask whoever manages Azure DevOps for Microsoft to give your account access to the CoreKit feed (the Reader role is enough). Then press Sign in again.',
            needsLogin: true,
          }
        : auth;
      return fail('check', stillBlocked, checked.output, true, root, emit);
    }
    emit({ type: 'step', id: 'check', label: STEP_LABELS.check, state: 'done' });
    emit({ type: 'done', root, notes: ['Signed in to the CoreKit feed. This computer can now download the CK controls.'], warnings: [] });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Something went wrong.';
    emit({ type: 'failed', step: 'login', title: 'The sign-in could not start', message, fix: 'Try again.', canRetry: true, root, log: '', needsLogin: true });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Plain-language reasons the sign-in tool itself did not finish. */
export function explainLogin(output: string): { title: string; message: string; fix: string; needsLogin: boolean } {
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN/i.test(output)) {
    return {
      title: 'Could not download the sign-in tool',
      message: 'The internet connection (or the company network) stopped the download.',
      fix: 'Check the connection (and the VPN, if you use one), then press Sign in again.',
      needsLogin: true,
    };
  }
  if (/not recognized|not found|ENOENT|command failed/i.test(output) && !/cancel|denied|declined/i.test(output)) {
    return {
      title: 'The sign-in tool could not start',
      message: 'Launchpad could not run Microsoft\'s sign-in tool on this computer.',
      fix: 'You can sign in by hand instead: in Azure DevOps open Artifacts, choose the CoreKit feed, press "Connect to feed", pick npm and follow the steps. Then come back and press Try again.',
      needsLogin: true,
    };
  }
  return {
    title: 'The sign-in did not finish',
    message: 'The Microsoft sign-in was closed, or it was not completed.',
    fix: 'Press Sign in again. If a sign-in window or browser tab opens, finish it there with your work account.',
    needsLogin: true,
  };
}

/** Plain-language reasons for the failures people actually meet. */
export function explainCk(output: string): { title: string; message: string; fix: string; needsLogin?: boolean } {
  if (/E401|E403|ENEEDAUTH|Unable to authenticate|401 Unauthorized|403 Forbidden|needs authentication|\b404\b[\s\S]*ck-core/i.test(output)) {
    return {
      title: 'The CK controls need your CoreKit login',
      message: 'The CoreKit package feed would not let this computer download the CK controls. Each developer signs in once on their own computer.',
      fix: 'Press "Sign in to CoreKit" below. A Microsoft sign-in opens: use your work account. Launchpad carries on by itself afterwards.',
      needsLogin: true,
    };
  }
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN|network/i.test(output)) {
    return {
      title: 'Could not reach the package feed',
      message: 'The internet connection (or the company network) stopped the download.',
      fix: 'Check the connection (and the VPN, if you use one), then press Try again.',
    };
  }
  return {
    title: 'The CK controls could not be installed',
    message: 'npm stopped with an error. The last lines of its output are below.',
    fix: 'Read the details below. If it is not clear, copy them and ask for help, then press Try again.',
  };
}

function explainCreate(output: string, version: string): { title: string; message: string; fix: string } {
  if (/404|Not Found|notarget|No matching version/i.test(output)) {
    return { title: `Angular ${version} was not found`, message: 'That version does not exist, or the package registry cannot be reached.', fix: 'Pick another version, such as 22.3, and try again.' };
  }
  if (/Unknown argument|Unknown option/i.test(output)) {
    return { title: `Angular ${version} did not accept the settings`, message: 'This version of Angular is too old or too new for the way Launchpad creates projects.', fix: 'Pick another version, such as 22.3.' };
  }
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN/i.test(output)) {
    return { title: 'Could not reach the package registry', message: 'The internet connection stopped the download.', fix: 'Check the connection and try again.' };
  }
  return { title: 'The Angular project could not be created', message: 'The Angular tool stopped with an error. The last lines of its output are below.', fix: 'Read the details below, fix what they describe, and try again.' };
}

function explainInstall(output: string): { title: string; message: string; fix: string } {
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN/i.test(output)) {
    return { title: 'Could not download the packages', message: 'The internet connection stopped the download.', fix: 'Check the connection and try again.' };
  }
  return { title: 'The packages could not be installed', message: 'npm stopped with an error. The last lines of its output are below.', fix: 'Read the details below, then try again.' };
}

/** Tells npm where the CoreKit packages live. No login is written here. Each developer's login stays in their own user settings. */
export function ensureScopeRegistry(root: string): void {
  const file = path.join(root, '.npmrc');
  const line = `@ck-core:registry=${CORE_KIT_REGISTRY}`;
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (current.includes('@ck-core:registry')) return;
  const header = current ? '' : '# Where the CoreKit packages come from. No login is stored here: each developer signs in on their own computer.\n';
  fs.writeFileSync(file, `${current}${current && !current.endsWith('\n') ? '\n' : ''}${header}${line}\n`);
}

/* ------------------------------------------------------------------------------------------------ */
/* Wiring the CK controls into the app. Each edit is skipped, with a note, if the file is not as expected. */

function addImportLine(src: string, line: string): string {
  const lines = src.split('\n');
  let last = -1;
  lines.forEach((l, i) => {
    if (/^import\s.*;\s*$/.test(l)) last = i;
  });
  lines.splice(last + 1, 0, line);
  return lines.join('\n');
}

function addToNamedImport(src: string, from: string, name: string): string | null {
  const re = new RegExp(`import\\s*\\{([^}]*)\\}\\s*from\\s*'${from.replace(/[/@]/g, '\\$&')}';`);
  const m = re.exec(src);
  if (!m) return null;
  if (new RegExp(`\\b${name}\\b`).test(m[1])) return src;
  return src.replace(re, `import {${m[1].replace(/\s+$/, '')}, ${name} } from '${from}';`);
}

export function wireAppConfig(src: string, projectName: string): string | null {
  if (src.includes('CkControlsModule')) return src;
  let out = addToNamedImport(src, '@angular/core', 'importProvidersFrom');
  if (out === null || !/providers:\s*\[/.test(out)) return null;
  const needsHttp = !out.includes('provideHttpClient');
  if (needsHttp) out = addImportLine(out, "import { provideHttpClient } from '@angular/common/http';");
  out = addImportLine(out, "import { CkControlsModule } from '@ck-core/ck-controls';");
  const providers = [
    ...(needsHttp ? ['    provideHttpClient(),'] : []),
    '    importProvidersFrom(',
    '      CkControlsModule.forRoot({',
    "        apiUrl: '/api/', // change to this project's API address",
    "        defaultImage: { profile: '', default: '' },",
    `        projectName: '${projectName}',`,
    "        apiAuthentication: { header: 'Authorization', key: '' },",
    '      }),',
    '    ),',
  ].join('\n');
  return out.replace(/providers:\s*\[/, `providers: [\n${providers}`);
}

export function wireAppComponent(src: string): string | null {
  if (src.includes('CkControlsModule')) return src;
  const m = /imports:\s*\[([^\]]*)\]/.exec(src);
  if (!m) return null;
  const list = m[1].trim() ? `${m[1].trim().replace(/,$/, '')}, CkControlsModule` : 'CkControlsModule';
  return addImportLine(src.replace(/imports:\s*\[[^\]]*\]/, `imports: [${list}]`), "import { CkControlsModule } from '@ck-core/ck-controls';");
}

const PLACEHOLDER_TEMPLATE = /is only a placeholder/;

/** "1MB", "500kB", "2.5MB" as kilobytes, or null if it is not a size. */
function sizeInKb(size: unknown): number | null {
  const m = /^(\d+(?:\.\d+)?)\s*(kb|mb|b)?$/i.exec(String(size).trim());
  if (!m) return null;
  const n = Number.parseFloat(m[1]);
  const unit = (m[2] ?? 'b').toLowerCase();
  return unit === 'mb' ? n * 1024 : unit === 'kb' ? n : n / 1024;
}

/**
 * Angular stops a production build when the main file is over 1 MB. The CK controls with Bootstrap come to about 1.5 MB,
 * so the limits are raised to suit. A limit that is already higher is left alone.
 */
const BUDGET_WARNING = '2MB';
const BUDGET_ERROR = '4MB';
/** These CK dependencies are not in the newer module format. Naming them stops Angular warning about each one on every build. */
const COMMONJS_DEPENDENCIES = ['moment', 'moment-timezone', 'guid-typescript', 'crypto-js'];

export function wireStylesJson(raw: string): string | null {
  try {
    const json = JSON.parse(raw) as { projects?: Record<string, any> };
    let changed = false;
    for (const project of Object.values(json.projects ?? {})) {
      const build = project?.architect?.build;
      const options = build?.options;
      if (!options || !Array.isArray(options.styles)) continue;
      for (const css of ['node_modules/bootstrap-icons/font/bootstrap-icons.css', 'node_modules/bootstrap/dist/css/bootstrap.min.css']) {
        if (!options.styles.includes(css)) {
          options.styles.unshift(css);
          changed = true;
        }
      }
      for (const config of Object.values<any>(build.configurations ?? {})) {
        if (!Array.isArray(config?.budgets)) continue;
        for (const budget of config.budgets) {
          if (budget?.type !== 'initial') continue;
          for (const [key, target] of [['maximumWarning', BUDGET_WARNING], ['maximumError', BUDGET_ERROR]] as const) {
            const current = sizeInKb(budget[key]);
            if (current !== null && current < sizeInKb(target)!) {
              budget[key] = target;
              changed = true;
            }
          }
        }
      }
      const allowed: string[] = Array.isArray(options.allowedCommonJsDependencies) ? options.allowedCommonJsDependencies : [];
      const missing = COMMONJS_DEPENDENCIES.filter((d) => !allowed.includes(d));
      if (missing.length) {
        options.allowedCommonJsDependencies = [...allowed, ...missing];
        changed = true;
      }
    }
    return changed ? JSON.stringify(json, null, 2) + '\n' : raw;
  } catch {
    return null;
  }
}

export function wireCk(root: string, info: { isNew: boolean; name: string }): { notes: string[]; warnings: string[] } {
  const notes: string[] = [];
  const warnings: string[] = [];
  const read = (rel: string) => {
    const file = path.join(root, rel);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  };
  const write = (rel: string, text: string) => fs.writeFileSync(path.join(root, rel), text);

  const config = read('src/app/app.config.ts');
  const wiredConfig = config === null ? null : wireAppConfig(config, info.name);
  if (wiredConfig !== null && wiredConfig !== config) {
    write('src/app/app.config.ts', wiredConfig);
    notes.push('Added the CK controls and the HTTP client to src/app/app.config.ts');
  } else if (wiredConfig === null) {
    warnings.push('Could not add the CK controls to src/app/app.config.ts automatically. Add CkControlsModule.forRoot(...) there by hand.');
  }

  const app = read('src/app/app.ts');
  const wiredApp = app === null ? null : wireAppComponent(app);
  if (wiredApp !== null && wiredApp !== app) {
    write('src/app/app.ts', wiredApp);
    notes.push('Made the CK controls available in src/app/app.ts');
  } else if (wiredApp === null) {
    warnings.push('Could not import the CK controls into src/app/app.ts automatically.');
  }

  const html = read('src/app/app.html');
  // The sample page Angular makes says "is only a placeholder". While that is still there it is filler, not the developer's work,
  // so it is replaced, whether the project was just created or finished off later. Any page the developer has written is left alone.
  if (html !== null && PLACEHOLDER_TEMPLATE.test(html)) {
    write('src/app/app.html', '<ck-toasts></ck-toasts>\n<router-outlet />\n');
    notes.push('Replaced the sample page in src/app/app.html with the toast messages and the page outlet');
    // Angular's own sample test looks for the sample heading, so it would fail once the sample page is gone.
    const spec = read('src/app/app.spec.ts');
    if (spec !== null && /should render title/.test(spec) && /Hello, /.test(spec)) {
      const fixed = spec.replace(/(\r?\n)  it\('should render title', \(\) => \{[\s\S]*?\r?\n  \}\);(\r?\n)/, '$2');
      if (fixed !== spec) {
        write('src/app/app.spec.ts', fixed);
        notes.push('Removed the sample heading test from src/app/app.spec.ts, because the sample page is gone');
      }
    }
  } else if (html !== null && !html.includes('<ck-toasts')) {
    warnings.push('Add <ck-toasts></ck-toasts> once to src/app/app.html so messages can show.');
  }

  const angularJson = read('angular.json');
  const wiredJson = angularJson === null ? null : wireStylesJson(angularJson);
  if (wiredJson !== null && wiredJson !== angularJson) {
    write('angular.json', wiredJson);
    notes.push('Set up angular.json: the Bootstrap styles, and size limits that suit the CK controls');
  } else if (wiredJson === null) {
    warnings.push('Could not add the Bootstrap styles to angular.json automatically.');
  }

  // The CK theme files live inside the package. Use the ones that exist.
  const ckDir = path.join(root, 'node_modules', '@ck-core', 'ck-controls');
  const themeNames = ['ck-theme.scss', 'ck-dropdown-global.scss', 'ck-date-picker-global.scss'];
  const baseDirs = ['', 'src/lib/styles/', 'lib/styles/'];
  const uses = themeNames
    .map((n) => baseDirs.map((b) => b + n).find((rel) => fs.existsSync(path.join(ckDir, rel))))
    .filter((rel): rel is string => !!rel)
    .map((rel) => `@use '@ck-core/ck-controls/${rel}';`);
  const stylesFile = ['src/styles.scss'].find((f) => read(f) !== null);
  if (stylesFile && uses.length) {
    const styles = read(stylesFile) ?? '';
    const missing = uses.filter((u) => !styles.includes(u));
    if (missing.length) {
      write(stylesFile, `${missing.join('\n')}\n\n${styles}`);
      notes.push('Added the CK theme to src/styles.scss');
    }
  } else if (!uses.length) {
    warnings.push('Could not find the CK theme files in the package, so the CK styles were not added.');
  }
  return { notes, warnings };
}

/** Builds the project to see whether it is healthy. Nothing is changed. */
export async function checkBuild(root: string, deps: Deps, emit: (e: SetupEvent) => void, signal?: AbortSignal): Promise<void> {
  const log = (text: string) => emit({ type: 'log', text });
  emit({ type: 'step', id: 'verify', label: STEP_LABELS.verify, state: 'running' });
  const built = await deps.run('npm', ['run', 'build'], { cwd: root, onLog: log, signal });
  if (built.code !== 0) return fail('verify', explainBuild(built.output), built.output, false, root, emit);
  emit({ type: 'step', id: 'verify', label: STEP_LABELS.verify, state: 'done' });
  emit({ type: 'done', root, notes: ['The project builds.'], warnings: [] });
}
