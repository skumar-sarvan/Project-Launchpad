import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { Agent } from '../src/agent.ts';
import { createApp } from '../src/app.ts';
import { SKILL_DIR } from '../src/config.ts';
import { Guard } from '../src/guard.ts';
import { Knowledge } from '../src/knowledge.ts';
import { ModelCaller } from '../src/modelcall.ts';
import { Planner } from '../src/planner.ts';
import { SettingsStore } from '../src/secrets.ts';
import { SkillStore } from '../src/skills.ts';
import { fakeClient, fakeRunner, makeAcmeProject, makeProject, message, tempDir, toolUse } from './helpers.ts';

const TOKEN = 'routes-token';
let base = '';
let close: () => void;
let skills: SkillStore;
let script: Parameters<typeof fakeClient>[0] = [];
let runner = fakeRunner();

const call = (url: string, init: RequestInit = {}) =>
  fetch(base + url, { ...init, headers: { 'content-type': 'application/json', 'x-launchpad-token': TOKEN, ...(init.headers ?? {}) } });
const get = (url: string) => call(url);
const post = (url: string, body: unknown = {}) => call(url, { method: 'POST', body: JSON.stringify(body) });
const del = (url: string) => call(url, { method: 'DELETE' });
const events = async (res: Response) =>
  (await res.text())
    .split('\n\n')
    .filter((c) => c.startsWith('data: '))
    .map((c) => JSON.parse(c.slice(6)));

const guide = {
  summary: 'Acme UI is a small pretend library.',
  selectionGuide: '| I need | Use |\n| --- | --- |\n| A button | acme-button |',
  conventions: 'Import AcmeModule.',
  fieldMapping: '',
  rules: ['Use acme-button for actions.'],
  gaps: [],
};
const validPlan = {
  name: 'clinic-bookings', title: 'Clinic bookings', summary: 'Book physio appointments.', angularVersion: '22.3', library: 'none',
  features: ['Sign in'], notes: [],
  pages: [{ id: 'login', name: 'Sign in', route: '/login', kind: 'auth', description: 'Sign in.' }],
};

before(async () => {
  const knowledge = new Knowledge(SKILL_DIR);
  const guard = new Guard(knowledge);
  const settings = new SettingsStore(tempDir(), { ANTHROPIC_API_KEY: 'sk-test' });
  skills = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });
  const createClient = () => fakeClient(script).client;
  const caller = new ModelCaller(createClient, settings);
  const agent = new Agent({ knowledge, guard, settings, createClient });
  const planner = new Planner({ caller, skills });
  const uiDist = tempDir('lp-ui-');
  fs.writeFileSync(path.join(uiDist, 'index.html'), '<html></html>');
  const { app } = createApp({ settings, knowledge, guard, agent, skills, planner, caller, uiDist, token: TOKEN, runner: (...a) => runner.run(...a) });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());
beforeEach(() => {
  script = [];
  runner = fakeRunner();
});

describe('looking at a project', () => {
  it('shows the health check and the libraries in use, and offers to teach a library it does not know', async () => {
    const ck = await (await post('/api/projects/inspect', { path: makeProject() })).json();
    assert.equal(ck.kind, 'ready');
    assert.deepEqual(ck.skills.map((s: any) => s.id), ['corekit']);
    assert.ok(ck.checks.some((c: any) => c.id === 'library' && c.status === 'ok'));

    const acme = makeAcmeProject();
    const before = await (await post('/api/projects/inspect', { path: acme })).json();
    assert.equal(before.kind, 'needs-library');
    assert.equal(before.skills.length, 0);
    assert.equal(before.checks.find((c: any) => c.id === 'library').action, 'setup-ck');
  });

  it('opens a project with the libraries it uses, so the assistant builds with them', async () => {
    const res = await (await post('/api/sessions', { path: makeProject() })).json();
    assert.deepEqual(res.skills.filter((s: any) => !s.house).map((s: any) => s.id), ['corekit']);
  });

  it('checks a build without changing anything', async () => {
    const root = makeProject();
    const reply = await events(await post('/api/projects/build-check', { path: root }));
    assert.equal(reply.at(-1).type, 'done');
    assert.deepEqual(runner.calls.map((c) => c.args.join(' ')), ['run build']);
    assert.equal((await post('/api/projects/build-check', { path: path.join(root, 'missing') })).status, 400);
  });
});

describe('skills over HTTP', () => {
  it('lists the built-in skill, and which skills a project uses', async () => {
    const list = await (await get(`/api/skills?path=${encodeURIComponent(makeProject())}`)).json();
    assert.equal(list.hasProject, true);
    assert.equal(list.skills[0].id, 'corekit');
    assert.equal(list.skills[0].usedHere, true);
    assert.equal(list.skills[0].bundled, true);
    assert.equal((await call('/api/skills', { headers: { 'x-launchpad-token': 'wrong' } })).status, 401);
  });

  it('lists the libraries a project has installed as candidates, and needs a project to do so', async () => {
    const list = await (await get(`/api/skills/candidates?path=${encodeURIComponent(makeAcmeProject())}`)).json();
    assert.deepEqual(list.candidates.map((c: any) => [c.name, c.isAngularLibrary, c.taught]), [['acme-ui', true, false]]);
    assert.equal((await get('/api/skills/candidates')).status, 400);
  });

  it('looks at a library before teaching it, and explains what it cannot read', async () => {
    const root = makeAcmeProject();
    const ok = await (await post('/api/skills/scan', { source: { type: 'package', projectPath: root, package: 'acme-ui' } })).json();
    assert.deepEqual([ok.components, ok.directives, ok.pipes], [2, 1, 1]);
    const bad = await post('/api/skills/scan', { source: { type: 'package', projectPath: root, package: 'nope' } });
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /not installed/);
    assert.equal((await post('/api/skills/scan', { source: { type: 'package', projectPath: root, package: '../x' } })).status, 400);
  });

  it('teaches a library: draft, review, save, then it is used, browsed and removable', async () => {
    const root = makeAcmeProject();
    script.push(message([toolUse('save_skill_guide', guide)]));
    const reply = await events(await post('/api/skills/draft', { source: { type: 'package', projectPath: root, package: 'acme-ui' } }));
    const draft = reply.find((e) => e.type === 'draft').draft;
    assert.equal(draft.manifest.id, 'acme-ui');
    assert.equal(draft.aiUsed, true);
    assert.deepEqual(reply.filter((e) => e.type === 'step' && e.state === 'done').map((e) => e.id), ['scan', 'write', 'finish']);

    // review: change the name and the guide, then save
    const saved = await (await post('/api/skills/save', { draftId: draft.draftId, name: 'Acme UI Kit', guide: '# My edited guide\n\n- Rule one.' })).json();
    assert.equal(saved.id, 'acme-ui');
    assert.equal(saved.name, 'Acme UI Kit');
    assert.equal((await post('/api/skills/save', { draftId: draft.draftId })).status, 404, 'a draft can be saved once');

    // it is now known and switched on for projects that use the package
    const inspected = await (await post('/api/projects/inspect', { path: root })).json();
    assert.equal(inspected.kind, 'ready');
    assert.deepEqual(inspected.skills.map((s: any) => s.id), ['acme-ui']);

    // browse it
    const one = await (await get('/api/skills/acme-ui')).json();
    assert.equal(one.skill.stats.components, 2);
    assert.match(one.guide, /My edited guide/);
    assert.ok(one.entries.some((e: any) => e.selector === 'acme-button' && e.module === 'AcmeModule'));
    assert.ok(one.docs.includes('acme-button'));
    assert.equal((await get('/api/skills/missing')).status, 404);

    // remove it
    assert.deepEqual(await (await del('/api/skills/acme-ui')).json(), { removed: true });
    assert.equal((await post('/api/projects/inspect', { path: root })).status, 200);
    assert.equal((await del('/api/skills/corekit')).status, 400);
  });

  it('turns a skill on or off for one project', async () => {
    skills.saveLearned((await import('./helpers.ts')).acmeSkillFiles());
    const root = makeProject();
    const on = await (await post('/api/projects/skills', { path: root, id: 'acme-ui', enabled: true })).json();
    assert.deepEqual(on.skills.map((s: any) => s.id), ['corekit', 'acme-ui']);
    const off = await (await post('/api/projects/skills', { path: root, id: 'corekit', enabled: false })).json();
    assert.deepEqual(off.skills.map((s: any) => s.id), ['acme-ui']);
    assert.equal((await post('/api/projects/skills', { path: root, id: 'nope', enabled: true })).status, 400);
    skills.remove('acme-ui');
  });

  it('shares a skill through a folder: export, then import', async () => {
    skills.saveLearned((await import('./helpers.ts')).acmeSkillFiles());
    const shared = tempDir('lp-share-');
    const exported = await (await post('/api/skills/acme-ui/export', { folder: shared })).json();
    assert.ok(fs.existsSync(path.join(exported.path, 'skill.json')));
    assert.equal((await post('/api/skills/acme-ui/export', { folder: shared })).status, 400, 'it will not overwrite');
    skills.remove('acme-ui');
    const imported = await (await post('/api/skills/import', { folder: exported.path })).json();
    assert.equal(imported.id, 'acme-ui');
    const bad = await post('/api/skills/import', { folder: tempDir() });
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /not a Launchpad skill/);
    skills.remove('acme-ui');
  });
});

describe('planning and creating a new project over HTTP', () => {
  it('plans with the developer, then creates the project from the edited plan and saves the plan in it', async () => {
    const ask = toolUse('ask_questions', { questions: [{ id: 'P1', question: 'Do people sign in?', default: 'Yes' }] });
    script.push(message([ask]), message([toolUse('propose_plan', validPlan)]));
    const { sessionId } = await (await post('/api/plans')).json();

    const first = await events(await post(`/api/plans/${sessionId}/messages`, { text: 'A booking portal for a physio clinic' }));
    const asked = first.find((e) => e.type === 'ask');
    assert.equal(asked.questions[0].id, 'P1');
    const second = await events(await post(`/api/plans/${sessionId}/messages`, { answer: { toolUseId: asked.toolUseId, content: '- P1: Yes' } }));
    const plan = second.find((e) => e.type === 'plan').plan;
    assert.equal(plan.name, 'clinic-bookings');

    // the developer edits the plan (renames a page) and creates the project in an empty folder
    plan.pages[0].name = 'Log in';
    const folder = tempDir('lp-new-');
    const created = await events(await post('/api/plans/create', { folder, subfolder: false, plan }));
    assert.equal(created.at(-1).type, 'done');
    assert.ok(created.at(-1).notes.some((n: string) => /docs\/PROJECT-PLAN\.md/.test(n)));
    const md = fs.readFileSync(path.join(folder, 'docs', 'PROJECT-PLAN.md'), 'utf8');
    assert.match(md, /\| Log in \|/, 'the edited name is what was saved');
    assert.match(md, /none \(plain Angular\)/);
    assert.deepEqual(runner.calls.filter((c) => c.command === 'npm' && c.args[0] === 'view').length, 0, 'no CoreKit check for a plain project');

    // the plan travels with the project
    const stored = await (await get(`/api/projects/plan?path=${encodeURIComponent(folder)}`)).json();
    assert.equal(stored.plan.pages[0].status, 'todo');
    const marked = await (await post('/api/projects/plan/page', { path: folder, pageId: 'login', status: 'built' })).json();
    assert.equal(marked.plan.pages[0].status, 'built');
  });

  it('creates a project with a taught library: installs the package, and leaves wiring to the assistant', async () => {
    skills.saveLearned((await import('./helpers.ts')).acmeSkillFiles());
    const folder = tempDir('lp-new-');
    const created = await events(await post('/api/plans/create', { folder, subfolder: false, plan: { ...validPlan, library: 'acme-ui' } }));
    assert.equal(created.at(-1).type, 'done');
    assert.ok(created.at(-1).notes.some((n: string) => /Installed acme-ui/.test(n)));
    const install = runner.calls.find((c) => c.command === 'npm' && c.args[0] === 'install')!;
    assert.ok(install.args.includes('acme-ui@3.1.0'));
    assert.ok(!created.some((e) => e.type === 'step' && e.id === 'wire'), 'CoreKit wiring is not applied to another library');
    skills.remove('acme-ui');
  });

  it('refuses a plan that names a library Launchpad does not know, and a session that is not a plan', async () => {
    assert.equal((await post('/api/plans/create', { folder: tempDir(), subfolder: false, plan: { ...validPlan, library: 'mystery' } })).status, 400);
    const { sessionId } = await (await post('/api/sessions', { path: makeProject() })).json();
    assert.equal((await post(`/api/plans/${sessionId}/messages`, { text: 'x' })).status, 404);
  });
});
