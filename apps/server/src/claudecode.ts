import { userMessageWithImages, type ImageInput } from './images.ts';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SetupEvent } from './scaffold.ts';
import { killTree } from './runner.ts';
import { compareVersions } from './skillupdates.ts';

/**
 * Runs the assistant through Claude Code, the developer's own installation and sign-in (for example the one from the VS Code
 * extension), instead of an API key. Launchpad never sees the sign-in. Claude Code is started with none of its own tools
 * (it cannot write files or run commands) and only the tools Launchpad offers through a local MCP endpoint.
 */

/* ------------------------------------------------------------------------------------------------ */
/* Finding Claude Code */

function lookupOnPath(platform: NodeJS.Platform): string | null {
  try {
    const r = spawnSync(platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
    if (r.status !== 0) return null;
    const first = r.stdout.split(/\r?\n/).map((l) => l.trim()).find((l) => l && fs.existsSync(l));
    return first ?? null;
  } catch {
    return null;
  }
}

const versionOf = (folder: string) => /claude-code-(\d+\.\d+\.\d+)/.exec(folder)?.[1] ?? '0.0.0';

/**
 * Where Claude Code is on this computer: an override, the PATH, the usual install places, then the editor extensions
 * (VS Code, Cursor and others carry their own copy, newest first). Null when it cannot be found.
 */
export function findClaude(o: { env?: NodeJS.ProcessEnv; home?: string; platform?: NodeJS.Platform; lookup?: () => string | null } = {}): string | null {
  const env = o.env ?? process.env;
  const home = o.home ?? os.homedir();
  const platform = o.platform ?? process.platform;
  const exe = platform === 'win32' ? 'claude.exe' : 'claude';

  const override = env['LAUNCHPAD_CLAUDE']?.trim();
  if (override && fs.existsSync(override)) return override;

  const onPath = (o.lookup ?? (() => lookupOnPath(platform)))();
  if (onPath) return onPath;

  for (const c of [path.join(home, '.local', 'bin', exe), path.join(home, '.claude', 'local', exe)]) if (fs.existsSync(c)) return c;

  for (const editor of ['.vscode', '.vscode-insiders', '.cursor', '.windsurf', '.vscode-oss']) {
    const dir = path.join(home, editor, 'extensions');
    let names: string[];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    const found = names
      .filter((n) => n.startsWith('anthropic.claude-code-'))
      .map((n) => ({ n, file: path.join(dir, n, 'resources', 'native-binary', exe) }))
      .filter((x) => fs.existsSync(x.file))
      .sort((a, b) => compareVersions(versionOf(b.n), versionOf(a.n)));
    if (found.length) return found[0].file;
  }
  return null;
}

export interface ClaudeInfo {
  found: boolean;
  path: string | null;
  version: string | null;
  /** True or false when Claude Code says; null when it could not be asked. */
  signedIn: boolean | null;
  method: string | null;
  /** What to tell the developer, in plain words. */
  message: string;
}

export type QuickExec = (binary: string, args: string[]) => Promise<{ code: number | null; out: string }>;

const needsShell = (binary: string) => /\.(cmd|bat)$/i.test(binary);

export const quickExec: QuickExec = (binary, args) =>
  new Promise((resolve) => {
    let out = '';
    try {
      const child = spawn(binary, args, { shell: needsShell(binary), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: cleanEnv() });
      const timer = setTimeout(() => killTree(child.pid), 15_000);
      child.stdout?.on('data', (d: Buffer) => (out += d.toString('utf8')));
      child.stderr?.on('data', (d: Buffer) => (out += d.toString('utf8')));
      child.on('error', () => {
        clearTimeout(timer);
        resolve({ code: null, out });
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ code, out });
      });
    } catch {
      resolve({ code: null, out });
    }
  });

/** What is installed and whether it is signed in. Asks Claude Code itself (no request to Claude is made, so no usage is spent). */
export async function claudeInfo(binary: string | null, exec: QuickExec = quickExec): Promise<ClaudeInfo> {
  if (!binary) {
    return {
      found: false,
      path: null,
      version: null,
      signedIn: null,
      method: null,
      message: 'Claude Code was not found on this computer. Install the Claude Code extension in VS Code (or the claude command), sign in, then press Check again.',
    };
  }
  const v = await exec(binary, ['--version']);
  const version = v.code === 0 ? (/(\d+\.\d+\.\d+)/.exec(v.out)?.[1] ?? null) : null;
  if (v.code !== 0) {
    return { found: true, path: binary, version: null, signedIn: null, method: null, message: 'Claude Code was found but would not start. Open a terminal, run claude, and see what it says.' };
  }
  const a = await exec(binary, ['auth', 'status']);
  let signedIn: boolean | null = null;
  let method: string | null = null;
  try {
    const parsed = JSON.parse(a.out.slice(a.out.indexOf('{'))) as { loggedIn?: boolean; authMethod?: string };
    if (typeof parsed.loggedIn === 'boolean') signedIn = parsed.loggedIn;
    method = parsed.authMethod ?? null;
  } catch {
    /* an older Claude Code with no status command: assume it is usable, and say so if it is not when it is used */
  }
  const message =
    signedIn === false
      ? 'Claude Code is installed but not signed in. Open a terminal, run claude, sign in, then press Check again.'
      : signedIn === true
        ? `Claude Code ${version ?? ''} is ready${method ? ` (signed in with ${method})` : ''}.`
        : `Claude Code ${version ?? ''} was found. Launchpad could not check whether it is signed in.`;
  return { found: true, path: binary, version, signedIn, method, message: message.replace('  ', ' ') };
}

/** Runs one fixed Claude Code command and passes what it prints on. Returns its exit code, or null if it could not run. */
export type LoginExec = (binary: string, args: string[], onLog: (text: string) => void, signal?: AbortSignal) => Promise<number | null>;

const ANSI = new RegExp(String.fromCharCode(27) + '\\[[0-9;]*[A-Za-z]', 'g');
const LOGIN_TIMEOUT_MS = 5 * 60_000;

export const loginExec: LoginExec = (binary, args, onLog, signal) =>
  new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(binary, args, { shell: needsShell(binary), windowsHide: false, stdio: ['ignore', 'pipe', 'pipe'], env: cleanEnv() });
    } catch {
      resolve(null);
      return;
    }
    const timer = setTimeout(() => killTree(child.pid), LOGIN_TIMEOUT_MS);
    const stop = () => killTree(child.pid);
    signal?.addEventListener('abort', stop, { once: true });
    const pass = (d: Buffer) => {
      for (const line of d.toString('utf8').replace(ANSI, '').split(/\r?\n/)) if (line.trim()) onLog(line.trim());
    };
    child.stdout?.on('data', pass);
    child.stderr?.on('data', pass);
    child.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      resolve(code);
    });
  });

/**
 * Signs the developer in to Claude Code, with Claude Code's own command (`claude auth login`). It opens the normal sign-in in
 * the browser. Launchpad only runs that command and then asks whether it worked: it never sees, copies or stores the
 * sign-in. The same fixed command every time, and nothing from the browser goes into it.
 */
export async function signInClaude(o: {
  binary: string | null;
  check: () => Promise<ClaudeInfo>;
  emit: (e: SetupEvent) => void;
  signal?: AbortSignal;
  exec?: LoginExec;
}): Promise<void> {
  const fail = (title: string, message: string, fix: string, canRetry: boolean) =>
    o.emit({ type: 'failed', step: 'login', title, message, fix, canRetry, root: null, log: '' });
  if (!o.binary) {
    o.emit({ type: 'step', id: 'login', label: 'Signing in to Claude', state: 'failed' });
    return fail('Claude Code is not installed', 'Launchpad could not find Claude Code on this computer.', 'Install Claude Code (the Claude Code extension in VS Code, or npm install -g @anthropic-ai/claude-code), then press Check again.', false);
  }
  o.emit({ type: 'step', id: 'login', label: 'Signing in to Claude', state: 'running' });
  o.emit({ type: 'log', text: 'A browser window opens. Sign in there with your Claude account, then come back here.' });
  const code = await (o.exec ?? loginExec)(o.binary, ['auth', 'login'], (text) => o.emit({ type: 'log', text }), o.signal);
  if (o.signal?.aborted) return;
  if (code !== 0) {
    o.emit({ type: 'step', id: 'login', label: 'Signing in to Claude', state: 'failed' });
    return fail('The sign-in did not finish', code === null ? 'Claude Code could not be started.' : 'Claude Code stopped before you were signed in.', 'Try again. If it keeps failing, open a terminal, run claude, and sign in there.', true);
  }
  o.emit({ type: 'step', id: 'login', label: 'Signing in to Claude', state: 'done' });
  o.emit({ type: 'step', id: 'check', label: 'Checking the sign-in worked', state: 'running' });
  const info = await o.check();
  if (info.signedIn === false) {
    o.emit({ type: 'step', id: 'check', label: 'Checking the sign-in worked', state: 'failed' });
    return fail('Not signed in yet', 'Claude Code finished, but it still says it is not signed in.', 'Try again, and finish the sign-in in the browser window.', true);
  }
  o.emit({ type: 'step', id: 'check', label: 'Checking the sign-in worked', state: 'done' });
  o.emit({ type: 'done', root: '', notes: [info.message], warnings: [] });
}

/** The environment Claude Code is started with. Any API key is removed, so it uses the developer's sign-in and never an API balance. */
export function cleanEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra, NO_COLOR: '1', FORCE_COLOR: '0' };
  delete env['ANTHROPIC_API_KEY'];
  delete env['ANTHROPIC_AUTH_TOKEN'];
  delete env['CLAUDE_CODE_USE_BEDROCK'];
  delete env['CLAUDE_CODE_USE_VERTEX'];
  return env;
}

/* ------------------------------------------------------------------------------------------------ */
/* Reading what Claude Code prints (stream-json, one JSON object per line) */

export type CcEvent =
  | { type: 'session'; id: string }
  | { type: 'text'; delta: string }
  | { type: 'result'; isError: boolean; subtype: string; text: string; sessionId: string | null; usage: { input: number; output: number; cacheRead: number } };

export function parseStreamLine(line: string): CcEvent | null {
  let o: any;
  try {
    o = JSON.parse(line);
  } catch {
    return null;
  }
  if (o?.type === 'system' && o.subtype === 'init' && typeof o.session_id === 'string') return { type: 'session', id: o.session_id };
  if (o?.type === 'stream_event' && o.event?.type === 'content_block_delta' && o.event.delta?.type === 'text_delta' && typeof o.event.delta.text === 'string') {
    return { type: 'text', delta: o.event.delta.text };
  }
  if (o?.type === 'result') {
    const u = o.usage ?? {};
    return {
      type: 'result',
      isError: o.is_error === true || (typeof o.subtype === 'string' && o.subtype !== 'success'),
      subtype: String(o.subtype ?? ''),
      text: typeof o.result === 'string' ? o.result : '',
      sessionId: typeof o.session_id === 'string' ? o.session_id : null,
      usage: { input: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0 },
    };
  }
  return null;
}

/* ------------------------------------------------------------------------------------------------ */
/* Running it */

export interface ClaudeRunOptions {
  /** The assistant's instructions. */
  system: string;
  /** What the developer said (sent on standard input, so its size does not matter). */
  prompt: string;
  /** Pictures that go with the prompt. They are sent inside the message, never as files. */
  images?: ImageInput[];
  /** Carry on an earlier Claude Code conversation. */
  resume?: string | null;
  /** The local MCP address that offers Launchpad's tools. */
  mcpUrl: string;
  /** Claude Code's own model name or alias. Empty uses Claude Code's default. */
  model?: string;
  /** Keep the conversation so it can be resumed. Off for one-off jobs. */
  persist?: boolean;
  signal?: AbortSignal;
  onText?: (delta: string) => void;
  onSession?: (id: string) => void;
}

export interface ClaudeRunSummary {
  sessionId: string | null;
  result: string;
  isError: boolean;
  subtype: string;
  usage: { input: number; output: number; cacheRead: number };
  code: number | null;
  /** The last part of what Claude Code printed on its error channel. */
  stderr: string;
  /** Launchpad ended it on purpose (the assistant had handed the turn to the developer). */
  aborted: boolean;
  /** Claude Code could not be started at all. */
  startFailed: boolean;
}

export interface RunnerConfig {
  binary: () => string | null;
  /** A private empty folder Claude Code runs in, so it never reads the project or its CLAUDE.md. */
  runDir: string;
  /** Arguments that go before Claude Code's own (a test runs a script with node). */
  leadingArgs?: string[];
}

const MAX_TURNS = 60;

export class ClaudeCodeRunner {
  private readonly cfg: RunnerConfig;
  constructor(cfg: RunnerConfig) {
    this.cfg = cfg;
  }

  available(): boolean {
    return !!this.cfg.binary();
  }

  async run(o: ClaudeRunOptions): Promise<ClaudeRunSummary> {
    const binary = this.cfg.binary();
    const summary: ClaudeRunSummary = { sessionId: o.resume ?? null, result: '', isError: false, subtype: '', usage: { input: 0, output: 0, cacheRead: 0 }, code: null, stderr: '', aborted: false, startFailed: false };
    if (!binary) {
      summary.startFailed = true;
      summary.isError = true;
      summary.stderr = 'Claude Code was not found.';
      return summary;
    }
    const work = path.join(this.cfg.runDir, 'tmp');
    fs.mkdirSync(work, { recursive: true });
    const id = crypto.randomBytes(6).toString('hex');
    const systemFile = path.join(work, `system-${id}.md`);
    const mcpFile = path.join(work, `mcp-${id}.json`);
    fs.writeFileSync(systemFile, o.system, 'utf8');
    fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { launchpad: { type: 'http', url: o.mcpUrl } } }), 'utf8');

    const args = [
      ...(this.cfg.leadingArgs ?? []),
      '-p',
      // Pictures can only be sent as a structured message. Plain text stays the way it was.
      ...(o.images?.length ? ['--input-format', 'stream-json'] : []),
      '--output-format', 'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--tools', '',
      '--strict-mcp-config',
      '--mcp-config', mcpFile,
      '--allowedTools', 'mcp__launchpad',
      '--system-prompt-file', systemFile,
      '--setting-sources', 'local',
      '--disable-slash-commands',
      '--max-turns', String(MAX_TURNS),
      ...(o.persist === false ? ['--no-session-persistence'] : []),
      ...(o.resume ? ['--resume', o.resume] : []),
      ...(o.model ? ['--model', o.model] : []),
    ];

    try {
      await new Promise<void>((resolve) => {
        const child = spawn(binary, args, {
          cwd: this.cfg.runDir,
          shell: needsShell(binary),
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: cleanEnv({ MCP_TIMEOUT: '30000' }),
        });
        let buffer = '';
        const take = (line: string) => {
          const e = parseStreamLine(line);
          if (!e) return;
          if (e.type === 'session') {
            summary.sessionId = e.id;
            o.onSession?.(e.id);
          } else if (e.type === 'text') o.onText?.(e.delta);
          else {
            summary.isError = e.isError;
            summary.subtype = e.subtype;
            summary.result = e.text;
            summary.usage = e.usage;
            if (e.sessionId) summary.sessionId = e.sessionId;
          }
        };
        child.stdout?.on('data', (d: Buffer) => {
          buffer += d.toString('utf8');
          let i: number;
          while ((i = buffer.indexOf('\n')) >= 0) {
            take(buffer.slice(0, i).trim());
            buffer = buffer.slice(i + 1);
          }
        });
        child.stderr?.on('data', (d: Buffer) => (summary.stderr = (summary.stderr + d.toString('utf8')).slice(-4000)));
        const stop = () => {
          summary.aborted = true;
          killTree(child.pid);
        };
        o.signal?.addEventListener('abort', stop, { once: true });
        if (o.signal?.aborted) stop();
        child.on('error', (e) => {
          summary.startFailed = true;
          summary.isError = true;
          summary.stderr = e.message;
          resolve();
        });
        child.on('close', (code) => {
          if (buffer.trim()) take(buffer.trim());
          summary.code = code;
          o.signal?.removeEventListener('abort', stop);
          resolve();
        });
        child.stdin?.on('error', () => undefined);
        child.stdin?.end(o.images?.length ? `${JSON.stringify(userMessageWithImages(o.prompt, o.images))}\n` : o.prompt, 'utf8');
      });
    } finally {
      fs.rmSync(systemFile, { force: true });
      fs.rmSync(mcpFile, { force: true });
    }
    if (!summary.aborted && summary.code !== 0 && !summary.isError && !summary.result) summary.isError = true;
    return summary;
  }
}

/** Plain words for a Claude Code run that did not work. Null when it worked. */
export function explainClaudeRun(s: ClaudeRunSummary): string | null {
  if (s.aborted && !s.isError) return null;
  if (!s.isError) return null;
  const text = `${s.result}\n${s.stderr}`;
  if (s.startFailed) return 'Claude Code could not be started. Check that it is installed (Settings shows where Launchpad looked).';
  if (/not logged in|please run \/login|invalid api key|authentication|oauth|401/i.test(text)) return 'Claude Code is not signed in. Open a terminal, run claude, sign in, then try again.';
  if (/usage limit|rate limit|limit reached|too many requests|429|overloaded/i.test(text)) return `Your Claude plan has hit a usage limit for now. ${s.result.trim() ? `Claude Code said: ${s.result.trim().slice(0, 240)}` : 'Wait until it resets, or use a different plan.'}`;
  if (/no conversation found|session.*not found/i.test(text)) return 'Claude Code no longer has this conversation. Press Start over and describe what you need again.';
  const said = (s.result || s.stderr).trim().slice(0, 300);
  return said ? `Claude Code stopped with an error: ${said}` : 'Claude Code stopped without an answer. Try again.';
}
