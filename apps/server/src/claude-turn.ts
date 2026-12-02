import type { ImageInput } from './images.ts';
import { type ClaudeCodeRunner, type ClaudeRunSummary, explainClaudeRun } from './claudecode.ts';
import type { McpHub, McpResult, McpTool } from './mcp.ts';

/**
 * One developer turn, run through Claude Code. The assistant works with Launchpad's tools. When it calls one that
 * hands the turn to the developer (ask questions, show the spec, propose files) Launchpad shows it on the page and the
 * run is ended; the developer's answer starts the next run, which continues the same Claude Code conversation.
 */

/** A tool the assistant may call. "surfaced" means it was shown to the developer and the turn is over. */
export interface TurnTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handle(input: unknown): McpResult | 'surfaced' | Promise<McpResult | 'surfaced'>;
}

export const STOP_AFTER_SURFACING = 'This has been shown to the developer. Stop now: write nothing more, and wait for their answer.';

/** How long Claude Code is given to stop by itself after handing over, before Launchpad ends it. */
const GRACE_MS = 20_000;

/** The note added to the assistant's instructions when it runs through Claude Code, so tool names and limits are clear. */
export const CLAUDE_CODE_NOTE = `# How your tools are named here

You are running through Claude Code, but you are not a coding agent in this conversation. Your tools come from an MCP server called "launchpad", so their full names start with mcp__launchpad__ (for example mcp__launchpad__ask_questions, mcp__launchpad__read_project_file). Wherever these instructions name a tool, call that one. You have no other tools: you cannot run commands, search the web or write files. Files are written only through propose_files, after the developer approves them.

After you call ask_questions, propose_spec, propose_files or propose_plan, stop at once and write nothing more. The developer's answer arrives as the next message.

Write your summary of a change before you call propose_files, and write it about the page, not about the change's status. The developer reads it after the files are applied, so never write "proposed", "waiting for your approval", "nothing has been written" or "not applied yet". Say what the page does, which files hold it, and what is left for the developer to do. Say what you have and have not checked, in plain words.

`;

export interface TurnOptions {
  runner: ClaudeCodeRunner;
  hub: McpHub;
  system: string;
  prompt: string;
  /** Pictures that go with the prompt. */
  images?: ImageInput[];
  resume?: string | null;
  persist?: boolean;
  model?: string;
  tools: TurnTool[];
  signal?: AbortSignal;
  onText?: (delta: string) => void;
}

export interface TurnOutcome {
  surfaced: boolean;
  summary: ClaudeRunSummary;
  /** Plain words for what went wrong, or null. */
  problem: string | null;
}

export async function runClaudeTurn(o: TurnOptions): Promise<TurnOutcome> {
  let surfaced = false;
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  o.signal?.addEventListener('abort', onAbort, { once: true });
  if (o.signal?.aborted) ctl.abort();
  let graceTimer: ReturnType<typeof setTimeout> | null = null;

  const mcpTools: McpTool[] = o.tools.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
    call: async (input) => {
      const r = await t.handle(input);
      if (r !== 'surfaced') return r;
      if (surfaced) return { text: 'Only one step can be shown to the developer at a time. Stop now and wait for their answer.', isError: true };
      surfaced = true;
      graceTimer = setTimeout(() => ctl.abort(), GRACE_MS);
      return { text: STOP_AFTER_SURFACING };
    },
  }));

  const registration = o.hub.register(mcpTools);
  try {
    const summary = await o.runner.run({
      system: o.system,
      prompt: o.prompt,
      images: o.images,
      resume: o.resume,
      mcpUrl: registration.url,
      model: o.model,
      persist: o.persist,
      signal: ctl.signal,
      onText: o.onText,
    });
    // Ended on purpose after the hand-over, or by the developer pressing Stop, is not a failure.
    const problem = surfaced ? null : o.signal?.aborted ? null : explainClaudeRun(summary);
    return { surfaced, summary, problem };
  } finally {
    if (graceTimer) clearTimeout(graceTimer);
    o.signal?.removeEventListener('abort', onAbort);
    registration.dispose();
  }
}
