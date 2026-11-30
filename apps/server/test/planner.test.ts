import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { SKILL_DIR } from '../src/config.ts';
import { ModelCaller } from '../src/modelcall.ts';
import { type PlannerEvent, Planner } from '../src/planner.ts';
import { PlanSchema, readPlan, renderPlanMarkdown, setPageStatus, tidyPlan, writePlan } from '../src/plan.ts';
import { SettingsStore } from '../src/secrets.ts';
import { SessionStore } from '../src/sessions.ts';
import { SkillStore } from '../src/skills.ts';
import { acmeSkillFiles, fakeClient, message, tempDir, text, toolUse } from './helpers.ts';

const validPlan = {
  name: 'clinic-bookings',
  title: 'Clinic bookings',
  summary: 'A portal where patients book physio appointments and staff manage the diary.',
  angularVersion: '22.3',
  library: 'corekit',
  features: ['Sign in', 'Book an appointment'],
  pages: [
    { id: 'login', name: 'Sign in', route: 'login', kind: 'auth', description: 'Patients and staff sign in.' },
    { id: 'appointments', name: 'Appointments', route: '/appointments', kind: 'list', description: 'The diary, with search.' },
  ],
  notes: [],
};

function setup(script: Parameters<typeof fakeClient>[0]) {
  const fake = fakeClient(script);
  const settings = new SettingsStore(tempDir(), { ANTHROPIC_API_KEY: 'sk-test' });
  const skills = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });
  skills.saveLearned(acmeSkillFiles());
  const planner = new Planner({ caller: new ModelCaller(() => fake.client, settings), skills });
  const session = new SessionStore().createPlan();
  const run = async (input: Parameters<Planner['runTurn']>[1]) => {
    const events: PlannerEvent[] = [];
    await planner.runTurn(session, input, (e) => events.push(e));
    return events;
  };
  return { run, session, calls: fake.calls };
}

describe('planning a new project', () => {
  it('learns which libraries exist, asks questions, then proposes a tidy plan', async () => {
    const ask = toolUse('ask_questions', { intro: 'A few questions.', questions: [{ id: 'P1', question: 'Do people sign in?', options: ['Yes', 'No'], default: 'Yes' }] });
    const t = setup([message([toolUse('list_skills', {}), ask]), message([toolUse('propose_plan', validPlan)])]);

    const first = await t.run({ text: 'A booking portal for a physio clinic' });
    assert.ok(first.some((e) => e.type === 'ask'));
    assert.deepEqual(first.at(-1), { type: 'done', waiting: true });
    assert.match(JSON.stringify(t.calls[0].messages[0].content), /booking portal for a physio clinic/);
    // list_skills was answered by the server and its answer travels with the developer's reply.
    const early = t.session.pending!.earlyResults[0];
    assert.match(String(early.content), /id "corekit": CoreKit controls/);
    assert.match(String(early.content), /id "acme-ui": Acme UI/);
    assert.match(String(early.content), /id "none"/);

    const second = await t.run({ answer: { toolUseId: (ask as any).id, content: '- P1 (Do people sign in?): Yes' } });
    const plan = second.find((e) => e.type === 'plan') as Extract<PlannerEvent, { type: 'plan' }>;
    assert.ok(plan);
    assert.equal(plan.plan.name, 'clinic-bookings');
    assert.deepEqual(plan.plan.pages.map((p) => p.route), ['/login', '/appointments'], 'routes start with a slash');
    assert.equal(t.calls[1].messages.at(-1).content.at(-1).tool_use_id, (ask as any).id); // after the list_skills result
  });

  it('guides from scratch when the developer wrote nothing', async () => {
    const t = setup([message([text('Hello.')], 'end_turn')]);
    await t.run({});
    assert.match(JSON.stringify(t.calls[0].messages[0].content), /not sure where to begin/);
  });

  it('sends a plan back to Claude to fix when its name or library or version is not valid', async () => {
    const bad = (patch: object) => toolUse('propose_plan', { ...validPlan, ...patch });
    const fixes = [
      [{ name: 'Bad Name' }, /project name/],
      [{ library: 'material-9000' }, /no library "material-9000"/],
      [{ angularVersion: 'next' }, /Angular version/],
    ] as const;
    for (const [patch, expected] of fixes) {
      const t = setup([message([bad(patch)]), message([text('ok')], 'end_turn')]);
      await t.run({ text: 'x' });
      const result = t.calls[1].messages.at(-1).content[0];
      assert.equal(result.is_error, true, JSON.stringify(patch));
      assert.match(result.content, expected);
    }
  });

  it('accepts a taught library or none as the library', async () => {
    for (const library of ['acme-ui', 'none']) {
      const t = setup([message([toolUse('propose_plan', { ...validPlan, library })])]);
      assert.ok((await t.run({ text: 'x' })).some((e) => e.type === 'plan'), library);
    }
  });

  it('shows one step at a time, and puts the conversation back after an error', async () => {
    const t = setup([message([toolUse('ask_questions', { questions: [{ id: 'a', question: 'q' }] }), toolUse('propose_plan', validPlan)])]);
    const events = await t.run({ text: 'x' });
    assert.deepEqual(events.filter((e) => e.type === 'ask' || e.type === 'plan').map((e) => e.type), ['ask']);
    assert.equal(t.session.pending!.earlyResults[0].is_error, true);

    const broken = setup([new Error('network down')]);
    const failed = await broken.run({ text: 'x' });
    assert.ok(failed.some((e) => e.type === 'error'));
    assert.equal(broken.session.messages.length, 0);
  });
});

describe('the plan', () => {
  it('only accepts a sensible plan', () => {
    assert.ok(PlanSchema.safeParse(validPlan).success);
    assert.equal(PlanSchema.safeParse({ ...validPlan, pages: [] }).success, false);
    assert.equal(PlanSchema.safeParse({ ...validPlan, pages: [{ ...validPlan.pages[0], kind: 'banana' }] }).success, false);
    assert.equal(PlanSchema.safeParse({ ...validPlan, pages: Array(25).fill(validPlan.pages[0]) }).success, false);
  });

  it('tidies it: unique page ids, routes with a leading slash and safe characters', () => {
    const plan = tidyPlan({
      ...(validPlan as any),
      pages: [
        { id: '', name: 'Customer list', route: 'customers list', kind: 'list', description: ' x ' },
        { id: 'customer-list', name: 'Customer list 2', route: '//customers/:id', kind: 'detail', description: '' },
        { id: '../evil', name: 'Evil', route: 'a?b#c', kind: 'other', description: '' },
      ],
    });
    assert.deepEqual(plan.pages.map((p) => p.id), ['customer-list', 'customer-list-2', 'evil']);
    assert.deepEqual(plan.pages.map((p) => p.route), ['/customers-list', '/customers/:id', '/a-b-c']);
    assert.equal(plan.pages[0].description, 'x');
  });

  it('is saved into the new project for the team and for the assistant, and the pages are tracked', () => {
    const root = tempDir('lp-plan-');
    const plan = tidyPlan(validPlan as any);
    writePlan(root, plan, 'CoreKit controls');
    const md = fs.readFileSync(path.join(root, 'docs', 'PROJECT-PLAN.md'), 'utf8');
    assert.match(md, /^# Clinic bookings/);
    assert.match(md, /Angular 22\.3/);
    assert.match(md, /\| Appointments \| `\/appointments` \| list \| The diary, with search\. \|/);
    assert.match(md, /Open this folder in Launchpad/);
    assert.match(fs.readFileSync(path.join(root, '.launchpad', '.gitignore'), 'utf8'), /\*/);

    const stored = readPlan(root)!;
    assert.deepEqual(stored.pages.map((p) => p.status), ['todo', 'todo']);
    assert.equal(setPageStatus(root, 'login', 'built')!.pages[0].status, 'built');
    assert.equal(readPlan(root)!.pages[0].status, 'built', 'it is remembered');
    assert.equal(setPageStatus(root, 'nope', 'built'), null);
    assert.equal(readPlan(tempDir()), null);
  });

  it('escapes a bar in a description so the table stays intact', () => {
    const md = renderPlanMarkdown(tidyPlan({ ...(validPlan as any), pages: [{ ...validPlan.pages[0], description: 'a | b' }] }), 'x');
    assert.match(md, /a \\\| b/);
  });
});
