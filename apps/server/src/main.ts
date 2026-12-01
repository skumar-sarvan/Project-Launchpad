import path from 'node:path';
import { spawn } from 'node:child_process';
import Anthropic from '@anthropic-ai/sdk';
import { Agent } from './agent.ts';
import { createApp } from './app.ts';
import { AUTH_SKILL_DIR, GRID_SKILL_DIR, HOST, PORT, SKILL_DIR, UI_DIST, USER_DIR, VERSION } from './config.ts';
import { DevServers } from './devserver.ts';
import { ClaudeCodeAgent, ClaudeCodePlanner, makeCodeGuide } from './claude-agent.ts';
import type { SetupEvent } from './scaffold.ts';
import { signInClaude, ClaudeCodeRunner, claudeInfo, findClaude, type ClaudeInfo } from './claudecode.ts';
import { Guard } from './guard.ts';
import { McpHub } from './mcp.ts';
import { Knowledge } from './knowledge.ts';
import { ModelCaller, type ClientLike } from './modelcall.ts';
import { Planner } from './planner.ts';
import { SkillStore } from './skills.ts';
import { realRunner } from './runner.ts';
import { SettingsStore } from './secrets.ts';

export interface StartOptions {
  port?: number;
  open?: boolean;
}

/** Starts Launchpad on this computer only. Returns the address to open. */
export async function start(options: StartOptions = {}): Promise<{ url: string; close: () => Promise<void> }> {
  const knowledge = new Knowledge(SKILL_DIR);
  const missing = knowledge.check();
  if (missing.length) {
    throw new Error(`The skill folder is incomplete (${SKILL_DIR}). Missing: ${missing.join(', ')}`);
  }
  const settings = new SettingsStore();
  const guard = new Guard(knowledge);
  const createClient = (apiKey: string | undefined) => (apiKey ? new Anthropic({ apiKey }) : new Anthropic()) as unknown as ClientLike;
  const agent = new Agent({ knowledge, guard, settings, createClient });
  // Skills: CoreKit is built in. Others are taught, and kept in the developer's own folder.
  const skills = new SkillStore({ bundledDirs: [SKILL_DIR, AUTH_SKILL_DIR, GRID_SKILL_DIR], userDir: USER_DIR });
  const caller = new ModelCaller(createClient, settings);
  const planner = new Planner({ caller, skills });
  // The assistant through Claude Code: the developer's own sign-in, no API key. Its status is asked for at most every 20 seconds.
  const hub = new McpHub();
  const runner = new ClaudeCodeRunner({ binary: () => findClaude(), runDir: path.join(USER_DIR, 'claude-run') });
  const codeDeps = { runner, hub, model: () => settings.getCcModel() };
  let cached: { at: number; info: ClaudeInfo } | null = null;
  const claude = {
    agent: new ClaudeCodeAgent({ agent, knowledge, ...codeDeps }),
    planner: new ClaudeCodePlanner({ planner, ...codeDeps }),
    guide: makeCodeGuide(codeDeps),
    hub,
    status: async (force = false) => {
      if (!force && cached && Date.now() - cached.at < 20_000) return cached.info;
      const info = await claudeInfo(findClaude());
      cached = { at: Date.now(), info };
      return info;
    },
    login: (emit: (e: SetupEvent) => void, signal: AbortSignal) => signInClaude({ binary: findClaude(), check: () => claude.status(true), emit, signal }),
  };
  const preview = new DevServers({ run: realRunner });
  const { app } = createApp({ settings, knowledge, guard, agent, skills, planner, caller, uiDist: UI_DIST, runner: realRunner, preview, claude });
  // A preview server must not outlive Launchpad.
  process.once('exit', () => preview.stopAll());
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => process.exit(0));

  const port = options.port ?? PORT;
  const server = await new Promise<import('node:http').Server>((resolve, reject) => {
    const s = app.listen(port, HOST, () => resolve(s));
    s.once('error', (e: NodeJS.ErrnoException) => {
      reject(e.code === 'EADDRINUSE' ? new Error(`Port ${port} is already in use. Is Launchpad already running? Use --port to choose another.`) : e);
    });
  });
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  hub.base = `http://127.0.0.1:${actualPort}`;
  const url = `http://localhost:${actualPort}/`;

  console.log(`Launchpad ${VERSION} is running at ${url}`);
  console.log('It only accepts requests from this computer. Press Ctrl+C to stop.');
  const s = settings.publicSettings();
  void claude.status(true).then((info) => console.log(info.found ? `Claude Code: ${info.message}` : 'Claude Code was not found. Install the Claude Code extension in VS Code, sign in, then open Settings in Launchpad.'));
  if (options.open) openBrowser(url);

  return {
    url,
    close: () =>
      new Promise((resolve) => {
        preview.stopAll();
        server.close(() => resolve());
      }),
  };
}

function openBrowser(url: string): void {
  const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try {
    spawn(cmd[0] as string, cmd[1] as string[], { stdio: 'ignore', detached: true }).unref();
  } catch {
    /* the address is printed anyway */
  }
}
