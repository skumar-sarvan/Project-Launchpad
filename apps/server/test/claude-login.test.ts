import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { type ClaudeInfo, signInClaude } from '../src/claudecode.ts';
import type { SetupEvent } from '../src/scaffold.ts';

const info = (signedIn: boolean | null): ClaudeInfo => ({ found: true, path: 'claude', version: '2.1.322', signedIn, method: 'claude.ai', message: signedIn ? 'Claude Code 2.1.322 is ready.' : 'Not signed in.' });

async function run(binary: string | null, exec: (args: string[]) => Promise<number | null>, check: ClaudeInfo) {
  const events: SetupEvent[] = [];
  const calls: string[][] = [];
  await signInClaude({
    binary,
    check: async () => check,
    emit: (e) => events.push(e),
    exec: async (_b, args, onLog) => {
      calls.push(args);
      onLog('Opening browser to sign in…');
      return exec(args);
    },
  });
  return { events, calls };
}

describe('signing in to Claude Code', () => {
  it('runs only the fixed command, then checks, and reports done', async () => {
    const { events, calls } = await run('claude', async () => 0, info(true));
    assert.deepEqual(calls, [['auth', 'login']]);
    const last = events.at(-1)!;
    assert.equal(last.type, 'done');
    assert.ok(events.some((e) => e.type === 'step' && e.id === 'login' && e.state === 'done'));
    assert.ok(events.some((e) => e.type === 'step' && e.id === 'check' && e.state === 'done'));
    assert.ok(events.some((e) => e.type === 'log' && /Opening browser/.test(e.text)), 'what Claude Code printed is passed on');
  });

  it('says so when Claude Code is not installed, and does not run anything', async () => {
    const { events, calls } = await run(null, async () => 0, info(true));
    assert.equal(calls.length, 0);
    const failed = events.at(-1)!;
    assert.equal(failed.type, 'failed');
    if (failed.type === 'failed') {
      assert.match(failed.title, /not installed/);
      assert.match(failed.fix, /npm install -g @anthropic-ai\/claude-code/);
    }
  });

  it('explains a sign-in that stopped, and one that could not start', async () => {
    for (const [code, expected] of [[1, /stopped before/], [null, /could not be started/]] as const) {
      const { events } = await run('claude', async () => code, info(true));
      const failed = events.at(-1)!;
      assert.equal(failed.type, 'failed');
      if (failed.type === 'failed') {
        assert.match(failed.message, expected);
        assert.equal(failed.canRetry, true);
      }
    }
  });

  it('does not call it done when Claude Code still says it is not signed in', async () => {
    const { events } = await run('claude', async () => 0, info(false));
    const failed = events.at(-1)!;
    assert.equal(failed.type, 'failed');
    if (failed.type === 'failed') assert.match(failed.title, /Not signed in/);
  });

  it('counts a Claude Code that cannot report its state as signed in once the command finished', async () => {
    const { events } = await run('claude', async () => 0, info(null));
    assert.equal(events.at(-1)!.type, 'done');
  });
});
