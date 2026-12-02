import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Agent } from '../src/agent.ts';
import { createApp } from '../src/app.ts';
import { PNG } from './images.test.ts';
import { ClaudeCodeAgent, ClaudeCodePlanner, makeCodeGuide } from '../src/claude-agent.ts';
import { ClaudeCodeRunner, type ClaudeRunSummary, claudeInfo, cleanEnv, explainClaudeRun, findClaude, parseStreamLine } from '../src/claudecode.ts';
import { AUTH_SKILL_DIR, SKILL_DIR } from '../src/config.ts';
import { Guard } from '../src/guard.ts';
import { Knowledge } from '../src/knowledge.ts';
import { McpHub } from '../src/mcp.ts';
import { ModelCaller } from '../src/modelcall.ts';
import { Planner } from '../src/planner.ts';
import { SettingsStore } from '../src/secrets.ts';
import { SkillStore } from '../src/skills.ts';
import { fakeClient, fakeRunner, makeProject, tempDir } from './helpers.ts';

const FAKE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'fake-claude.mjs');

/* ------------------------------------------------------------------------------------------ */

describe('finding Claude Code on this computer', () => {
  const home = () => tempDir('lp-home-');
  const extension = (h: string, editor: string, version: string, exe = 'claude.exe') => {
    const file = path.join(h, editor, 'extensions', `anthropic.claude-code-${version}-win32-x64`, 'resources', 'native-binary', exe);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '');
    return file;
  };

  it('uses an override first, then the PATH, then the editor extensions with the newest version', () => {
    const h = home();
    const old = extension(h, '.vscode', '2.1.100');
    const newest = extension(h, '.vscode', '2.1.322');
    assert.equal(findClaude({ env: {}, home: h, platform: 'win32', lookup: () => null }), newest);
    assert.notEqual(newest, old);

    const onPath = path.join(h, 'bin-claude.exe');
    fs.writeFileSync(onPath, '');
    assert.equal(findClaude({ env: {}, home: h, platform: 'win32', lookup: () => onPath }), onPath, 'the PATH comes before the extension');

    const override = path.join(h, 'mine.exe');
    fs.writeFileSync(override, '');
    assert.equal(findClaude({ env: { LAUNCHPAD_CLAUDE: override }, home: h, platform: 'win32', lookup: () => onPath }), override);
  });

  it('looks in Cursor too, uses the name for the platform, and says null when there is none', () => {
    const h = home();
    const cursor = extension(h, '.cursor', '2.0.0', 'claude');
    assert.equal(findClaude({ env: {}, home: h, platform: 'linux', lookup: () => null }), cursor);
    assert.equal(findClaude({ env: {}, home: home(), platform: 'win32', lookup: () => null }), null);
  });
});

describe('asking Claude Code whether it is ready', () => {
  const exec = (version: { code: number; out: string }, auth: { code: number; out: string }) => async (_b: string, args: string[]) => (args[0] === '--version' ? version : auth);

  it('says it is ready, and with which sign-in, when it is signed in', async () => {
    const info = await claudeInfo('claude.exe', exec({ code: 0, out: '2.1.322 (Claude Code)' }, { code: 0, out: '{"loggedIn": true, "authMethod": "claude.ai"}' }));
    assert.equal(info.found, true);
    assert.equal(info.signedIn, true);
    assert.equal(info.version, '2.1.322');
    assert.match(info.message, /ready \(signed in with claude\.ai\)/);
  });

  it('tells the developer what to do when it is not signed in, or not installed, or will not start', async () => {
    const out = await claudeInfo('claude.exe', exec({ code: 0, out: '2.1.322' }, { code: 1, out: '{"loggedIn": false}' }));
    assert.equal(out.signedIn, false);
    assert.match(out.message, /run claude, sign in/);
    assert.match((await claudeInfo(null)).message, /not found on this computer/);
    assert.match((await claudeInfo('claude.exe', exec({ code: 1, out: 'boom' }, { code: 1, out: '' }))).message, /would not start/);
  });

  it('does not claim to know the sign-in when the status cannot be read', async () => {
    const info = await claudeInfo('claude.exe', exec({ code: 0, out: '2.0.0' }, { code: 0, out: 'unknown command' }));
    assert.equal(info.signedIn, null);
    assert.match(info.message, /could not check/);
  });
});

describe('reading what Claude Code prints', () => {
  it('finds the session, the text and the result, and ignores the rest', () => {
    assert.deepEqual(parseStreamLine('{"type":"system","subtype":"init","session_id":"abc","tools":[]}'), { type: 'session', id: 'abc' });
    assert.deepEqual(parseStreamLine('{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}}'), { type: 'text', delta: 'Hi' });
    assert.equal(parseStreamLine('{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"x"}}}'), null);
    assert.equal(parseStreamLine('{"type":"rate_limit_event"}'), null);
    assert.equal(parseStreamLine('not json'), null);
    const result = parseStreamLine('{"type":"result","subtype":"success","is_error":false,"result":"ok","session_id":"abc","usage":{"input_tokens":2,"cache_creation_input_tokens":6215,"cache_read_input_tokens":649,"output_tokens":4}}');
    assert.deepEqual(result, { type: 'result', isError: false, subtype: 'success', text: 'ok', sessionId: 'abc', usage: { input: 6217, output: 4, cacheRead: 649 } });
    assert.equal((parseStreamLine('{"type":"result","subtype":"error_max_turns","session_id":"a"}') as { isError: boolean }).isError, true);
  });

  it('removes any API key from what Claude Code is started with, so it uses the sign-in', () => {
    process.env['ANTHROPIC_API_KEY'] = 'sk-should-not-leak';
    try {
      const env = cleanEnv({ MCP_TIMEOUT: '1' });
      assert.equal(env['ANTHROPIC_API_KEY'], undefined);
      assert.equal(env['MCP_TIMEOUT'], '1');
    } finally {
      delete process.env['ANTHROPIC_API_KEY'];
    }
  });

  it('explains a run that did not work, in plain words', () => {
    const run = (patch: Partial<ClaudeRunSummary>): ClaudeRunSummary => ({ sessionId: null, result: '', isError: true, subtype: '', usage: { input: 0, output: 0, cacheRead: 0 }, code: 1, stderr: '', aborted: false, startFailed: false, ...patch });
    assert.match(explainClaudeRun(run({ result: 'Not logged in. Please run /login' }))!, /not signed in/);
    assert.match(explainClaudeRun(run({ result: 'Claude usage limit reached. Resets at 5pm' }))!, /hit a usage limit/);
    assert.match(explainClaudeRun(run({ startFailed: true }))!, /could not be started/);
    assert.match(explainClaudeRun(run({ result: 'No conversation found with session ID: x' }))!, /Start over/);
    assert.equal(explainClaudeRun(run({ isError: false, result: 'ok' })), null);
    assert.equal(explainClaudeRun(run({ aborted: true, isError: false })), null);
  });
});

/* ------------------------------------------------------------------------------------------ */

describe('the tool endpoint Claude Code calls', () => {
  const hub = () => {
    const h = new McpHub();
    h.base = 'http://127.0.0.1:1';
    const reg = h.register([{ name: 'echo', description: 'Echoes', inputSchema: { type: 'object' }, call: (i) => ({ text: `got ${JSON.stringify(i)}` }) }, { name: 'boom', description: '', inputSchema: {}, call: () => { throw new Error('exploded'); } }]);
    const [, , , , id, secret] = reg.url.split('/');
    return { h, id, secret, reg };
  };

  it('answers the handshake, lists the tools and runs one', async () => {
    const { h, id, secret } = hub();
    const init = await h.handle(id, secret, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
    assert.equal((init.body as any).result.protocolVersion, '2025-06-18');
    const list = await h.handle(id, secret, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.deepEqual((list.body as any).result.tools.map((t: { name: string }) => t.name), ['echo', 'boom']);
    const call = await h.handle(id, secret, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'echo', arguments: { a: 1 } } });
    assert.equal((call.body as any).result.content[0].text, 'got {"a":1}');
    assert.equal((await h.handle(id, secret, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  });

  it('refuses a wrong secret, an ended run and an unknown tool, and reports a tool that fails', async () => {
    const { h, id, secret, reg } = hub();
    assert.equal((await h.handle(id, 'wrong', { jsonrpc: '2.0', id: 1, method: 'ping' })).status, 404);
    const missing = await h.handle(id, secret, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'nope' } });
    assert.equal((missing.body as any).error.code, -32602);
    const boom = await h.handle(id, secret, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'boom' } });
    assert.equal((boom.body as any).result.isError, true);
    reg.dispose();
    assert.equal((await h.handle(id, secret, { jsonrpc: '2.0', id: 1, method: 'ping' })).status, 404, 'it stops working when the run ends');
  });
});

/* ------------------------------------------------------------------------------------------ */

describe('the assistant through Claude Code, end to end with a stand-in for the command', () => {
  let base = '';
  let close: () => void;
  let hub: McpHub;
  let logFile = '';
  let signedIn = true;
  const TOKEN = 'cc-token';

  const call = (url: string, init: RequestInit = {}) => fetch(base + url, { ...init, headers: { 'content-type': 'application/json', 'x-launchpad-token': TOKEN } });
  const post = (url: string, body: unknown = {}) => call(url, { method: 'POST', body: JSON.stringify(body) });
  const events = async (res: Response) =>
    (await res.text())
      .split('\n\n')
      .filter((c) => c.startsWith('data: '))
      .map((c) => JSON.parse(c.slice(6)));
  const logged = () => fs.readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));

  before(async () => {
    process.env['FAKE_CLAUDE_LOG'] = logFile = path.join(tempDir('lp-cc-log-'), 'calls.jsonl');
    const knowledge = new Knowledge(SKILL_DIR);
    const guard = new Guard(knowledge);
    const settings = new SettingsStore(tempDir(), {}); // no API key at all
    const skills = new SkillStore({ bundledDirs: [SKILL_DIR, AUTH_SKILL_DIR], userDir: tempDir('lp-skills-') });
    const createClient = () => fakeClient([]).client;
    const caller = new ModelCaller(createClient, settings);
    const agent = new Agent({ knowledge, guard, settings, createClient });
    const planner = new Planner({ caller, skills });
    hub = new McpHub();
    const runner = new ClaudeCodeRunner({ binary: () => process.execPath, leadingArgs: [FAKE], runDir: tempDir('lp-cc-run-') });
    const deps = { runner, hub, model: () => settings.getCcModel() };
    const claude = {
      agent: new ClaudeCodeAgent({ agent, knowledge, ...deps }),
      planner: new ClaudeCodePlanner({ planner, ...deps }),
      guide: makeCodeGuide(deps),
      hub,
      login: async () => {},
      status: async () => ({ found: true, path: 'claude', version: '2.1.322', signedIn, method: 'claude.ai', message: signedIn ? 'Claude Code 2.1.322 is ready.' : 'Claude Code is installed but not signed in.' }),
    };
    const uiDist = tempDir('lp-ui-');
    fs.writeFileSync(path.join(uiDist, 'index.html'), '<html></html>');
    const { app } = createApp({ settings, knowledge, guard, agent, skills, planner, caller, uiDist, token: TOKEN, runner: fakeRunner().run, claude });
    const server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
    hub.base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    close = () => server.close();
  });
  after(() => {
    delete process.env['FAKE_CLAUDE_LOG'];
    close();
  });

  const open = async () => (await (await post('/api/sessions', { path: makeProject() })).json()).sessionId as string;

  it('is ready with no API key, and says so in Settings', async () => {
    const view = await (await call('/api/settings')).json();
    assert.equal(view.hasKey, false);
    assert.equal(view.assistant.ready, true);
    assert.equal(view.assistant.kind, 'claude-code');
    assert.equal(view.claude.signedIn, true);
    assert.equal((await (await call('/api/health')).json()).assistantReady, true);
  });

  it('gives the assistant only Launchpad\'s tools, with no API key, in a private folder, and streams its words', async () => {
    const id = await open();
    const reply = await events(await post(`/api/sessions/${id}/messages`, { text: 'LIST-TOOLS' }));
    const text = reply.filter((e) => e.type === 'text').map((e) => e.delta).join('');
    assert.equal(text, 'ask_questions,propose_spec,propose_files,read_project_file,list_project_files,get_library_docs,get_template');
    assert.deepEqual(reply.at(-1), { type: 'done', waiting: false });
    assert.deepEqual(reply.find((e) => e.type === 'usage'), { type: 'usage', input: 15, output: 5, cacheRead: 2 });
    const run = logged().at(-1);
    assert.equal(run.apiKeyInEnv, false);
    assert.deepEqual(run.args.slice(run.args.indexOf('--tools'), run.args.indexOf('--tools') + 2), ['--tools', ''], 'none of Claude Code\'s own tools');
    assert.ok(run.args.includes('--strict-mcp-config') && run.args.includes('--disable-slash-commands'));
    assert.equal(run.args[run.args.indexOf('--allowedTools') + 1], 'mcp__launchpad');
    assert.ok(!run.args.includes('--model'), 'Claude Code\'s own default model');
    assert.match(run.system, /How your tools are named here/);
    assert.match(run.prompt, /# The developer's project/);
    assert.ok(!run.cwd.includes('lp-proj-'), 'it does not run inside the project');
  });

  it('answers a read-file request itself, from the project', async () => {
    const id = await open();
    const reply = await events(await post(`/api/sessions/${id}/messages`, { text: 'READ-A-FILE' }));
    assert.match(reply.filter((e) => e.type === 'text').map((e) => e.delta).join(''), /I read: \{"name":"demo"/);
  });

  it('shows the questions, ends the run, and carries on in the same conversation with the answer', async () => {
    const id = await open();
    const first = await events(await post(`/api/sessions/${id}/messages`, { text: 'ASK-ME' }));
    const ask = first.find((e) => e.type === 'ask');
    assert.ok(ask);
    assert.equal(ask.questions[0].id, 'Q1');
    assert.deepEqual(first.at(-1), { type: 'done', waiting: true });

    const second = await events(await post(`/api/sessions/${id}/messages`, { answer: { toolUseId: ask.toolUseId, content: '- Q1 (Which one?): B' } }));
    assert.deepEqual(second.at(-1), { type: 'done', waiting: false });
    const runs = logged();
    const last = runs.at(-1);
    assert.equal(last.args[last.args.indexOf('--resume') + 1], 'fake-session-1', 'the same Claude Code conversation');
    assert.match(last.prompt, /Q1 \(Which one\?\): B/);
    assert.ok(!last.prompt.includes('# The developer\'s project'), 'the brief is only sent the first time');
  });

  it('sends a failed check back to the assistant, then shows the fixed proposal with a preview address, and it can be applied', async () => {
    const id = await open();
    const reply = await events(await post(`/api/sessions/${id}/messages`, { text: 'PROPOSE' }));
    const proposal = reply.find((e) => e.type === 'proposal');
    assert.ok(proposal, JSON.stringify(reply.map((e) => e.type)));
    assert.equal(proposal.files[0].content, '<ck-input label="A"></ck-input>', 'the second try, after the checks refused the raw input');
    assert.equal(proposal.previewRoute, '/a');
    assert.deepEqual(proposal.findings.filter((f: { level: string }) => f.level === 'error'), []);
    assert.deepEqual(reply.at(-1), { type: 'done', waiting: true });
    const applied = await (await post(`/api/sessions/${id}/apply`, { toolUseId: proposal.toolUseId, paths: ['src/app/a/a.component.html'] })).json();
    assert.deepEqual(applied.written, ['src/app/a/a.component.html']);
  });

  it('tells the developer plainly when Claude Code is not signed in, and keeps the conversation as it was', async () => {
    const id = await open();
    const reply = await events(await post(`/api/sessions/${id}/messages`, { text: 'NOT-SIGNED-IN' }));
    assert.match(reply.find((e) => e.type === 'error').message, /not signed in/);
    assert.deepEqual(reply.at(-1), { type: 'done', waiting: false });
  });

  it('refuses to start when Claude Code is installed but not signed in', async () => {
    signedIn = false;
    try {
      const id = await open();
      const res = await post(`/api/sessions/${id}/messages`, { text: 'hello' });
      assert.equal(res.status, 400);
      assert.match((await res.json()).error, /not signed in/);
      assert.equal((await (await call('/api/settings')).json()).assistant.ready, false);
    } finally {
      signedIn = true;
    }
  });

  it('sends pictures inside the message, with the real type, and refuses anything that is not a picture', async () => {
    const id = await open();
    const png = Buffer.from(PNG, 'base64');
    const ok = await events(await post(`/api/sessions/${id}/messages`, { text: 'Make it look like this', images: [{ data: PNG }] }));
    const said = ok.filter((e) => e.type === 'text').map((e) => e.delta).join('');
    assert.ok(said.includes(`I see 1 picture(s): image/png:${PNG.length}`), said);
    assert.match(said, /Make it look like this/);
    const run = logged().at(-1);
    assert.ok(run.args.includes('--input-format') && run.args.includes('stream-json'));
    assert.equal(run.pictures.length, 1);
    assert.ok(!run.args.includes('--add-dir'), 'no folder is given to Claude Code for the picture');
    void png;

    const bad = await post(`/api/sessions/${id}/messages`, { text: 'x', images: [{ data: Buffer.from('<svg onload=alert(1)>').toString('base64') }] });
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /not a PNG, JPEG, GIF or WebP/);
    const many = await post(`/api/sessions/${id}/messages`, { text: 'x', images: Array.from({ length: 5 }, () => ({ data: PNG })) });
    assert.equal(many.status, 400);

    const onlyPicture = await events(await post(`/api/sessions/${id}/messages`, { images: [{ data: PNG }] }));
    assert.match(onlyPicture.filter((e) => e.type === 'text').map((e) => e.delta).join(''), /Please look at the attached picture/);
  });

  it('shows one set of questions even when the assistant asks twice in a turn', async () => {
    const id = await open();
    const first = await events(await post(`/api/sessions/${id}/messages`, { text: 'ASK-TWICE' }));
    assert.equal(first.filter((e) => e.type === 'ask').length, 1);
    const plan = await (await post('/api/plans')).json();
    const reply = await events(await post(`/api/plans/${plan.sessionId}/messages`, { text: 'ASK-TWICE' }));
    assert.equal(reply.filter((e) => e.type === 'ask').length, 1);
  });

  it('plans a new project through Claude Code, with the list of libraries from Launchpad', async () => {
    const { sessionId } = await (await post('/api/plans')).json();
    const reply = await events(await post(`/api/plans/${sessionId}/messages`, { text: 'PLAN-ME' }));
    assert.ok(reply.some((e) => e.type === 'ask'));
    assert.match(reply.filter((e) => e.type === 'text').map((e) => e.delta).join(''), /id "corekit"/);
  });

  it('writes a skill guide through Claude Code, with nothing kept as a conversation', async () => {
    const guide = await events(await post('/api/skills/draft', { source: { type: 'project', path: makeProject({ 'src/app/app.routes.ts': '', 'src/app/a/a.ts': "@Component({ selector: 'app-a', templateUrl: './a.html' })\nexport class A {}", 'src/app/a/a.html': '<h1>GUIDE-ME</h1>' }) }, useAi: true }));
    const draft = guide.find((e) => e.type === 'draft').draft;
    assert.equal(draft.aiUsed, true);
    assert.match(draft.guide, /Use x-button/);
    const run = logged().at(-1);
    assert.ok(run.args.includes('--no-session-persistence'));
    assert.ok(!run.args.includes('--resume'));
  });

  it('passes the model chosen in Settings to Claude Code', async () => {
    await call('/api/settings', { method: 'PUT', body: JSON.stringify({ ccModel: 'sonnet' }) });
    const id = await open();
    await events(await post(`/api/sessions/${id}/messages`, { text: 'hello' }));
    const run = logged().at(-1);
    assert.equal(run.args[run.args.indexOf('--model') + 1], 'sonnet');
    assert.equal((await post('/api/settings', {})).status, 404);
    const bad = await call('/api/settings', { method: 'PUT', body: JSON.stringify({ ccModel: 'x; rm -rf /' }) });
    assert.equal(bad.status, 400, 'only a plain model name is accepted');
    await call('/api/settings', { method: 'PUT', body: JSON.stringify({ ccModel: '' }) });
  });

  it('does not accept a call to the tool endpoint without the run\'s secret', async () => {
    const res = await fetch(`${base}/mcp/abc/def`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
    assert.equal(res.status, 404);
  });
});
