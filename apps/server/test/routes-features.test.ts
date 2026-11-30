import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Agent } from '../src/agent.ts';
import { createApp } from '../src/app.ts';
import { AUTH_SKILL_DIR, SKILL_DIR } from '../src/config.ts';
import { DevServers } from '../src/devserver.ts';
import { Guard } from '../src/guard.ts';
import { Knowledge } from '../src/knowledge.ts';
import { ModelCaller } from '../src/modelcall.ts';
import { Planner } from '../src/planner.ts';
import { SettingsStore } from '../src/secrets.ts';
import { SkillStore } from '../src/skills.ts';
import { fakeClient, fakeRunner, makeProject, tempDir } from './helpers.ts';

const TOKEN = 'features-token';
let base = '';
let close: () => void;
let preview: DevServers;
const served: string[][] = [];

const call = (url: string, init: RequestInit = {}) => fetch(base + url, { ...init, headers: { 'content-type': 'application/json', 'x-launchpad-token': TOKEN } , ...init });
const get = (url: string) => call(url);
const post = (url: string, body: unknown = {}) => call(url, { method: 'POST', body: JSON.stringify(body) });
const put = (url: string, body: unknown = {}) => call(url, { method: 'PUT', body: JSON.stringify(body) });
const events = async (res: Response) =>
  (await res.text())
    .split('\n\n')
    .filter((c) => c.startsWith('data: '))
    .map((c) => JSON.parse(c.slice(6)));

before(async () => {
  const knowledge = new Knowledge(SKILL_DIR);
  const guard = new Guard(knowledge);
  const settings = new SettingsStore(tempDir(), { ANTHROPIC_API_KEY: 'sk-test' });
  const skills = new SkillStore({ bundledDirs: [SKILL_DIR, AUTH_SKILL_DIR], userDir: tempDir('lp-skills-') });
  const createClient = () => fakeClient([]).client;
  const caller = new ModelCaller(createClient, settings);
  const agent = new Agent({ knowledge, guard, settings, createClient });
  const planner = new Planner({ caller, skills });
  const uiDist = tempDir('lp-ui-');
  fs.writeFileSync(path.join(uiDist, 'index.html'), '<html></html>');
  // A dev server stand-in: it says it is ready, then waits until it is stopped.
  preview = new DevServers({
    findPort: async () => 4399,
    probe: async () => true,
    run: (_command, args, o) =>
      new Promise((resolve) => {
        served.push(args);
        o.onLog('  Local:   http://localhost:4399/');
        o.signal?.addEventListener('abort', () => resolve({ code: 1, output: '' }));
      }),
  });
  const runner = fakeRunner();
  const { app } = createApp({ settings, knowledge, guard, agent, skills, planner, caller, uiDist, token: TOKEN, runner: (...a) => runner.run(...a), preview });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => {
  preview.stopAll();
  close();
});

const angularProject = () => {
  const root = makeProject();
  fs.copyFileSync(path.join(import.meta.dirname, 'fixtures', 'ng22', 'angular.json'), path.join(root, 'angular.json'));
  return root;
};
const projectWithPackages = () => {
  const root = angularProject();
  fs.mkdirSync(path.join(root, 'node_modules', '@angular', 'core'), { recursive: true });
  fs.writeFileSync(path.join(root, 'node_modules', '@angular', 'core', 'package.json'), '{}');
  return root;
};

describe('the preview over HTTP', () => {
  it('starts, reports and stops a preview', async () => {
    const root = projectWithPackages();
    assert.equal((await (await get(`/api/preview?path=${encodeURIComponent(root)}`)).json()).state, 'stopped');
    assert.equal((await post('/api/preview/start', { path: root })).status, 200);
    await new Promise((r) => setTimeout(r, 20));
    const status = await (await get(`/api/preview?path=${encodeURIComponent(root)}`)).json();
    assert.equal(status.state, 'running');
    assert.equal(status.url, 'http://localhost:4399');
    assert.deepEqual(served.at(-1)!.slice(0, 2), ['ng', 'serve']);
    assert.equal((await (await post('/api/preview/stop', { path: root })).json()).state, 'stopped');
  });

  it('explains why a preview cannot start, and refuses a configuration it does not know', async () => {
    const empty = angularProject(); // no node_modules
    const refused = await post('/api/preview/start', { path: empty });
    assert.equal(refused.status, 409);
    assert.equal((await refused.json()).code, 'not-installed');
    assert.equal((await post('/api/preview/start', { path: empty, configuration: 'staging; rm -rf /' })).status, 400);
    assert.equal((await post('/api/preview/start', { path: path.join(empty, 'missing') })).status, 400);
  });
});

describe('API settings over HTTP', () => {
  it('reads, plans, writes and reads back the settings', async () => {
    const root = makeProject();
    const q = encodeURIComponent(root);
    const first = await (await get(`/api/projects/api-config?path=${q}`)).json();
    assert.equal(first.saved, false);
    assert.equal(first.config.authMethod, 'ck-auth');
    const dev = { ...first.config.envs.development, queryUrl: 'https://q.example.com/v1', commandUrl: 'https://c.example.com/v1', authUrl: 'https://a.example.com/v1', apiKey: 'k1', tenantId: 't1' };
    const config = { ...first.config, envs: { ...first.config.envs, development: dev } };

    const plan = await (await post('/api/projects/api-config/plan', { path: root, config })).json();
    assert.ok(plan.files.every((f: { action: string }) => f.action === 'create'));
    assert.ok(!fs.existsSync(path.join(root, 'src/environments/environment.ts')), 'planning writes nothing');

    assert.equal((await put('/api/projects/api-config', { path: root, config })).status, 200);
    assert.match(fs.readFileSync(path.join(root, 'src/environments/environment.ts'), 'utf8'), /queryUrl: "https:\/\/q\.example\.com\/v1\/"/);
    const again = await (await get(`/api/projects/api-config?path=${q}`)).json();
    assert.equal(again.saved, true);
    assert.equal(again.config.envs.development.tenantId, 't1');
  });

  it('refuses a bad address with a clear error, and writes nothing', async () => {
    const root = makeProject();
    const first = await (await get(`/api/projects/api-config?path=${encodeURIComponent(root)}`)).json();
    const bad = { ...first.config, envs: { ...first.config.envs, uat: { ...first.config.envs.uat, queryUrl: 'javascript:alert(1)' } } };
    const res = await put('/api/projects/api-config', { path: root, config: bad });
    assert.equal(res.status, 400);
    assert.ok(!fs.existsSync(path.join(root, 'src/environments/environment.ts')));
  });

  it('tests an address, and refuses one that is not http or https', async () => {
    const refused = await (await post('/api/projects/api-config/test', { url: 'file:///etc/passwd', apiKeyHeader: 'x-api-key', tenantHeader: 'x-tenant-id' })).json();
    assert.equal(refused.ok, false);
    assert.match(refused.message, /Only http and https/);
    assert.equal((await post('/api/projects/api-config/test', { url: 'https://x.example.com', apiKeyHeader: 'bad header', tenantHeader: 'x-tenant-id' })).status, 400);
  });
});

describe('pages, accessibility, skill updates and learning from the project over HTTP', () => {
  const sample = () =>
    makeProject({
      'src/app/app.routes.ts': "export const routes = [{ path: 'home', component: HomePage }];",
      'src/app/home/home.ts': "@Component({ selector: 'app-home', templateUrl: './home.html', changeDetection: ChangeDetectionStrategy.OnPush })\nexport class HomePage { x = inject(Y); }",
      'src/app/home/home.html': '<img src="x"><ck-input label="Name"></ck-input>',
    });

  it('lists pages, scans accessibility and checks skill updates', async () => {
    const root = sample();
    const q = encodeURIComponent(root);
    const pages = await (await get(`/api/projects/pages?path=${q}`)).json();
    assert.deepEqual(pages.pages.map((p: { className: string; route: string }) => [p.className, p.route]), [['HomePage', '/home']]);
    const report = await (await post('/api/projects/accessibility', { path: root })).json();
    assert.equal(report.total, 1);
    assert.equal(report.files[0].findings[0].rule, 'img-alt');
    const updates = await (await get(`/api/skills/updates?path=${q}`)).json();
    assert.equal(updates.online, false);
    assert.equal(updates.updates[0].id, 'corekit');
    assert.equal((await get('/api/skills/updates?path=nope')).status, 400);
    assert.equal((await post('/api/projects/accessibility', { path: 'nope' })).status, 400);
  });

  it('learns from the project itself, and the draft can be saved', async () => {
    const root = sample();
    const scan = await (await post('/api/skills/scan', { source: { type: 'project', path: root } })).json();
    assert.equal(scan.kind, 'project');
    const reply = await events(await post('/api/skills/draft', { source: { type: 'project', path: root }, useAi: false }));
    const draft = reply.find((e) => e.type === 'draft').draft;
    assert.match(draft.manifest.id, /^house-/);
    const saved = await (await post('/api/skills/save', { draftId: draft.draftId })).json();
    assert.equal(saved.library, null);
  });

  it('shows ck-auth as a built-in skill, in use when the project has the package', async () => {
    const root = makeProject();
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    pkg.dependencies = { ...pkg.dependencies, '@ck-core/ck-auth': '^22.0.1' };
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg));
    const { skills } = await (await post('/api/sessions', { path: root })).json();
    assert.deepEqual(skills.filter((s: { house?: boolean }) => !s.house).map((s: { id: string }) => s.id).sort(), ['ck-auth', 'corekit']);
  });
});
