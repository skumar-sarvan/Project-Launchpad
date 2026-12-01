import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Agent } from '../src/agent.ts';
import { ModelCaller } from '../src/modelcall.ts';
import { Planner } from '../src/planner.ts';
import { SkillStore } from '../src/skills.ts';
import { createApp } from '../src/app.ts';
import { API_LEVEL, SKILL_DIR } from '../src/config.ts';
import { Guard } from '../src/guard.ts';
import { Knowledge } from '../src/knowledge.ts';
import { SettingsStore } from '../src/secrets.ts';
import { PickerBusy, PickerUnavailable } from '../src/pick.ts';
import { copyAngularFixture, fakeClient, fakeRunner, makeProject, message, tempDir, toolUse } from './helpers.ts';

const TOKEN = 'test-token';
let base = '';
let close: () => void;
let settings: SettingsStore;
let script: Parameters<typeof fakeClient>[0];
let pickBehaviour: () => Promise<string | null> = async () => null;
let runner = fakeRunner();
let skills: SkillStore;
let planner: Planner;
let caller: ModelCaller;

const call = (url: string, init: RequestInit = {}, token: string | null = TOKEN) =>
  fetch(base + url, {
    ...init,
    headers: { 'content-type': 'application/json', ...(token ? { 'x-launchpad-token': token } : {}), ...(init.headers ?? {}) },
  });
const post = (url: string, body: unknown, token: string | null = TOKEN) => call(url, { method: 'POST', body: JSON.stringify(body) }, token);

before(async () => {
  const knowledge = new Knowledge(SKILL_DIR);
  const guard = new Guard(knowledge);
  settings = new SettingsStore(tempDir(), {});
  script = [];
  const createClient = () => fakeClient(script).client;
  const agent = new Agent({ knowledge, guard, settings, createClient });
  skills = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });
  caller = new ModelCaller(createClient, settings);
  planner = new Planner({ caller, skills });
  const uiDist = tempDir('lp-ui-');
  fs.writeFileSync(path.join(uiDist, 'index.html'), '<meta name="launchpad-token" content="__LAUNCHPAD_TOKEN__">');
  const { app } = createApp({ settings, knowledge, guard, agent, skills, planner, caller, uiDist, token: TOKEN, runner: (...a) => runner.run(...a), pick: () => pickBehaviour() });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

/** Reads a Server-Sent Events reply into a list of events. */
async function events(res: Response) {
  const body = await res.text();
  return body
    .split('\n\n')
    .filter((c) => c.startsWith('data: '))
    .map((c) => JSON.parse(c.slice(6)));
}

describe('security', () => {
  it('puts the token into the page, and the API refuses calls without it', async () => {
    const page = await (await fetch(base + '/')).text();
    assert.ok(page.includes(`content="${TOKEN}"`));
    assert.equal((await call('/api/health', {}, null)).status, 401);
    assert.equal((await call('/api/health', {}, 'wrong')).status, 401);
    assert.equal((await call('/api/health')).status, 200);
  });

  it('refuses requests that name another host', async () => {
    // fetch() will not let a script change the Host header, so use a raw request, as another website's DNS trick would.
    const status = await new Promise<number>((resolve, reject) => {
      const url = new URL(base);
      const req = http.request(
        { host: '127.0.0.1', port: url.port, path: '/api/health', headers: { host: 'evil.example.com', 'x-launchpad-token': TOKEN } },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.end();
    });
    assert.equal(status, 403);
  });
});

describe('settings', () => {
  it('stores the key without ever sending it back', async () => {
    assert.equal((await (await call('/api/settings')).json()).hasKey, false);
    const saved = await (await call('/api/settings', { method: 'PUT', body: JSON.stringify({ apiKey: 'sk-ant-secret-key-1234', model: 'claude-sonnet-5-5' }) })).json();
    assert.equal(saved.hasKey, true);
    assert.equal(saved.keyHint, '1234');
    assert.equal(saved.model, 'claude-sonnet-5-5');
    assert.ok(!JSON.stringify(saved).includes('sk-ant-secret'));
    const again = await (await call('/api/settings')).text();
    assert.ok(!again.includes('sk-ant-secret'));
  });
});

describe('Launchpad knows itself', () => {
  it('reports its key, model, and what it knows about the CK controls', async () => {
    const health = await (await call('/api/health')).json();
    assert.equal(typeof health.hasKey, 'boolean');
    assert.equal(health.ckVersion, '22.3.4');
    assert.ok(health.controlPages >= 41);
    assert.deepEqual(health.skillMissing, []);
    assert.equal(health.recommendedAngular, '22.3');
    assert.equal(health.apiLevel, API_LEVEL, 'the page uses this to notice a server that needs a restart');
  });
});

describe('the computer\'s folder window', () => {
  it('needs the token, and returns the folder that was chosen', async () => {
    pickBehaviour = async () => 'D:\\Projects\\Client.Web';
    assert.equal((await post('/api/fs/pick', {}, null)).status, 401);
    assert.deepEqual(await (await post('/api/fs/pick', {})).json(), { path: 'D:\\Projects\\Client.Web' });
  });

  it('returns nothing when the developer cancels', async () => {
    pickBehaviour = async () => null;
    assert.deepEqual(await (await post('/api/fs/pick', {})).json(), { path: null });
  });

  it('explains a computer that cannot show the window, and a window already open', async () => {
    pickBehaviour = async () => {
      throw new PickerUnavailable('Paste the folder path instead.');
    };
    const none = await post('/api/fs/pick', {});
    assert.equal(none.status, 501);
    assert.match((await none.json()).error, /Paste the folder path/);
    pickBehaviour = async () => {
      throw new PickerBusy('A folder window is already open.');
    };
    assert.equal((await post('/api/fs/pick', {})).status, 409);
  });
});

describe('creating a project from the wizard', () => {
  it('streams the progress of creating a project in an empty folder', async () => {
    runner = fakeRunner();
    const root = tempDir('lp-new-');
    const reply = await events(await post('/api/projects/create', { path: root, name: 'client-web', angularVersion: '22.3', subfolder: false }));
    const stepStates = reply.filter((e) => e.type === 'step').map((e) => `${e.id}:${e.state}`);
    assert.deepEqual(stepStates.filter((s) => s.endsWith(':done')), ['access:done', 'create:done', 'install:done', 'wire:done', 'verify:done']);
    assert.equal(reply.at(-1).type, 'done');
    assert.equal(reply.at(-1).root, fs.realpathSync(root) === root ? root : root);
    const inspected = await (await post('/api/projects/inspect', { path: root })).json();
    assert.equal(inspected.kind, 'ready');
  });

  it('explains a login problem and then finishes the job when asked again', async () => {
    let blocked = true;
    runner = fakeRunner((c) => (blocked && c.args.includes('@ck-core/ck-controls@~22.3.0') ? { code: 1, output: 'npm error code E401' } : null));
    const root = tempDir('lp-new-');
    const first = await events(await post('/api/projects/create', { path: root, name: 'client-web', angularVersion: '22.3', subfolder: false }));
    assert.equal(first.at(-1).type, 'failed');
    assert.equal(first.at(-1).canRetry, true);
    assert.equal((await (await post('/api/projects/inspect', { path: root })).json()).kind, 'needs-library');

    blocked = false; // the developer signed in to the feed
    const second = await events(await post('/api/projects/setup-ck', { path: root }));
    assert.equal(second.at(-1).type, 'done');
    assert.equal((await (await post('/api/projects/inspect', { path: root })).json()).kind, 'ready');
  });

  it('signs in to CoreKit from the wizard, then the job can be run again', async () => {
    runner = fakeRunner((c) => (c.command === 'npm' && c.args.join(' ') === 'view @ck-core/ck-controls version' ? { code: 0, output: '22.3.3' } : null));
    const root = tempDir('lp-login-');
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'x', dependencies: { '@angular/core': '^22.3.0' } }));
    const reply = await events(await post('/api/projects/ck-login', { path: root }));
    assert.deepEqual(reply.filter((e) => e.type === 'step' && e.state === 'done').map((e) => e.id), ['login', 'check']);
    assert.equal(reply.at(-1).type, 'done');
    assert.equal((await post('/api/projects/ck-login', { path: root }, null)).status, 401);
    assert.equal((await post('/api/projects/ck-login', { path: path.join(root, 'missing') })).status, 400);
  });

  it('fixes a project whose first build stopped on the size limit', async () => {
    runner = fakeRunner();
    const root = tempDir('lp-fix-');
    copyAngularFixture(root);
    const before = JSON.parse(fs.readFileSync(path.join(root, 'angular.json'), 'utf8')).projects['demo-app'].architect.build.configurations.production.budgets;
    assert.equal(before.find((b: any) => b.type === 'initial').maximumError, '1MB');

    const reply = await events(await post('/api/projects/repair', { path: root }));
    assert.equal(reply.at(-1).type, 'done');
    assert.match(reply.at(-1).notes.join(' '), /size limits/);
    const after = JSON.parse(fs.readFileSync(path.join(root, 'angular.json'), 'utf8')).projects['demo-app'].architect.build.configurations.production.budgets;
    assert.equal(after.find((b: any) => b.type === 'initial').maximumError, '4MB');
    assert.equal((await post('/api/projects/repair', { path: root }, null)).status, 401);
    assert.equal((await post('/api/projects/repair', { path: path.join(root, 'missing') })).status, 400);
  });

  it('refuses a bad request before running anything', async () => {
    runner = fakeRunner();
    const bad = await post('/api/projects/create', { path: tempDir(), name: '', angularVersion: '22.3', subfolder: false });
    assert.equal(bad.status, 400);
    assert.equal((await post('/api/projects/create', { path: tempDir(), name: 'a', angularVersion: '22.3', subfolder: false }, null)).status, 401);
    assert.equal(runner.calls.length, 0);
  });
});

describe('projects and the build conversation', () => {
  it('inspects a project and explains a bad folder', async () => {
    const root = makeProject();
    const ok = await (await post('/api/projects/inspect', { path: root })).json();
    assert.equal(ok.isAngular, true);
    const bad = await post('/api/projects/inspect', { path: path.join(root, 'missing') });
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /does not exist/);
  });

  it('runs a conversation, applies approved files and undoes them', async () => {
    const root = makeProject();
    const files = toolUse('propose_files', {
      summary: 'Home page',
      files: [
        { path: 'src/app/h/h.component.ts', content: '@Component({ imports: [CkControlsModule] }) export class H {}' },
        { path: 'src/app/h/h.component.html', content: '<ck-button text="Go"></ck-button>' },
      ],
    });
    script.push(message([files]));

    const { sessionId } = await (await post('/api/sessions', { path: root })).json();
    const reply = await events(await post(`/api/sessions/${sessionId}/messages`, { text: 'Build a home page' }));
    const proposal = reply.find((e) => e.type === 'proposal');
    assert.ok(proposal);
    assert.equal(reply.at(-1).waiting, true);

    // Apply only one file. The content comes from the server, not the browser.
    const applied = await (await post(`/api/sessions/${sessionId}/apply`, { toolUseId: proposal.toolUseId, paths: ['src/app/h/h.component.ts'] })).json();
    assert.deepEqual(applied.written, ['src/app/h/h.component.ts']);
    assert.ok(fs.existsSync(path.join(root, 'src/app/h/h.component.ts')));
    assert.ok(!fs.existsSync(path.join(root, 'src/app/h/h.component.html')));

    const history = await (await call(`/api/projects/history?path=${encodeURIComponent(root)}`)).json();
    assert.equal(history.history.length, 1);

    const undone = await (await post('/api/projects/undo', { path: root })).json();
    assert.deepEqual(undone.deleted, ['src/app/h/h.component.ts']);
    assert.ok(!fs.existsSync(path.join(root, 'src/app/h/h.component.ts')));
    assert.equal((await post('/api/projects/undo', { path: root })).status, 404);

    // Redo puts it back. A named id that is not Launchpad's own is refused before it touches a path.
    assert.equal((await post('/api/projects/redo', { path: root, id: '../../x' })).status, 409);
    const redone = await (await post('/api/projects/redo', { path: root })).json();
    assert.deepEqual(redone.written, ['src/app/h/h.component.ts']);
    assert.ok(fs.existsSync(path.join(root, 'src/app/h/h.component.ts')));
    assert.equal((await post('/api/projects/redo', { path: root })).status, 404);
    const byId = await post('/api/projects/undo', { path: root, id: applied.id });
    assert.equal(byId.status, 200);
    assert.equal((await post('/api/projects/undo', { path: root, id: applied.id })).status, 409, 'already undone');
  });

  it('will not apply a proposal that failed its checks unless the developer confirms', async () => {
    const root = makeProject();
    const bad = (s: string) => toolUse('propose_files', { summary: s, files: [{ path: 'src/app/b/b.component.html', content: '<input>' }] });
    script.push(message([bad('one')]), message([bad('two')]));
    const { sessionId } = await (await post('/api/sessions', { path: root })).json();
    const reply = await events(await post(`/api/sessions/${sessionId}/messages`, { text: 'x' }));
    const proposal = reply.find((e) => e.type === 'proposal');
    const body = { toolUseId: proposal.toolUseId, paths: ['src/app/b/b.component.html'] };
    assert.equal((await post(`/api/sessions/${sessionId}/apply`, body)).status, 409);
    assert.equal((await post(`/api/sessions/${sessionId}/apply`, { ...body, acknowledgeErrors: true })).status, 200);
  });

  it('refuses to chat without an API key, and for an ended session', async () => {
    const root = makeProject();
    const { sessionId } = await (await post('/api/sessions', { path: root })).json();
    await call('/api/settings', { method: 'PUT', body: JSON.stringify({ apiKey: '' }) });
    const res = await post(`/api/sessions/${sessionId}/messages`, { text: 'x' });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /Claude Code|API key/);
    assert.equal((await post('/api/sessions/nope/messages', { text: 'x' })).status, 404);
  });
});
