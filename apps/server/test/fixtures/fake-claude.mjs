// A stand-in for the `claude` command, for tests. It reads the prompt from standard input, calls Launchpad's MCP
// endpoint the way Claude Code does, and prints stream-json lines. The prompt says what to do.
import fs from 'node:fs';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};

let prompt = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) prompt += chunk;
// Pictures arrive as one structured message instead of plain text.
let pictures = [];
if (flag('--input-format') === 'stream-json') {
  const parts = JSON.parse(prompt.trim().split('\n')[0]).message.content;
  pictures = parts.filter((p) => p.type === 'image').map((p) => p.source.media_type + ':' + p.source.data.length);
  prompt = parts.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
}

const log = process.env.FAKE_CLAUDE_LOG;
if (log) {
  fs.appendFileSync(log, JSON.stringify({ args, prompt, pictures, apiKeyInEnv: !!process.env.ANTHROPIC_API_KEY, system: fs.readFileSync(flag('--system-prompt-file'), 'utf8').slice(0, 600), cwd: process.cwd() }) + '\n');
}

const url = JSON.parse(fs.readFileSync(flag('--mcp-config'), 'utf8')).mcpServers.launchpad.url;
let id = 0;
const rpc = async (method, params) => {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
  return res.json();
};
const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const session = flag('--resume') ?? 'fake-session-1';
const say = (t) => out({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } });
const done = () => out({ type: 'result', subtype: 'success', is_error: false, result: 'ok', session_id: session, usage: { input_tokens: 10, cache_creation_input_tokens: 5, output_tokens: 5, cache_read_input_tokens: 2 } });
const call = async (name, input) => (await rpc('tools/call', { name, arguments: input })).result;

out({ type: 'system', subtype: 'init', session_id: session });
await rpc('initialize', { protocolVersion: '2025-03-26' });
const listed = await rpc('tools/list');

if (prompt.includes('NOT-SIGNED-IN')) {
  out({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in. Please run /login', session_id: session, usage: {} });
  process.exit(1);
}
if (prompt.includes('LIST-TOOLS')) {
  say(listed.result.tools.map((t) => t.name).join(','));
  done();
} else if (prompt.includes('READ-A-FILE')) {
  const r = await call('read_project_file', { path: 'package.json' });
  say(`I read: ${r.content[0].text.slice(0, 40)}`);
  done();
} else if (prompt.includes('ASK-ME')) {
  say('Let me ask. ');
  const r = await call('ask_questions', { questions: [{ id: 'Q1', question: 'Which one?', options: ['A', 'B'], default: 'A' }] });
  say(r.content[0].text);
  done();
} else if (prompt.includes('ASK-TWICE')) {
  // A model that asks the same thing twice in one turn.
  const q = { questions: [{ id: 'Q1', question: 'Which one?', options: ['A', 'B'], default: 'A' }] };
  await call('ask_questions', q);
  const r = await call('ask_questions', q);
  say(r.content[0].text);
  done();
} else if (prompt.includes('PROPOSE')) {
  // The first attempt has a raw <input>, which the checks refuse. A real assistant would fix it, so this one does.
  let r = await call('propose_files', { summary: 'A page', files: [{ path: 'src/app/a/a.component.html', content: '<input>' }], previewRoute: '/a' });
  if (r.isError) r = await call('propose_files', { summary: 'A page', files: [{ path: 'src/app/a/a.component.html', content: '<ck-input label="A"></ck-input>' }], previewRoute: '/a' });
  say(r.content[0].text);
  done();
} else if (prompt.includes('PLAN-ME')) {
  const skills = await call('list_skills', {});
  say(skills.content[0].text.slice(0, 30));
  const r = await call('ask_questions', { questions: [{ id: 'P1', question: 'Sign in?', options: ['Yes', 'No'], default: 'Yes' }] });
  say(r.content[0].text);
  done();
} else if (prompt.includes('GUIDE-ME')) {
  await call('save_skill_guide', { summary: 'A guide.', selectionGuide: '| I need | Use |\n| --- | --- |\n| A button | x-button |', conventions: 'Import it.', fieldMapping: '', rules: ['Use x-button.'], gaps: [] });
  say('saved');
  done();
} else if (pictures.length) {
  say('I see ' + pictures.length + ' picture(s): ' + pictures.join(',') + ' | words: ' + prompt.slice(-60));
  done();
} else {
  say('A plain answer.');
  done();
}
