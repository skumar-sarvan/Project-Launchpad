import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { Agent, type AgentEvent } from '../src/agent.ts';
import { SKILL_DIR } from '../src/config.ts';
import { Guard } from '../src/guard.ts';
import { Knowledge } from '../src/knowledge.ts';
import { SettingsStore } from '../src/secrets.ts';
import { SessionStore } from '../src/sessions.ts';
import { SkillStore } from '../src/skills.ts';
import { fakeClient, makeProject, message, tempDir, text, toolUse } from './helpers.ts';

let knowledge: Knowledge;
let guard: Guard;
before(() => {
  knowledge = new Knowledge(SKILL_DIR);
  guard = new Guard(knowledge);
});

function setup(script: Parameters<typeof fakeClient>[0], plain = false) {
  const root = makeProject();
  const fake = fakeClient(script);
  const settings = new SettingsStore(tempDir(), { ANTHROPIC_API_KEY: 'sk-test-0000' });
  const agent = new Agent({ knowledge, guard, settings, createClient: () => fake.client });
  // A project that uses CoreKit, unless the test is about a project with no library (plain Angular).
  const ck = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') }).get('corekit')!;
  const session = new SessionStore().create(root, 'Project: demo', plain ? [] : [ck]);
  const run = async (input: Parameters<Agent['runTurn']>[1]) => {
    const events: AgentEvent[] = [];
    await agent.runTurn(session, input, (e) => events.push(e));
    return events;
  };
  return { root, session, run, calls: fake.calls };
}

const types = (events: AgentEvent[]) => events.map((e) => e.type);
const goodHtml = '<form [formGroup]="f"><ck-input formControlName="a" label="A"></ck-input><ck-button text="Save"></ck-button></form>';
const goodTs = '@Component({ imports: [ReactiveFormsModule, CkControlsModule] }) export class A {}';

describe('the build flow', () => {
  it('asks questions first, shows the spec, then proposes files', async () => {
    const ask = toolUse('ask_questions', { questions: [{ id: 'F2', question: 'Create, edit or both?', options: ['Create', 'Edit', 'Both'], default: 'Both' }] });
    const spec = toolUse('propose_spec', { title: 'Contact', markdown: '# Spec' });
    const files = toolUse('propose_files', {
      summary: 'A contact page',
      files: [
        { path: 'src/app/c/c.component.ts', content: goodTs },
        { path: 'src/app/c/c.component.html', content: goodHtml },
      ],
    });
    const t = setup([message([text('Let me ask a few things.'), ask]), message([spec]), message([files])]);

    // Round 1: the developer writes a request. The assistant asks.
    const e1 = await t.run({ text: 'Build a contact form' });
    assert.ok(types(e1).includes('ask'));
    assert.deepEqual(e1.at(-1), { type: 'done', waiting: true });
    assert.equal(t.session.pending?.toolUseId, (ask as any).id);
    // The project brief goes in front of the first request only.
    assert.match(JSON.stringify(t.calls[0].messages[0].content), /Project: demo/);

    // Round 2: the answers come back as the tool result. The assistant shows the spec.
    const e2 = await t.run({ answer: { toolUseId: (ask as any).id, content: '{"F2":"Both"}' } });
    assert.ok(types(e2).includes('spec'));
    const lastUser = t.calls[1].messages.at(-1);
    assert.equal(lastUser.role, 'user');
    assert.equal(lastUser.content[0].type, 'tool_result');
    assert.equal(lastUser.content[0].tool_use_id, (ask as any).id);

    // Round 3: spec approved. The assistant proposes files, which pass the checks.
    const e3 = await t.run({ answer: { toolUseId: (spec as any).id, content: 'Approved.' } });
    const proposal = e3.find((e) => e.type === 'proposal') as Extract<AgentEvent, { type: 'proposal' }>;
    assert.ok(proposal, 'a proposal is shown');
    assert.deepEqual(proposal.files.map((f) => f.action), ['create', 'create']);
    assert.equal(proposal.findings.filter((f) => f.level === 'error').length, 0);
    assert.ok(t.session.proposals.has((files as any).id));
  });

  it('sends a failed check back to the assistant once, then shows the fixed proposal', async () => {
    const bad = toolUse('propose_files', { summary: 'Bad', files: [{ path: 'src/app/a.component.html', content: '<input type="text">' }] });
    const good = toolUse('propose_files', { summary: 'Good', files: [{ path: 'src/app/a.component.html', content: '<ck-input label="A"></ck-input>' }] });
    const t = setup([message([bad]), message([good])]);
    const events = await t.run({ text: 'x' });
    const proposals = events.filter((e) => e.type === 'proposal') as Extract<AgentEvent, { type: 'proposal' }>[];
    assert.equal(proposals.length, 1);
    assert.equal(proposals[0].summary, 'Good');
    // The second call carries the failed-check message as an error result.
    const fix = t.calls[1].messages.at(-1).content[0];
    assert.equal(fix.is_error, true);
    assert.match(fix.content, /Raw <input>/);
  });

  it('shows the developer a proposal that still fails after one fix attempt, with the errors attached', async () => {
    const bad = (n: string) => toolUse('propose_files', { summary: n, files: [{ path: 'src/app/a.component.html', content: '<input>' }] });
    const t = setup([message([bad('first')]), message([bad('second')])]);
    const events = await t.run({ text: 'x' });
    const proposal = events.find((e) => e.type === 'proposal') as Extract<AgentEvent, { type: 'proposal' }>;
    assert.equal(proposal.summary, 'second');
    assert.ok(proposal.findings.some((f) => f.level === 'error'));
  });

  it('answers read and docs tools by itself and keeps going', async () => {
    const docs = toolUse('get_library_docs', { names: ['ck-input', 'ck-nonsense'] });
    const read = toolUse('read_project_file', { path: 'src/app/app.ts' });
    const secret = toolUse('read_project_file', { path: 'src/environments/environment.local.ts' });
    const ask = toolUse('ask_questions', { questions: [{ id: 'F1', question: 'What for?' }] });
    const t = setup([message([docs, read, secret]), message([ask])]);
    const events = await t.run({ text: 'x' });
    assert.ok(types(events).includes('ask'));
    const results = t.calls[1].messages.at(-1).content;
    assert.equal(results.length, 3);
    assert.match(results[0].content, /ck-input\.md/); // the wiki page came back
    assert.match(results[0].content, /No wiki page for "ck-nonsense"/);
    assert.match(results[1].content, /export class App/);
    assert.equal(results[2].is_error, true); // secrets are not shared
    assert.ok(!JSON.stringify(results[2]).includes('sk-secret-123'));
  });

  it('shows one interactive step at a time and refuses the other', async () => {
    const ask = toolUse('ask_questions', { questions: [{ id: 'a', question: 'q' }] });
    const spec = toolUse('propose_spec', { title: 't', markdown: 'm' });
    const t = setup([message([ask, spec])]);
    const events = await t.run({ text: 'x' });
    assert.deepEqual(types(events).filter((x) => x === 'ask' || x === 'spec'), ['ask']);
    assert.equal(t.session.pending?.earlyResults.length, 1);
    assert.equal(t.session.pending?.earlyResults[0].is_error, true);
  });

  it('refuses files that cannot be written and tells the assistant why', async () => {
    const bad = toolUse('propose_files', { summary: 's', files: [{ path: 'package.json', content: '{}' }, { path: '../x.ts', content: '' }] });
    const ask = toolUse('ask_questions', { questions: [{ id: 'a', question: 'q' }] });
    const t = setup([message([bad]), message([ask])]);
    await t.run({ text: 'x' });
    const result = t.calls[1].messages.at(-1).content[0];
    assert.equal(result.is_error, true);
    assert.match(result.content, /package\.json/);
    assert.match(result.content, /outside the project/);
  });

  it('uses the developer\'s chat message when they write instead of answering a step', async () => {
    const ask = toolUse('ask_questions', { questions: [{ id: 'a', question: 'q' }] });
    const t = setup([message([ask]), message([text('Sure, changed.')], 'end_turn')]);
    await t.run({ text: 'x' });
    const events = await t.run({ text: 'Actually make it a wizard' });
    assert.deepEqual(events.at(-1), { type: 'done', waiting: false });
    const content = t.calls[1].messages.at(-1).content;
    assert.equal(content[0].type, 'tool_result');
    assert.match(content[0].content, /did not answer/);
    assert.deepEqual(content[1], { type: 'text', text: 'Actually make it a wizard' });
  });

  it('uses what was done outside the chat (apply or reject) as the result', async () => {
    const files = toolUse('propose_files', { summary: 's', files: [{ path: 'src/app/ok.ts', content: 'x' }] });
    const t = setup([message([files]), message([text('Done.')], 'end_turn')]);
    await t.run({ text: 'x' });
    t.session.resolution = 'The developer applied 1 file(s): src/app/ok.ts.';
    await t.run({ text: 'thanks' });
    assert.equal(t.calls[1].messages.at(-1).content[0].content, 'The developer applied 1 file(s): src/app/ok.ts.');
  });
});

describe('when things go wrong', () => {
  it('puts the conversation back as it was after an error, so the developer can retry', async () => {
    const t = setup([Anthropic.APIError.generate(401, { type: 'error', error: { type: 'authentication_error', message: 'bad key' } }, 'x', new Headers()) as Error]);
    const events = await t.run({ text: 'hello' });
    assert.ok(events.some((e) => e.type === 'error' && /API key was rejected/.test(e.message)));
    assert.equal(t.session.messages.length, 0);
  });

  it('drops a half-written tool call when the answer runs out of room', async () => {
    const t = setup([message([toolUse('propose_files', { summary: 'cut off' })], 'max_tokens')]);
    const events = await t.run({ text: 'x' });
    assert.ok(events.some((e) => e.type === 'error' && /too long/.test(e.message)));
    assert.equal(t.session.messages.length, 1); // only the developer's message remains
  });

  it('reports a refusal plainly', async () => {
    const t = setup([message([text('')], 'refusal')]);
    const events = await t.run({ text: 'x' });
    assert.ok(events.some((e) => e.type === 'error' && /declined/.test(e.message)));
  });

  it('asks for the tool again when its input was not valid', async () => {
    const t = setup([message([toolUse('propose_spec', { title: 5 })]), message([text('ok')], 'end_turn')]);
    await t.run({ text: 'x' });
    const result = t.calls[1].messages.at(-1).content[0];
    assert.equal(result.is_error, true);
    assert.match(result.content, /not valid/);
  });

  it('carries on without the fallback options if the API rejects them', async () => {
    const reject = Anthropic.APIError.generate(400, { type: 'error', error: { type: 'invalid_request_error', message: 'unknown beta: server-side-fallback' } }, 'x', new Headers()) as Error;
    const t = setup([reject, message([text('Hello')], 'end_turn')]);
    const events = await t.run({ text: 'x' });
    assert.ok(!events.some((e) => e.type === 'error'));
    assert.ok(t.calls[0].betas, 'the first try asks for fallbacks');
    assert.equal(t.calls[1].betas, undefined, 'the retry does not');
  });

  it('stops quietly if the browser goes away mid-turn', async () => {
    const t = setup([new Error('aborted')]);
    const ac = new AbortController();
    ac.abort();
    const events: AgentEvent[] = [];
    await new Agent({ knowledge, guard, settings: new SettingsStore(tempDir(), { ANTHROPIC_API_KEY: 'k' }), createClient: () => ({ beta: { messages: { stream: () => { throw new Error('aborted'); } } } }) as any })
      .runTurn(t.session, { text: 'x' }, (e) => events.push(e), ac.signal);
    assert.ok(!events.some((e) => e.type === 'error'));
    assert.equal(t.session.messages.length, 0);
  });
});

describe('knowledge', () => {
  it('builds a system prompt with the skill, playbooks and CK guides', () => {
    const prompt = knowledge.systemPrompt();
    assert.ok(prompt.includes('Fixing a problem is not building a page'), 'it knows a bug report needs no interview');
    for (const must of ['# How you work in this environment', 'CK page builder', 'PLAYBOOK FILE: playbooks/multi-step-form.md', 'CK WIKI FILE: reference/conventions.md', 'CHECKLIST FILE']) {
      assert.ok(prompt.includes(must), must);
    }
    assert.ok(prompt.length < 400_000, 'stays a sensible size');
  });

  it('finds control pages by selector, alias, directive and file name', () => {
    for (const name of ['ck-input', 'CK-MULTI-SELECT-2', 'app-ck-radio', 'add-button', '[appInputMask]', 'ck-input.md', 'services']) {
      assert.equal(knowledge.getControlDocs(name).ok, true, name);
    }
    const miss = knowledge.getControlDocs('ck-signature-pad');
    assert.equal(miss.ok, false);
  });

  it('adds the catalogue entry to a control page and serves catalogue-only entries', () => {
    const input = knowledge.getControlDocs('ck-input') as { text: string };
    assert.match(input.text, /CATALOGUE ENTRY/);
    const only = knowledge.getControlDocs('ck-slug-input');
    assert.equal(only.ok, true);
    const list = knowledge.getControlDocs('catalogue') as { text: string };
    assert.match(list.text, /ck-input/);
  });

  it('has all 41 control pages', () => {
    assert.ok(knowledge.controlNames().length >= 41);
  });
});

describe('a project with no UI library (plain Angular)', () => {
  it('is told to build plain Angular, not with CoreKit', async () => {
    const t = setup([message([text('Hello.')], 'end_turn')], true);
    await t.run({ text: 'A contact page' });
    const system = t.calls[0].systemHead as string;
    assert.match(system, /This project uses no UI library Launchpad knows/);
    assert.match(system, /Do not write ck-\* elements/);
  });

  it('accepts plain form controls and does not apply the CoreKit rules, but still warns about accessibility', async () => {
    const files = toolUse('propose_files', {
      summary: 'Sign in',
      files: [
        { path: 'src/app/login/login.html', content: '<form><input type="email"><button (click)="go()"><i></i></button></form>' },
        { path: 'src/app/login/login.ts', content: "import { MatButton } from '@angular/material/button';\nexport class Login {}" },
      ],
    });
    const t = setup([message([files])], true);
    const events = await t.run({ text: 'x' });
    const proposal = events.find((e) => e.type === 'proposal') as Extract<AgentEvent, { type: 'proposal' }>;
    assert.ok(proposal);
    assert.deepEqual(proposal.findings.filter((f) => f.level === 'error'), [], 'no CoreKit errors');
    assert.ok(proposal.findings.some((f) => /Accessibility.*has no label/.test(f.message)));
    assert.ok(proposal.findings.some((f) => /Accessibility.*no text a screen reader/.test(f.message)));
  });

  it('still gives a CoreKit project the CoreKit instructions and rules', async () => {
    const t = setup([message([text('Hello.')], 'end_turn')]);
    await t.run({ text: 'x' });
    assert.ok(!(t.calls[0].systemHead as string).includes('uses no UI library Launchpad knows'));
    assert.ok((t.calls[0].systemHead as string).length > 500, 'the instructions were recorded');
  });

  it('passes the preview address the assistant names along with the proposal, and drops one that needs a parameter', async () => {
    const mk = (previewRoute: string) =>
      toolUse('propose_files', { summary: 's', files: [{ path: 'src/app/a/a.html', content: '<h1>A</h1>' }], previewRoute });
    const ok = await setup([message([mk('/customers')])]).run({ text: 'x' });
    assert.equal((ok.find((e) => e.type === 'proposal') as { previewRoute?: string }).previewRoute, '/customers');
    const param = await setup([message([mk('/customers/:id')])]).run({ text: 'x' });
    assert.equal((param.find((e) => e.type === 'proposal') as { previewRoute?: string }).previewRoute, undefined);
  });
});
