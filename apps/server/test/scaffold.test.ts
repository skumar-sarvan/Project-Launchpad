import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { inspectProject, suggestProjectName } from '../src/project.ts';
import {
  ckPackages,
  createProject,
  explainBuild,
  explainCk,
  explainLogin,
  newProjectArgs,
  normaliseAngularVersion,
  repairProject,
  setupCk,
  signInCoreKit,
  validateName,
  wireAppComponent,
  wireAppConfig,
  wireStylesJson,
  type SetupEvent,
} from '../src/scaffold.ts';
import { copyAngularFixture, fakeRunner, makeProject, tempDir } from './helpers.ts';

const read = (root: string, rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

async function collect(job: (emit: (e: SetupEvent) => void) => Promise<void>) {
  const events: SetupEvent[] = [];
  await job((e) => events.push(e));
  return events;
}
const steps = (events: SetupEvent[]) => events.filter((e) => e.type === 'step').map((e) => `${(e as any).id}:${(e as any).state}`);
const last = (events: SetupEvent[]) => events.at(-1)!;

describe('what Launchpad finds in a folder', () => {
  it('knows an empty folder, even with a .git folder in it', () => {
    const root = tempDir();
    assert.equal(inspectProject(root).kind, 'empty');
    fs.mkdirSync(path.join(root, '.git'));
    assert.equal(inspectProject(root).kind, 'empty');
  });

  it('knows an Angular project with the CK controls is ready', () => {
    assert.equal(inspectProject(makeProject()).kind, 'ready');
  });

  it('knows an Angular project without the CK controls needs them', () => {
    const root = makeProject({ 'package.json': JSON.stringify({ name: 'x', dependencies: { '@angular/core': '^22.0.0' } }) });
    assert.equal(inspectProject(root).kind, 'needs-library');
  });

  it('knows a folder of other files is not an Angular project', () => {
    const root = tempDir();
    fs.writeFileSync(path.join(root, 'notes.txt'), 'hello');
    const info = inspectProject(root);
    assert.equal(info.kind, 'not-angular');
    assert.equal(info.isEmpty, false);
  });

  it('knows a Node project that is not Angular', () => {
    const root = makeProject({ 'package.json': JSON.stringify({ name: 'api', dependencies: { express: '5' } }) });
    assert.equal(inspectProject(root).kind, 'not-angular');
  });

  it('turns a folder name into a name Angular accepts', () => {
    assert.equal(suggestProjectName('My.Client Web'), 'my-client-web');
    assert.equal(suggestProjectName('2024 Site'), 'app-2024-site');
    assert.equal(suggestProjectName('###'), 'my-app');
  });
});

describe('checking what the developer typed', () => {
  it('accepts normal names and refuses the rest', () => {
    assert.equal(validateName(' my-app '), 'my-app');
    for (const bad of ['', 'My App', '1app', 'app_', 'app-', '../x', 'a b', 'x'.repeat(80)]) assert.throws(() => validateName(bad), /project name/, bad);
  });

  it('accepts Angular versions as 22.3, 21, 20.1.0 or latest, and refuses anything else', () => {
    assert.deepEqual(normaliseAngularVersion('22.3'), { spec: '22.3', major: 22 });
    assert.deepEqual(normaliseAngularVersion('21'), { spec: '21', major: 21 });
    assert.equal(normaliseAngularVersion('latest').spec, 'latest');
    for (const bad of ['', 'next', '22.3.1-rc.0', '22; rm -rf /', '$(whoami)', '^22']) assert.throws(() => normaliseAngularVersion(bad), /Angular version/, bad);
  });

  it('only sends options the Angular version understands', () => {
    const modern = newProjectArgs('a', '22.3', 22, false);
    assert.ok(modern.includes('--zoneless=false') && modern.includes('--ai-config=none'));
    const v20 = newProjectArgs('a', '20', 20, false);
    assert.ok(v20.includes('--zoneless=false') && !v20.includes('--ai-config=none'));
    const v19 = newProjectArgs('a', '19', 19, false);
    assert.ok(!v19.includes('--zoneless=false') && !v19.includes('--ai-config=none'));
    assert.ok(newProjectArgs('a', '22.3', 22, true).includes('--skip-git'));
    assert.equal(modern[1], '@angular/cli@22.3');
  });
});

describe('creating a project', () => {
  it('creates it in an empty folder, installs, adds and wires the CK controls, and checks the build', async () => {
    const root = tempDir();
    const fake = fakeRunner();
    const events = await collect((emit) => createProject({ path: root, name: 'my-app', angularVersion: '22.3', subfolder: false }, { run: fake.run }, emit));

    assert.deepEqual(steps(events), [
      'access:running', 'access:done', 'create:running', 'create:done', 'install:running', 'install:done', 'wire:running', 'wire:done', 'verify:running', 'verify:done',
    ]);
    assert.equal(last(events).type, 'done');
    // CoreKit access is checked first, with the feed address on the command line, before anything is made.
    assert.deepEqual(fake.calls[0].args.slice(0, 3), ['view', '@ck-core/ck-controls', 'version']);
    assert.match(fake.calls[0].args[3], /^--@ck-core:registry=https:\/\/pkgs\.dev\.azure\.com\//);
    // Angular and the CK controls are installed together, in one install, with no separate plain install before it.
    const installs = fake.calls.filter((c) => c.command === 'npm' && c.args[0] === 'install');
    assert.equal(installs.length, 1);
    assert.ok(installs[0].args.includes('@ck-core/ck-controls@~22.3.0') && installs[0].args.includes('bootstrap@^5.3.8'));
    // The size limits the CK controls need are set, so the first build does not stop on Angular's 1 MB default.
    const budgets = JSON.parse(read(root, 'angular.json')).projects['demo-app'].architect.build.configurations.production.budgets;
    assert.deepEqual(budgets.find((b: any) => b.type === 'initial'), { type: 'initial', maximumWarning: '2MB', maximumError: '4MB' });
    // The Angular tool was asked for the version chosen, in this folder.
    const create = fake.calls.find((c) => c.command === 'npx')!;
    assert.equal(create.command, 'npx');
    assert.ok(create.args.includes('@angular/cli@22.3') && create.args.includes('my-app'));
    assert.equal(create.cwd, root);
    // Wiring happened on real generated files.
    assert.match(read(root, 'src/app/app.config.ts'), /CkControlsModule\.forRoot\(/);
    assert.match(read(root, 'src/app/app.config.ts'), /projectName: 'my-app'/);
    assert.match(read(root, 'src/app/app.ts'), /imports: \[RouterOutlet, CkControlsModule\]/);
    assert.equal(read(root, 'src/app/app.html'), '<ck-toasts></ck-toasts>\n<router-outlet />\n');
    assert.match(read(root, 'angular.json'), /bootstrap\.min\.css/);
    assert.match(read(root, 'src/styles.scss'), /@use '@ck-core\/ck-controls\/ck-theme\.scss';/);
    // The feed address is saved, but no login is.
    const npmrc = read(root, '.npmrc');
    assert.match(npmrc, /@ck-core:registry=https:\/\/pkgs\.dev\.azure\.com\/microknot\/CoreKit/);
    assert.ok(!/_auth|_password|username/i.test(npmrc));
    // And Launchpad now sees it as ready.
    assert.equal(inspectProject(root).kind, 'ready');
  });

  it('creates it in a new folder inside a folder that already has files', async () => {
    const base = tempDir();
    fs.writeFileSync(path.join(base, 'notes.txt'), 'keep me');
    const fake = fakeRunner();
    const events = await collect((emit) => createProject({ path: base, name: 'new-site', angularVersion: '22.3', subfolder: true }, { run: fake.run }, emit));
    assert.equal(last(events).type, 'done');
    assert.equal(fake.calls.find((c) => c.command === 'npx')!.cwd, path.join(base, 'new-site'));
    assert.equal(read(base, 'notes.txt'), 'keep me');
  });

  it('refuses to create in a folder that has files, unless it is told to use a sub-folder', async () => {
    const base = tempDir();
    fs.writeFileSync(path.join(base, 'notes.txt'), 'x');
    const fake = fakeRunner();
    const events = await collect((emit) => createProject({ path: base, name: 'a', angularVersion: '22.3', subfolder: false }, { run: fake.run }, emit));
    assert.equal(last(events).type, 'failed');
    assert.match((last(events) as any).message, /not empty/);
    assert.equal(fake.calls.length, 0);
  });

  it('refuses a sub-folder that already has files in it, and a name or version that is not valid', async () => {
    const base = tempDir();
    fs.mkdirSync(path.join(base, 'taken'));
    fs.writeFileSync(path.join(base, 'taken', 'f.txt'), 'x');
    const fake = fakeRunner();
    const run = (name: string, angularVersion: string) => collect((emit) => createProject({ path: base, name, angularVersion, subfolder: true }, { run: fake.run }, emit));
    assert.match((last(await run('taken', '22.3')) as any).message, /already a folder called/);
    assert.match((last(await run('Bad Name', '22.3')) as any).message, /project name/);
    assert.match((last(await run('ok', '22; rm -rf /')) as any).message, /Angular version/);
    assert.equal(fake.calls.length, 0, 'nothing was run');
  });

  it('skips git when a .git folder is already there', async () => {
    const root = tempDir();
    fs.mkdirSync(path.join(root, '.git'));
    const fake = fakeRunner();
    await collect((emit) => createProject({ path: root, name: 'a', angularVersion: '22.3', subfolder: false }, { run: fake.run }, emit));
    assert.ok(fake.calls.find((c) => c.command === 'npx')!.args.includes('--skip-git'));
  });

  it('says which Angular versions do not exist', async () => {
    const root = tempDir();
    const fake = fakeRunner((c) => (c.command === 'npx' ? { code: 1, output: 'npm error code ETARGET\nnpm error notarget No matching version found for @angular/cli@99.9' } : null));
    const events = await collect((emit) => createProject({ path: root, name: 'a', angularVersion: '99.9', subfolder: false }, { run: fake.run }, emit));
    const failed = last(events) as Extract<SetupEvent, { type: 'failed' }>;
    assert.equal(failed.step, 'create');
    assert.match(failed.title, /Angular 99\.9 was not found/);
    assert.equal(failed.canRetry, false);
  });

  it('finds a missing CoreKit login first, in seconds, before anything is created', async () => {
    const root = tempDir();
    const fake = fakeRunner((c) => (c.args[0] === 'view' ? { code: 1, output: 'npm error code E401\nnpm error Unable to authenticate, need: Basic realm' } : null));
    const events = await collect((emit) => createProject({ path: root, name: 'a', angularVersion: '22.3', subfolder: false }, { run: fake.run }, emit));
    const failed = last(events) as Extract<SetupEvent, { type: 'failed' }>;
    assert.equal(failed.step, 'access');
    assert.equal(failed.canRetry, true);
    assert.equal(failed.root, root);
    assert.match(failed.title, /CoreKit login/);
    assert.match(failed.fix, /Sign in to CoreKit/);
    assert.equal(failed.needsLogin, true, 'the screen offers the Sign in button');
    assert.equal(fake.calls.length, 1, 'nothing else was run: no Angular project, no install');
    assert.equal(inspectProject(root).kind, 'empty', 'the folder is still empty, ready to try again');
  });

  it('keeps the Angular project and offers to sign in if the login is lost part-way', async () => {
    const root = tempDir();
    const fake = fakeRunner((c) => (c.args.includes('@ck-core/ck-controls@~22.3.0') ? { code: 1, output: 'npm error code E401\nnpm error Unable to authenticate' } : null));
    const events = await collect((emit) => createProject({ path: root, name: 'a', angularVersion: '22.3', subfolder: false }, { run: fake.run }, emit));
    const failed = last(events) as Extract<SetupEvent, { type: 'failed' }>;
    assert.equal(failed.step, 'install');
    assert.equal(failed.needsLogin, true);
    assert.ok(fs.existsSync(path.join(root, 'package.json')), 'the Angular project files are still there');
    assert.equal(inspectProject(root).kind, 'needs-library', 'the wizard can finish it with "Add the CK controls"');
  });

  it('retries once, allowing mismatched peer versions, when npm cannot agree on versions', async () => {
    const root = tempDir();
    const fake = fakeRunner((c) => (c.args.includes('@ck-core/ck-controls@~22.3.0') && !c.args.includes('--legacy-peer-deps') ? { code: 1, output: 'npm error code ERESOLVE' } : null));
    const events = await collect((emit) => createProject({ path: root, name: 'a', angularVersion: '22.3', subfolder: false }, { run: fake.run }, emit));
    assert.equal(last(events).type, 'done');
    assert.equal(fake.calls.filter((c) => c.args.includes('--legacy-peer-deps')).length, 1);
  });

  it('keeps the project and says so when the first build fails', async () => {
    const root = tempDir();
    const fake = fakeRunner((c) => (c.args.join(' ') === 'run build' ? { code: 1, output: 'Error: NG8001 something is wrong' } : null));
    const events = await collect((emit) => createProject({ path: root, name: 'a', angularVersion: '22.3', subfolder: false }, { run: fake.run }, emit));
    const failed = last(events) as Extract<SetupEvent, { type: 'failed' }>;
    assert.equal(failed.step, 'verify');
    assert.equal(failed.canRetry, false);
    assert.equal(failed.root, root);
    assert.match(failed.log, /NG8001/);
  });

  it('allows only the Angular build tool\'s own install scripts', async () => {
    const root = tempDir();
    const listing = ['2 packages have install scripts blocked:', '  esbuild@0.28.2 (postinstall: node install.js)', '  evil-package@1.0.0 (postinstall: node steal.js)'].join('\n');
    const fake = fakeRunner((c) => (c.args.join(' ') === 'install-scripts ls' ? { code: 0, output: listing } : null));
    await collect((emit) => createProject({ path: root, name: 'a', angularVersion: '22.3', subfolder: false }, { run: fake.run }, emit));
    const approve = fake.calls.find((c) => c.args[0] === 'install-scripts' && c.args[1] === 'approve')!;
    assert.deepEqual(approve.args.slice(2), ['esbuild']);
  });
});

describe('adding the CK controls to an existing project', () => {
  it('adds and wires them without replacing the project\'s own page', async () => {
    const root = tempDir();
    copyAngularFixture(root);
    fs.writeFileSync(path.join(root, 'src/app/app.html'), '<h1>My own page</h1>\n<router-outlet />\n');
    const fake = fakeRunner();
    const events = await collect((emit) => setupCk(root, { run: fake.run }, emit));
    assert.equal(last(events).type, 'done');
    assert.equal(read(root, 'src/app/app.html'), '<h1>My own page</h1>\n<router-outlet />\n');
    const done = last(events) as Extract<SetupEvent, { type: 'done' }>;
    assert.ok(done.warnings.some((w) => w.includes('<ck-toasts>')), 'it reminds the developer to add the toasts');
    assert.match(read(root, 'src/app/app.config.ts'), /CkControlsModule/);
  });

  it('says plainly when the folder is not an Angular project', async () => {
    const root = makeProject({ 'package.json': JSON.stringify({ name: 'api', dependencies: {} }) });
    const events = await collect((emit) => setupCk(root, { run: fakeRunner().run }, emit));
    assert.match((last(events) as any).message, /not look like an Angular project/);
  });
});

describe('the edits to the project\'s files', () => {
  const fixture = (rel: string) => fs.readFileSync(new URL(`./fixtures/ng22/${rel}`, import.meta.url), 'utf8');

  it('adds the providers to the real Angular 22.3 app.config.ts, and does it only once', () => {
    const once = wireAppConfig(fixture('src/app/app.config.ts.fixture'), 'demo')!;
    assert.match(once, /import \{[^}]*importProvidersFrom[^}]*\} from '@angular\/core';/);
    assert.match(once, /import \{ provideHttpClient \} from '@angular\/common\/http';/);
    assert.match(once, /providers: \[\n    provideHttpClient\(\),\n    importProvidersFrom\(/);
    assert.match(once, /provideRouter\(routes\)/, 'what was there is kept');
    assert.equal(wireAppConfig(once, 'demo'), once);
  });

  it('does not add the HTTP client twice if the project already has it', () => {
    const src = "import { ApplicationConfig } from '@angular/core';\nimport { provideHttpClient } from '@angular/common/http';\nexport const appConfig: ApplicationConfig = { providers: [provideHttpClient()] };\n";
    assert.equal((wireAppConfig(src, 'x')!.match(/provideHttpClient\(\)/g) ?? []).length, 1);
  });

  it('gives up, rather than guess, when the file is not shaped as expected', () => {
    assert.equal(wireAppConfig('export const x = 1;', 'demo'), null);
    assert.equal(wireAppComponent('export class App {}'), null);
  });

  it('imports the CK controls into the app component, once', () => {
    const once = wireAppComponent(fixture('src/app/app.ts.fixture'))!;
    assert.match(once, /imports: \[RouterOutlet, CkControlsModule\]/);
    assert.match(once, /import \{ CkControlsModule \} from '@ck-core\/ck-controls';/);
    assert.equal(wireAppComponent(once), once);
  });

  it('adds the Bootstrap styles to angular.json, once, and leaves the rest alone', () => {
    const once = wireStylesJson(fixture('angular.json'))!;
    const json = JSON.parse(once);
    assert.deepEqual(json.projects['demo-app'].architect.build.options.styles, [
      'node_modules/bootstrap/dist/css/bootstrap.min.css',
      'node_modules/bootstrap-icons/font/bootstrap-icons.css',
      'src/styles.scss',
    ]);
    assert.equal(wireStylesJson(once), once);
    assert.equal(wireStylesJson('{ not json'), null);
  });
});

describe('explaining a CK install failure', () => {
  it('tells a missing login from a network problem from anything else', () => {
    assert.match(explainCk('npm error code E403').title, /login/);
    assert.match(explainCk("npm error 404 '@ck-core/ck-controls@~22.3.0' is not in this registry").title, /login/);
    assert.match(explainCk('npm error code ETIMEDOUT').title, /Could not reach/);
    assert.match(explainCk('npm error something else').title, /could not be installed/);
  });
});

describe('signing in to CoreKit', () => {
  const feed = (c: { command: string; args: string[] }) => c.command === 'npm' && c.args[0] === 'view';
  const works = (c: { command: string; args: string[] }) => (feed(c) ? { code: 0, output: '22.3.3\n' } : null);

  it("uses Microsoft's Windows sign-in on Windows, in a throwaway folder, and writes nothing into the project", async () => {
    const root = tempDir(); // an empty folder, waiting for a new project
    const fake = fakeRunner(works);
    const events = await collect((emit) => signInCoreKit(root, { run: fake.run }, emit, undefined, 'win32'));

    assert.deepEqual(steps(events), ['login:running', 'login:done', 'check:running', 'check:done']);
    assert.equal(last(events).type, 'done');
    const [signIn, check] = fake.calls;
    assert.deepEqual([signIn.command, ...signIn.args], ['npx', '--yes', 'vsts-npm-auth', '-config', '.npmrc', '-ReadOnly']);
    assert.equal(signIn.env?.['npm_config_registry'], 'https://registry.npmjs.org/', 'the tool comes from the public registry');
    assert.deepEqual([check.command, ...check.args.slice(0, 3)], ['npm', 'view', '@ck-core/ck-controls', 'version']);
    assert.match(check.args[3], /^--@ck-core:registry=/);
    // The tool ran in a temporary folder, not in the project, and that folder is gone afterwards.
    assert.notEqual(signIn.cwd, root);
    assert.ok(signIn.cwd.startsWith(os.tmpdir()));
    assert.ok(!fs.existsSync(signIn.cwd), 'the temporary folder was removed');
    // The project is untouched: still empty, so a new project can be created in it.
    assert.deepEqual(fs.readdirSync(root), []);
    assert.equal(inspectProject(root).kind, 'empty');
  });

  it('uses the cross-platform tool on macOS and Linux', async () => {
    for (const platform of ['darwin', 'linux'] as const) {
      const fake = fakeRunner(works);
      await collect((emit) => signInCoreKit(tempDir(), { run: fake.run }, emit, undefined, platform));
      assert.deepEqual([fake.calls[0].command, ...fake.calls[0].args], ['npx', '--yes', 'ado-npm-auth'], platform);
    }
  });

  it('says so, and offers to try again, when the sign-in is closed or not finished', async () => {
    const fake = fakeRunner((c) => (c.args.includes('vsts-npm-auth') ? { code: 1, output: 'Sign-in was cancelled by the user.' } : null));
    const events = await collect((emit) => signInCoreKit(tempDir(), { run: fake.run }, emit, undefined, 'win32'));
    const failed = last(events) as Extract<SetupEvent, { type: 'failed' }>;
    assert.equal(failed.step, 'login');
    assert.equal(failed.needsLogin, true);
    assert.equal(failed.canRetry, true);
    assert.match(failed.title, /did not finish/);
    assert.equal(fake.calls.length, 1, 'it does not go on to check the feed');
  });

  it('tells apart a tool that cannot start, a network problem and a closed window', () => {
    assert.match(explainLogin("'npx' is not recognized as an internal or external command").title, /could not start/);
    assert.match(explainLogin('npm error code ETIMEDOUT').title, /Could not download/);
    assert.match(explainLogin('something closed').title, /did not finish/);
    assert.match(explainLogin("'x' is not recognized").fix, /Connect to feed/, 'it gives the by-hand route when the tool cannot run');
  });

  it('does not say "signed in" unless the feed really lets the account in', async () => {
    const blocked = fakeRunner((c) => (feed(c) ? { code: 1, output: 'npm error code E403\nnpm error 403 Forbidden' } : null));
    const events = await collect((emit) => signInCoreKit(tempDir(), { run: blocked.run }, emit, undefined, 'win32'));
    const failed = last(events) as Extract<SetupEvent, { type: 'failed' }>;
    assert.equal(failed.step, 'check');
    assert.match(failed.title, /signed in, but the CoreKit feed still says no/);
    assert.match(failed.fix, /give your account access/);

    const noVersion = fakeRunner((c) => (feed(c) ? { code: 0, output: '' } : null));
    const second = await collect((emit) => signInCoreKit(tempDir(), { run: noVersion.run }, emit, undefined, 'win32'));
    assert.equal(last(second).type, 'failed');
  });

  it('reports a network problem during the check as a network problem, not a login problem', async () => {
    const fake = fakeRunner((c) => (feed(c) ? { code: 1, output: 'npm error code ETIMEDOUT' } : null));
    const failed = last(await collect((emit) => signInCoreKit(tempDir(), { run: fake.run }, emit, undefined, 'win32'))) as Extract<SetupEvent, { type: 'failed' }>;
    assert.match(failed.title, /Could not reach the package feed/);
    assert.ok(!failed.needsLogin);
  });
});

describe('fixing a project', () => {
  const fixtureJson = () => fs.readFileSync(new URL('./fixtures/ng22/angular.json', import.meta.url), 'utf8');
  const initialBudget = (json: string) => JSON.parse(json).projects['demo-app'].architect.build.configurations.production.budgets.find((b: any) => b.type === 'initial');

  it('starts from the real Angular default, which stops at 1 MB', () => {
    assert.deepEqual(initialBudget(fixtureJson()), { type: 'initial', maximumWarning: '500kB', maximumError: '1MB' });
  });

  it('raises the size limits to suit the CK controls, once, and never lowers a limit that is already higher', () => {
    const raised = wireStylesJson(fixtureJson())!;
    assert.deepEqual(initialBudget(raised), { type: 'initial', maximumWarning: '2MB', maximumError: '4MB' });
    assert.equal(wireStylesJson(raised), raised, 'a second run changes nothing');

    const json = JSON.parse(fixtureJson());
    const budget = json.projects['demo-app'].architect.build.configurations.production.budgets.find((b: any) => b.type === 'initial');
    budget.maximumError = '8MB';
    const kept = wireStylesJson(JSON.stringify(json))!;
    assert.equal(initialBudget(kept).maximumError, '8MB', 'a higher limit the developer chose is kept');
  });

  it('leaves the other budgets alone and names the CK dependencies that are not in the newer module format', () => {
    const parsed = JSON.parse(wireStylesJson(fixtureJson())!);
    const build = parsed.projects['demo-app'].architect.build;
    assert.ok(build.configurations.production.budgets.some((b: any) => b.type === 'anyComponentStyle'));
    assert.deepEqual(build.options.allowedCommonJsDependencies, ['moment', 'moment-timezone', 'guid-typescript', 'crypto-js']);
  });

  it('repairs a project, then builds it, and says what it changed', async () => {
    const root = tempDir();
    copyAngularFixture(root);
    const fake = fakeRunner();
    const events = await collect((emit) => repairProject(root, { run: fake.run }, emit));
    assert.deepEqual(steps(events), ['wire:running', 'wire:done', 'verify:running', 'verify:done']);
    const done = last(events) as Extract<SetupEvent, { type: 'done' }>;
    assert.ok(done.notes.some((n) => /size limits/.test(n)));
    assert.deepEqual(fake.calls.map((c) => [c.command, ...c.args].join(' ')), ['npm run build'], 'it does not reinstall anything');
    assert.equal(initialBudget(read(root, 'angular.json')).maximumError, '4MB');
  });

  it('says "nothing needed changing" when the project is already set up', async () => {
    const root = tempDir();
    copyAngularFixture(root);
    await collect((emit) => repairProject(root, { run: fakeRunner().run }, emit));
    const again = last(await collect((emit) => repairProject(root, { run: fakeRunner().run }, emit))) as Extract<SetupEvent, { type: 'done' }>;
    assert.deepEqual(again.notes, ['Nothing needed changing.']);
  });

  it('keeps the project and hands over the build output when the build still fails', async () => {
    const root = tempDir();
    copyAngularFixture(root);
    const fake = fakeRunner((c) => (c.args.join(' ') === 'run build' ? { code: 1, output: "error TS2322: Type 'string' is not assignable to type 'number'" } : null));
    const failed = last(await collect((emit) => repairProject(root, { run: fake.run }, emit))) as Extract<SetupEvent, { type: 'failed' }>;
    assert.equal(failed.step, 'verify');
    assert.equal(failed.root, root);
    assert.match(failed.log, /TS2322/);
  });

  it('does not touch the developer\'s own pages when repairing', async () => {
    const root = tempDir();
    copyAngularFixture(root);
    fs.writeFileSync(path.join(root, 'src/app/app.html'), '<h1>My own page</h1>\n');
    await collect((emit) => repairProject(root, { run: fakeRunner().run }, emit));
    assert.equal(read(root, 'src/app/app.html'), '<h1>My own page</h1>\n');
  });

  it('explains a size-limit stop differently from any other build failure', () => {
    assert.match(explainBuild('Error: bundle initial exceeded maximum budget. Budget 1.00 MB was not met').title, /size limit/);
    assert.match(explainBuild('error TS2322').title, /first build failed/);
    assert.match(explainBuild('error TS2322').fix, /Fix the project/);
  });
});

describe('the sample page Angular makes', () => {
  const sample = fs.readFileSync(new URL('./fixtures/ng22/src/app/app.html', import.meta.url), 'utf8');

  it('is replaced by the toast messages and page outlet, even when a project is finished off later', async () => {
    const root = tempDir();
    copyAngularFixture(root);
    assert.match(read(root, 'src/app/app.html'), /is only a placeholder/);
    const events = await collect((emit) => setupCk(root, { run: fakeRunner().run }, emit));
    assert.equal(last(events).type, 'done');
    assert.equal(read(root, 'src/app/app.html'), '<ck-toasts></ck-toasts>\n<router-outlet />\n');
    assert.ok(!(last(events) as any).warnings.some((w: string) => w.includes('<ck-toasts>')), 'so there is nothing to warn about');
  });

  it("drops Angular's sample heading test with the sample page, and leaves other tests alone", async () => {
    const sampleSpec = [
      "describe('App', () => {",
      "  it('should create the app', () => {",
      '    expect(1).toBe(1);',
      '  });',
      '',
      "  it('should render title', () => {",
      "    expect(document.querySelector('h1')?.textContent).toContain('Hello, demo');",
      '  });',
      '});',
      '',
    ].join('\r\n');
    const root = tempDir();
    copyAngularFixture(root);
    fs.writeFileSync(path.join(root, 'src/app/app.spec.ts'), sampleSpec);
    await collect((emit) => setupCk(root, { run: fakeRunner().run }, emit));
    const after = read(root, 'src/app/app.spec.ts');
    assert.ok(!after.includes('should render title'));
    assert.ok(after.includes('should create the app'));
  });

  it('is only replaced while it is still the sample', async () => {
    assert.match(sample, /is only a placeholder/);
    const root = tempDir();
    copyAngularFixture(root);
    fs.writeFileSync(path.join(root, 'src/app/app.html'), '<header>Mine</header>\n<router-outlet />\n');
    await collect((emit) => repairProject(root, { run: fakeRunner().run }, emit));
    assert.equal(read(root, 'src/app/app.html'), '<header>Mine</header>\n<router-outlet />\n');
  });
});

describe('CK Grid packages', () => {
  it('installs AG Grid with the grid, pinned to the 22.3 line', () => {
    const list = ckPackages(22, ['controls', 'grid']);
    assert.ok(list.includes('@ck-core/ck-grid@~22.3.0'));
    assert.ok(list.includes('ag-grid-community@^36.3.0') && list.includes('ag-grid-angular@^36.3.0'));
  });
  it('does not add AG Grid when the grid is not chosen', () => {
    assert.equal(ckPackages(22, ['controls']).some((p) => p.startsWith('ag-grid')), false);
  });
});
