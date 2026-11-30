import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { checkFileAccessibility, checkTemplateAccessibility, scanProjectAccessibility } from '../src/a11y.ts';
import { AUTH_SKILL_DIR, SKILL_DIR } from '../src/config.ts';
import { DevServers, explainPreview, PreviewError } from '../src/devserver.ts';
import { ApiConfigSchema, defaultApiConfig, planApiFiles, testEndpoint, wireEnvironmentBuilds, writeApiConfig } from '../src/envconfig.ts';
import { Guard } from '../src/guard.ts';
import { Knowledge } from '../src/knowledge.ts';
import { buildDraft, summariseSource } from '../src/learn.ts';
import { humanise, routesOf, scanPages } from '../src/pages.ts';
import type { Runner } from '../src/runner.ts';
import { checkSkillUpdates, compareVersions, installedVersion } from '../src/skillupdates.ts';
import { SkillStore } from '../src/skills.ts';
import { copyAngularFixture, makeProject, tempDir } from './helpers.ts';

const write = (root: string, rel: string, content: string) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), content);
};

/* ------------------------------------------------------------------------------------------ */

describe('the preview (the project\'s own dev server)', () => {
  const angularProject = () => {
    const root = tempDir('lp-preview-');
    copyAngularFixture(root);
    write(root, 'node_modules/@angular/core/package.json', '{}');
    return root;
  };

  /** A runner that behaves like `ng serve`: prints lines, then waits until it is stopped. */
  function serveRunner(lines: string[], endsWith?: { code: number; output: string }) {
    const calls: { command: string; args: string[] }[] = [];
    const run: Runner = (command, args, o) => {
      calls.push({ command, args });
      return new Promise((resolve) => {
        for (const l of lines) o.onLog(l);
        if (endsWith) return resolve(endsWith);
        o.signal?.addEventListener('abort', () => resolve({ code: 1, output: '' }));
      });
    };
    return { run, calls };
  }

  it('starts the server on a free port Launchpad picks, and says when it is ready', async () => {
    const root = angularProject();
    const r = serveRunner(['Initial chunk files', 'Application bundle generation complete.', '  Local:   http://localhost:4301/']);
    const servers = new DevServers({ run: r.run, findPort: async () => 4301, probe: async () => true });
    const started = await servers.start(root);
    assert.deepEqual(r.calls[0], { command: 'npx', args: ['ng', 'serve', '--port', '4301', '--host', '127.0.0.1'] });
    assert.equal(started.port, 4301);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const status = servers.status(root);
    assert.equal(status.state, 'running');
    assert.equal(status.url, 'http://localhost:4301');
    servers.stop(root);
    assert.equal(servers.status(root).state, 'stopped');
  });

  it('returns the server that is already running instead of starting a second', async () => {
    const root = angularProject();
    const r = serveRunner(['  Local:   http://localhost:4301/']);
    const servers = new DevServers({ run: r.run, findPort: async () => 4301, probe: async () => true });
    await servers.start(root);
    await servers.start(root);
    assert.equal(r.calls.length, 1);
    servers.stopAll();
  });

  it('refuses a folder with no packages installed, and a configuration it does not know', async () => {
    const root = tempDir('lp-preview-');
    copyAngularFixture(root);
    const servers = new DevServers({ run: serveRunner([]).run, findPort: async () => 4302, probe: async () => true });
    await assert.rejects(() => servers.start(root), (e: unknown) => e instanceof PreviewError && e.code === 'not-installed');
    write(root, 'node_modules/@angular/core/package.json', '{}');
    await assert.rejects(() => servers.start(root, { configuration: 'staging' }), (e: unknown) => e instanceof PreviewError && e.code === 'bad-configuration');
    await assert.rejects(() => servers.start(root, { configuration: 'uat' }), /no "uat" setup/, 'angular.json has no uat setup yet');
    await assert.rejects(() => servers.start(tempDir()), (e: unknown) => e instanceof PreviewError && e.code === 'no-project');
  });

  it('passes the configuration once wireEnvironmentBuilds has added it', async () => {
    const root = angularProject();
    wireEnvironmentBuilds(root);
    const r = serveRunner(['  Local:   http://localhost:4303/']);
    const servers = new DevServers({ run: r.run, findPort: async () => 4303, probe: async () => true });
    await servers.start(root, { configuration: 'uat' });
    assert.deepEqual(r.calls[0].args.slice(-2), ['--configuration', 'uat']);
    servers.stopAll();
  });

  it('reports a failure in plain words when the server stops before it is ready', async () => {
    const root = angularProject();
    const r = serveRunner(['✘ [ERROR] TS2304: Cannot find name foo'], { code: 1, output: 'error TS2304' });
    const servers = new DevServers({ run: r.run, findPort: async () => 4304, probe: async () => true });
    await servers.start(root);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const status = servers.status(root);
    assert.equal(status.state, 'failed');
    assert.match(status.message!, /build error/);
    assert.ok(status.log.some((l) => l.includes('TS2304')));
  });

  it('explains common causes', () => {
    assert.match(explainPreview('Error: listen EADDRINUSE: address already in use'), /port/);
    assert.match(explainPreview('something odd'), /stopped before it was ready/);
  });
});

/* ------------------------------------------------------------------------------------------ */

describe('API settings and the environment files', () => {
  const config = () => {
    const c = defaultApiConfig('demo-app');
    c.envs.development = { authUrl: 'https://auth.dev.example.com/api/v1', commandUrl: 'https://cmd.dev.example.com/api/v1/', queryUrl: 'https://qry.dev.example.com/api/v1/', aliases: [{ name: 'payments', url: 'https://payments.dev.example.com/api/v1/' }], apiKey: 'key-dev', tenantId: 'tenant-1', applicationUrl: 'http://localhost:4200', microsoftClientId: '' };
    return c;
  };

  it('accepts a good config, adds a trailing slash to addresses, and refuses a bad one', () => {
    const parsed = ApiConfigSchema.parse(config());
    assert.equal(parsed.envs.development.authUrl, 'https://auth.dev.example.com/api/v1/');
    assert.equal(parsed.envs.development.applicationUrl, 'http://localhost:4200/');
    const bad = (patch: (c: ReturnType<typeof config>) => void) => {
      const c = config();
      patch(c);
      return ApiConfigSchema.safeParse(c).success;
    };
    assert.equal(bad((c) => (c.envs.uat.queryUrl = 'ftp://x')), false, 'only http and https');
    assert.equal(bad((c) => (c.envs.uat.queryUrl = "https://x/'; alert(1)")), false, 'no quotes in an address');
    assert.equal(bad((c) => (c.apiKeyHeader = 'x api key')), false);
    assert.equal(bad((c) => c.envs.development.aliases.push({ name: 'payments', url: '' })), false, 'duplicate alias');
    assert.equal(bad((c) => c.envs.development.aliases.push({ name: 'query', url: '' })), false, 'reserved alias');
    assert.equal(bad((c) => (c.envs.development.tenantId = 'a\nb')), false, 'one line only');
    assert.equal(bad((c) => (c.loginRoute = 'login')), false);
  });

  it('writes the model, one file per environment and the JSON, in the shape ck-auth expects', () => {
    const root = tempDir('lp-env-');
    copyAngularFixture(root);
    const done = writeApiConfig(root, ApiConfigSchema.parse(config()));
    assert.deepEqual(done.files.map((f) => f.path).sort(), [
      'src/environments/environment.model.ts',
      'src/environments/environment.prod.ts',
      'src/environments/environment.ts',
      'src/environments/environment.uat.ts',
      'src/environments/launchpad-api.json',
    ]);
    const dev = fs.readFileSync(path.join(root, 'src/environments/environment.ts'), 'utf8');
    assert.match(dev, /apiAuthUrl: "https:\/\/auth\.dev\.example\.com\/api\/v1\/"/);
    assert.match(dev, /"payments": "https:\/\/payments\.dev\.example\.com\/api\/v1\/"/);
    assert.match(dev, /apiAuthentication: \{ header: "x-api-key", key: "key-dev" \}/);
    assert.match(dev, /production: false/);
    assert.match(fs.readFileSync(path.join(root, 'src/environments/environment.prod.ts'), 'utf8'), /production: true/);
    const model = fs.readFileSync(path.join(root, 'src/environments/environment.model.ts'), 'utf8');
    for (const key of ['apiAuthUrl', 'commandUrl', 'queryUrl', 'apiAuthentication', 'tenantId', 'portalTypeId', 'homeRoute', 'microsoftClientId', 'applicationUrl']) assert.ok(model.includes(`${key}:`), key);
  });

  it('plans before it writes, and a second write changes nothing', () => {
    const root = tempDir('lp-env-');
    copyAngularFixture(root);
    const cfg = ApiConfigSchema.parse(config());
    assert.ok(planApiFiles(root, cfg).every((f) => f.action === 'create'));
    writeApiConfig(root, cfg);
    assert.ok(planApiFiles(root, cfg).every((f) => f.action === 'unchanged'));
    cfg.envs.uat.tenantId = 'other';
    assert.deepEqual(planApiFiles(root, cfg).filter((f) => f.action !== 'unchanged').map((f) => f.path).sort(), ['src/environments/environment.uat.ts', 'src/environments/launchpad-api.json']);
  });

  it('puts a value with quotes or script in it safely into the file, as a string', () => {
    const root = tempDir('lp-env-');
    copyAngularFixture(root);
    const cfg = ApiConfigSchema.parse({ ...config(), projectName: 'My "app" </script>' });
    writeApiConfig(root, cfg);
    assert.match(fs.readFileSync(path.join(root, 'src/environments/environment.ts'), 'utf8'), /projectName: "My \\"app\\" <\/script>"/);
  });

  it('adds the uat and production swaps and the serve setups to angular.json, without removing anything', () => {
    const root = tempDir('lp-env-');
    copyAngularFixture(root);
    const before = JSON.parse(fs.readFileSync(path.join(root, 'angular.json'), 'utf8'));
    const first = wireEnvironmentBuilds(root);
    assert.equal(first.changed, true);
    const json = JSON.parse(fs.readFileSync(path.join(root, 'angular.json'), 'utf8'));
    const build = json.projects['demo-app'].architect.build.configurations;
    assert.deepEqual(build.uat.fileReplacements, [{ replace: 'src/environments/environment.ts', with: 'src/environments/environment.uat.ts' }]);
    assert.deepEqual(build.production.fileReplacements, [{ replace: 'src/environments/environment.ts', with: 'src/environments/environment.prod.ts' }]);
    assert.deepEqual(build.production.budgets, before.projects['demo-app'].architect.build.configurations.production.budgets, 'the budgets stay');
    assert.deepEqual(json.projects['demo-app'].architect.serve.configurations.uat, { buildTarget: 'demo-app:build:uat' });
    assert.equal(wireEnvironmentBuilds(root).changed, false, 'idempotent');
  });

  it('checks an address from this computer, counts any answer as reachable, and refuses odd addresses', async () => {
    const seen: Record<string, string>[] = [];
    const fake = (async (_u: unknown, init?: RequestInit) => {
      seen.push(init?.headers as Record<string, string>);
      return new Response('', { status: 401 });
    }) as typeof fetch;
    const r = await testEndpoint('https://api.example.com/v1/', { 'x-api-key': 'k', 'x-tenant-id': 't' }, fake);
    assert.equal(r.ok, true);
    assert.equal(r.status, 401);
    assert.match(r.message, /refused/);
    assert.deepEqual(seen[0], { 'x-api-key': 'k', 'x-tenant-id': 't' });
    assert.equal((await testEndpoint('file:///etc/passwd', {}, fake)).ok, false);
    assert.equal((await testEndpoint('http://169.254.169.254/latest', {}, fake)).ok, false);
    const down = (async () => {
      throw new Error('ECONNREFUSED');
    }) as typeof fetch;
    assert.match((await testEndpoint('https://nope.example.com', {}, down)).message, /Could not connect/);
    const serverError = (async () => new Response('', { status: 500 })) as typeof fetch;
    assert.equal((await testEndpoint('https://x.example.com', {}, serverError)).ok, false);
  });
});

/* ------------------------------------------------------------------------------------------ */

describe('accessibility checks', () => {
  const rules = (html: string) => checkTemplateAccessibility(html).map((f) => f.rule);

  it('finds the mistakes that can be seen in a template', () => {
    assert.deepEqual(rules('<img src="a.png">'), ['img-alt']);
    assert.deepEqual(rules('<img src="a.png" alt="">'), []);
    assert.deepEqual(rules('<button (click)="go()"><i class="bi bi-x"></i></button>'), ['button-name']);
    assert.deepEqual(rules('<button (click)="go()">Save</button>'), []);
    assert.deepEqual(rules('<button aria-label="Close"><i></i></button>'), []);
    assert.deepEqual(rules('<a>Home</a>'), ['link-target']);
    assert.deepEqual(rules('<a routerLink="/x">Home</a>'), []);
    assert.deepEqual(rules('<div (click)="open()">Open</div>'), ['click-keyboard']);
    assert.deepEqual(rules('<div (click)="open()" role="button" tabindex="0">Open</div>'), []);
    assert.deepEqual(rules('<div tabindex="3"></div>'), ['tabindex']);
    assert.deepEqual(rules('<input type="text" placeholder="Name">'), ['field-label']);
    assert.deepEqual(rules('<label for="n">Name</label><input id="n" type="text">'), []);
    assert.deepEqual(rules('<input type="hidden" name="x">'), []);
    assert.deepEqual(rules('<ck-input formControlName="a"></ck-input>'), ['field-label']);
    assert.deepEqual(rules('<ck-input label="Name" formControlName="a"></ck-input>'), []);
    assert.deepEqual(rules('<ck-button><i></i></ck-button>'), ['button-name']);
    assert.deepEqual(rules('<ck-button text="Save"></ck-button>'), []);
    assert.deepEqual(rules('<table><tr><td>1</td></tr></table>'), ['table-headers']);
    assert.deepEqual(rules('<table><tr><th>A</th></tr></table>'), []);
    assert.deepEqual(rules('<iframe src="x"></iframe>'), ['iframe-title']);
  });

  it('checks heading order and the number of h1s, and counts a binding as text', () => {
    assert.deepEqual(rules('<h1>A</h1><h3>B</h3>'), ['heading-order']);
    assert.deepEqual(rules('<h1>A</h1><h2>B</h2><h3>C</h3>'), []);
    assert.deepEqual(rules('<h1>A</h1><h1>B</h1>'), ['h1-count']);
    assert.deepEqual(rules('<h2>{{ title }}</h2>'), []);
    assert.deepEqual(rules('<button>{{ label }}</button>'), []);
  });

  it('reports the line, and ignores commented-out markup', () => {
    const found = checkTemplateAccessibility('<p>ok</p>\n<!-- <img src="x"> -->\n<img src="y">');
    assert.deepEqual(found.map((f) => f.line), [3]);
  });

  it('flags a removed focus outline in styles, and a missing page language in index.html', () => {
    assert.deepEqual(checkFileAccessibility('a.scss', 'a:focus {\n  outline: none;\n}').map((f) => f.rule), ['focus-outline']);
    assert.deepEqual(checkFileAccessibility('a.scss', '// outline: none\n.x { color: red }'), []);
    assert.deepEqual(checkFileAccessibility('src/index.html', '<html><body></body></html>').map((f) => f.rule), ['html-lang']);
    assert.deepEqual(checkFileAccessibility('src/index.html', '<html lang="en-AU"><body></body></html>'), []);
  });

  it('checks the template inside a component, and shows up as warnings (never errors) in the proposal checks', () => {
    const ts = "@Component({ selector: 'a', template: `<img src=\"x\">` }) class A {}";
    assert.deepEqual(checkFileAccessibility('a.component.ts', ts).map((f) => f.rule), ['img-alt']);
    const guard = new Guard(new Knowledge(SKILL_DIR));
    const findings = guard.check([{ path: 'src/app/a/a.component.html', content: '<img src="x">' }]);
    const a11y = findings.filter((f) => /^Accessibility, line 1/.test(f.message));
    assert.equal(a11y.length, 1);
    assert.equal(a11y[0].level, 'warn');
  });

  it('scans a project: counts findings by rule and file, and skips node_modules and tests', () => {
    const root = makeProject({
      'src/app/a/a.component.html': '<img src="1"><img src="2">',
      'src/app/b/b.component.html': '<h1>ok</h1>',
      'src/app/a/a.component.spec.ts': "template: `<img src=\"x\">`",
      'node_modules/lib/x.html': '<img src="x">',
    });
    const report = scanProjectAccessibility(root);
    assert.equal(report.total, 2);
    assert.deepEqual(report.byRule, { 'img-alt': 2 });
    assert.deepEqual(report.files.map((f) => f.file), ['src/app/a/a.component.html']);
    assert.ok(report.scanned >= 2);
  });
});

/* ------------------------------------------------------------------------------------------ */

describe('finding a project\'s pages', () => {
  const component = (cls: string, selector: string, extra = '') => `import { Component } from '@angular/core';\n@Component({ selector: '${selector}', standalone: true, templateUrl: './x.html', styleUrl: './x.scss' ${extra} })\nexport class ${cls} {}\n`;

  it('lists routed pages first, with their address and files, and the other components after', () => {
    const root = makeProject({
      'src/app/app.routes.ts': `export const routes = [\n { path: 'customers', loadComponent: () => import('./customers/customer-list.component').then((m) => m.CustomerListComponent) },\n { path: 'login', component: LoginPage },\n { path: '**', redirectTo: 'login' },\n];`,
      'src/app/customers/customer-list.component.ts': component('CustomerListComponent', 'app-customer-list'),
      'src/app/customers/x.html': '<table><tr><th>Name</th></tr></table>',
      'src/app/customers/x.scss': '',
      'src/app/auth/login.ts': component('LoginPage', 'app-login'),
      'src/app/shared/badge.component.ts': component('BadgeComponent', 'app-badge'),
      'src/app/app.ts': component('App', 'app-root'),
    });
    const pages = scanPages(root);
    assert.deepEqual(pages.map((p) => [p.className, p.route]), [
      ['CustomerListComponent', '/customers'],
      ['LoginPage', '/login'],
      ['BadgeComponent', null],
    ]);
    assert.equal(pages[0].name, 'Customer list');
    assert.equal(pages[0].hasTable, true);
    assert.ok(pages[0].files.includes('src/app/customers/x.html'));
  });

  it('reads routes in the usual shapes and makes names readable', () => {
    assert.deepEqual(routesOf("{ path: 'a', component: AComponent }, { path: 'b/:id', loadComponent: () => import('./b').then(m => m.BPage) }"), [
      { path: 'a', className: 'AComponent' },
      { path: 'b/:id', className: 'BPage' },
    ]);
    assert.equal(humanise('CustomerListComponent'), 'Customer list');
    assert.equal(humanise('StaffApiPage'), 'Staff API');
  });

  it('returns nothing for a project without src/app', () => {
    assert.deepEqual(scanPages(tempDir()), []);
  });
});

/* ------------------------------------------------------------------------------------------ */

describe('checking whether a skill is out of step with the project', () => {
  it('compares versions by major, minor and patch', () => {
    assert.ok(compareVersions('22.3.3', '22.3.2') > 0);
    assert.ok(compareVersions('22.10.0', '22.9.9') > 0);
    assert.equal(compareVersions('22.3.3-beta.1', '22.3.3'), 0);
    assert.ok(compareVersions('19.0.12', '22.0.1') < 0);
  });

  const project = (version: string | null) => {
    const root = tempDir('lp-upd-');
    if (version) write(root, 'node_modules/@ck-core/ck-controls/package.json', JSON.stringify({ name: '@ck-core/ck-controls', version }));
    return root;
  };
  const skills = new SkillStore({ bundledDirs: [SKILL_DIR, AUTH_SKILL_DIR], userDir: tempDir('lp-skills-') });
  const ck = () => [skills.get('corekit')!];

  it('says what is installed and flags a project that is newer than the skill', async () => {
    assert.equal(installedVersion(project('22.4.0'), '@ck-core/ck-controls'), '22.4.0');
    const [u] = await checkSkillUpdates(project('22.4.0'), ck(), { online: false });
    assert.equal(u.status, 'project-newer');
    assert.equal(u.action, 'update-launchpad', 'the built-in skill cannot be re-learned');
    assert.match(u.message, /22\.4\.0/);
  });

  it('is current when the versions match, and not-installed when the package is missing', async () => {
    const known = skills.get('corekit')!.manifest.library!.version!;
    assert.equal((await checkSkillUpdates(project(known), ck(), { online: false }))[0].status, 'current');
    assert.equal((await checkSkillUpdates(project(null), ck(), { online: false }))[0].status, 'not-installed');
  });

  it('asks the registry only when asked to, and reports a newer release', async () => {
    const known = skills.get('corekit')!.manifest.library!.version!;
    const root = project(known);
    let asked = 0;
    const run: Runner = async () => {
      asked++;
      return { code: 0, output: '99.0.0\n' };
    };
    assert.equal((await checkSkillUpdates(root, ck(), { online: false, run }))[0].latestVersion, null);
    assert.equal(asked, 0);
    const [u] = await checkSkillUpdates(root, ck(), { online: true, run });
    assert.equal(u.status, 'update-available');
    assert.equal(u.latestVersion, '99.0.0');
    assert.equal(u.action, 'upgrade-package');
    // an unreachable registry is not an error
    const broken: Runner = async () => ({ code: 1, output: 'E401' });
    assert.equal((await checkSkillUpdates(project(known), ck(), { online: true, run: broken }))[0].status, 'current');
  });
});

/* ------------------------------------------------------------------------------------------ */

describe('the built-in ck-auth skill', () => {
  const store = new SkillStore({ bundledDirs: [SKILL_DIR, AUTH_SKILL_DIR], userDir: tempDir('lp-skills-') });
  const knowledge = new Knowledge(SKILL_DIR);
  const guard = new Guard(knowledge);

  it('is built in, is found by its package, and knows the login pieces', () => {
    const auth = store.get('ck-auth')!;
    assert.equal(auth.manifest.bundled, true);
    assert.deepEqual(auth.manifest.detect, ['@ck-core/ck-auth']);
    const selectors = auth.catalogue().map((e) => e.selector);
    for (const s of ['ck-login', 'ck-forgot-password-request', 'ck-forgot-password-verify', 'ck-forgot-password-reset', 'ck-account-verify', 'ck-otp-verify']) assert.ok(selectors.includes(s), s);
    assert.deepEqual(store.detectNames().includes('@ck-core/ck-auth'), true);
    assert.throws(() => store.remove('ck-auth'), /built-in/);
  });

  it('adds its guide to the assistant\'s instructions next to CoreKit, and serves its pages', () => {
    const ck = store.get('corekit')!;
    const auth = store.get('ck-auth')!;
    const prompt = knowledge.systemPrompt([ck, auth]);
    assert.match(prompt, /# LIBRARY SKILL: CoreKit auth \(ck-auth\)/);
    assert.match(prompt, /built into Launchpad/);
    assert.ok(!prompt.includes('does not use CoreKit'));
    assert.match(prompt, /always use `@ck-core\/ck-auth`/, 'the login playbook says to use it by default');
    const page = knowledge.getLibraryDocs('provide-ck-auth', [ck, auth]);
    assert.ok(page.ok);
    assert.match((page as { text: string }).text, /CK_AUTH_CONFIG/);
    assert.match((knowledge.getLibraryDocs('ck-login', [ck, auth]) as { text: string }).text, /showForgot/);
  });

  it('lets the checks accept ck-login with its real inputs, and warns about one it does not have', () => {
    const ck = store.get('corekit')!;
    const auth = store.get('ck-auth')!;
    const ok = guard.check([{ path: 'src/app/login/login.html', content: '<ck-login heading="Sign in" [showForgot]="true" (forgotPassword)="go()"></ck-login>' }], () => null, [ck, auth]);
    assert.deepEqual(ok.filter((f) => f.level === 'error'), []);
    const bad = guard.check([{ path: 'src/app/login/login.html', content: '<ck-login colour="red"></ck-login>' }], () => null, [ck, auth]);
    assert.ok(bad.some((f) => /input "colour"/.test(f.message)));
    // without the skill the same tag is an unknown CK selector
    assert.ok(guard.check([{ path: 'src/app/login/login.html', content: '<ck-login></ck-login>' }], () => null, [ck]).some((f) => f.level === 'error' && /Unknown CK selector <ck-login>/.test(f.message)));
  });
});

/* ------------------------------------------------------------------------------------------ */

describe('learning from a developer\'s own project', () => {
  const house = () =>
    makeProject({
      'src/app/app.routes.ts': "export const routes = [{ path: 'customers', loadComponent: () => import('./pages/customers/customers').then((m) => m.CustomersPage) }, { path: 'new', loadComponent: () => import('./pages/new/new').then((m) => m.NewPage) }];",
      'src/app/pages/customers/customers.ts':
        "@Component({ selector: 'app-customers', imports: [], templateUrl: './customers.html', changeDetection: ChangeDetectionStrategy.OnPush })\nexport class CustomersPage { private api = inject(Api); rows = signal([]); }",
      'src/app/pages/customers/customers.html': '<ck-grid></ck-grid>\n<ck-button text="Add"></ck-button>',
      'src/app/pages/new/new.ts':
        "@Component({ selector: 'app-new', templateUrl: './new.html', changeDetection: ChangeDetectionStrategy.OnPush })\nexport class NewPage { private fb = inject(FormBuilder); }",
      'src/app/pages/new/new.html': '<form [formGroup]="f"><ck-input label="Name" formControlName="n"></ck-input><ck-input label="Email" formControlName="e"></ck-input></form>',
      'src/app/core/api.service.ts': '@Injectable({ providedIn: "root" })\nexport class Api { http = inject(HttpClient); }',
    });

  it('measures folders, the elements used most and the habits, and picks sample pages', () => {
    const s = summariseSource({ type: 'project', path: house() });
    assert.equal(s.kind, 'project');
    assert.ok(s.sample.some((x) => x.startsWith('ck-input (2)')), s.sample.join());
    assert.ok(s.notes.some((n) => /OnPush/.test(n)));
    assert.equal(s.docs >= 2, true);
  });

  it('makes a house-style skill without AI: no library, flexible, with the sample pages as reference', async () => {
    const draft = await buildDraft({ type: 'project', path: house() }, { useAi: false }, { caller: null as never, hasKey: false }, () => undefined);
    assert.match(draft.manifest.id, /^house-/);
    assert.equal(draft.manifest.library, null);
    assert.equal(draft.manifest.strict, false);
    assert.deepEqual(draft.manifest.detect, []);
    assert.ok(Object.keys(draft.reference).some((k) => /customers/.test(k)));
    assert.match(draft.guide, /How this project is written/);
    assert.match(draft.guide, /inject\(\)/);
    // it can be saved like any taught skill
    const store = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });
    const saved = store.saveLearned({ manifest: draft.manifest, guide: draft.guide, inventory: draft.inventory, reference: draft.reference });
    assert.ok(saved.docNames().length >= 2);
  });

  it('does not send a file that can hold secrets, and masks values that look like keys', async () => {
    const root = house();
    write(root, 'src/app/pages/customers/customers.html', '<ck-grid></ck-grid>\n<!-- apiKey = "sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUV" -->');
    const draft = await buildDraft({ type: 'project', path: root }, { useAi: false }, { caller: null as never, hasKey: false }, () => undefined);
    assert.ok(!JSON.stringify(draft.reference).includes('ABCDEFGHIJKLMNOPQRSTUV'));
  });

  it('refuses a folder with no pages', () => {
    assert.throws(() => summariseSource({ type: 'project', path: tempDir() }), /no src\/app/);
  });
});
