import type Anthropic from '@anthropic-ai/sdk';
import type { Agent, AgentEvent, UserInput } from './agent.ts';
import { CLAUDE_CODE_NOTE, type TurnTool, runClaudeTurn } from './claude-turn.ts';
import type { ClaudeCodeRunner } from './claudecode.ts';
import type { Knowledge } from './knowledge.ts';
import type { McpHub } from './mcp.ts';
import { PLANNER_SYSTEM, type Planner, type PlannerEvent, type PlannerInput, tools as plannerTools } from './planner.ts';
import type { Session } from './sessions.ts';
import { guideTool } from './learn.ts';
import { toolDefinitions } from './tools.ts';

/**
 * The page-building assistant and the project planner, run through Claude Code instead of an API key.
 * They use the same tools, the same checks and the same question, spec and review steps as the API versions. Only the
 * model call is different: one Claude Code run per developer turn, continued with --resume.
 */

export interface ClaudeDeps {
  runner: ClaudeCodeRunner;
  hub: McpHub;
  /** Claude Code's own model name or alias. Empty uses its default. */
  model: () => string;
}

/**
 * Added to a request in quick mode. Questions and the spec are two more Claude Code runs, each of which reloads the
 * instructions, so skipping them is the biggest saving for a simple page. The developer still approves the files.
 */
export const QUICK_NOTE = [
  '# Quick mode',
  'The developer wants this done fast. Do not call ask_questions and do not call propose_spec.',
  "Use sensible defaults that follow the project's own style and the skill. Read only the files you need.",
  'Record each guess in the assumptions of propose_files, so the developer can see and change it, then call propose_files.',
].join('\n');

let counter = 0;
const fakeToolUse = (name: string, input: unknown) => ({ type: 'tool_use', id: `cc_${Date.now().toString(36)}_${++counter}`, name, input }) as Anthropic.Beta.BetaToolUseBlock;

const textOf = (content: Anthropic.Beta.BetaToolResultBlockParam['content']): string => (typeof content === 'string' ? content : Array.isArray(content) ? content.map((c) => ('text' in c ? c.text : '')).join('\n') : '');

/** The assistant that builds pages. */
export class ClaudeCodeAgent {
  private readonly agent: Agent;
  private readonly knowledge: Knowledge;
  private readonly deps: ClaudeDeps;

  constructor(options: { agent: Agent; knowledge: Knowledge } & ClaudeDeps) {
    this.agent = options.agent;
    this.knowledge = options.knowledge;
    this.deps = options;
  }

  private tools(session: Session, emit: (e: AgentEvent) => void): TurnTool[] {
    // One card per turn: if the model calls an interactive tool a second time, the developer must not see it twice.
    let surfacedThisTurn = false;
    return toolDefinitions().map((def) => ({
      name: def.name,
      description: def.description ?? '',
      inputSchema: def.input_schema as Record<string, unknown>,
      handle: (input: unknown) => {
        const tu = fakeToolUse(def.name, input);
        const server = this.agent.runServerTool(session, tu, emit);
        if (server) return { text: textOf(server.content), isError: server.is_error === true };
        if (surfacedThisTurn) return 'surfaced' as const;
        const outcome = this.agent.handleInteractive(session, tu, emit);
        if (outcome.result) return { text: textOf(outcome.result.content), isError: outcome.result.is_error === true };
        // shown to the developer: remember it, so their answer is matched to it
        surfacedThisTurn = true;
        session.pending = { toolUseId: tu.id, tool: def.name, earlyResults: [] };
        return 'surfaced' as const;
      },
    }));
  }

  async runTurn(session: Session, input: UserInput, emit: (e: AgentEvent) => void, signal?: AbortSignal): Promise<void> {
    const text = input.text?.trim();
    const snapshot = { pending: session.pending, resolution: session.resolution, fix: session.fixAttempts, first: session.firstRequest };
    if (!session.firstRequest && text) session.firstRequest = text;
    session.fixAttempts = 0;

    let prompt: string;
    if (session.pending) {
      const answered = input.answer && input.answer.toolUseId === session.pending.toolUseId ? input.answer.content : null;
      prompt = [answered ?? session.resolution ?? 'The developer did not answer this step. They wrote in chat instead. Their message follows.', text].filter(Boolean).join('\n\n');
      session.pending = null;
      session.resolution = null;
    } else {
      if (!text) {
        emit({ type: 'error', message: 'Write a request first.' });
        emit({ type: 'done', waiting: false });
        return;
      }
      prompt = !session.claudeSessionId && session.brief ? `# The developer's project\n${session.brief}\n\n# The developer's request\n${text}` : text;
      if (input.quick) prompt = `${prompt}\n\n${QUICK_NOTE}`;
    }

    emit({ type: 'status', message: 'Thinking' });
    const system = `${CLAUDE_CODE_NOTE}${this.knowledge.promptFor(session.skills)}`;
    const outcome = await runClaudeTurn({
      runner: this.deps.runner,
      hub: this.deps.hub,
      system,
      prompt,
      images: input.images,
      resume: session.claudeSessionId,
      model: this.deps.model(),
      tools: this.tools(session, emit),
      signal,
      onText: (delta) => emit({ type: 'text', delta }),
    });
    if (outcome.summary.sessionId) session.claudeSessionId = outcome.summary.sessionId;
    if (signal?.aborted) {
      if (!outcome.surfaced) Object.assign(session, { pending: snapshot.pending, resolution: snapshot.resolution, fixAttempts: snapshot.fix, firstRequest: snapshot.first });
      return;
    }
    const u = outcome.summary.usage;
    emit({ type: 'usage', input: u.input, output: u.output, cacheRead: u.cacheRead });
    if (outcome.problem) {
      Object.assign(session, { pending: snapshot.pending, resolution: snapshot.resolution, fixAttempts: snapshot.fix });
      emit({ type: 'error', message: outcome.problem });
      emit({ type: 'done', waiting: !!session.pending });
      return;
    }
    emit({ type: 'done', waiting: outcome.surfaced });
  }
}

/** The planner for a new project. */
export class ClaudeCodePlanner {
  private readonly planner: Planner;
  private readonly deps: ClaudeDeps;

  constructor(options: { planner: Planner } & ClaudeDeps) {
    this.planner = options.planner;
    this.deps = options;
  }

  private tools(session: Session, emit: (e: PlannerEvent) => void): TurnTool[] {
    // One card per turn: if the model calls an interactive tool a second time, the developer must not see it twice.
    let surfacedThisTurn = false;
    return plannerTools().map((def) => ({
      name: def.name,
      description: def.description ?? '',
      inputSchema: def.input_schema as Record<string, unknown>,
      handle: (input: unknown) => {
        if (def.name === 'list_skills') {
          emit({ type: 'status', message: 'Checking which libraries Launchpad knows' });
          return { text: this.planner.describeSkills() };
        }
        if (surfacedThisTurn) return 'surfaced' as const;
        const tu = fakeToolUse(def.name, input);
        const result = this.planner.handleInteractive(tu, emit);
        if (result) return { text: textOf(result.content), isError: result.is_error === true };
        surfacedThisTurn = true;
        session.pending = { toolUseId: tu.id, tool: def.name, earlyResults: [] };
        return 'surfaced' as const;
      },
    }));
  }

  async runTurn(session: Session, input: PlannerInput, emit: (e: PlannerEvent) => void, signal?: AbortSignal): Promise<void> {
    const text = input.text?.trim();
    const snapshot = { pending: session.pending };
    let prompt: string;
    if (session.pending) {
      const answered = input.answer && input.answer.toolUseId === session.pending.toolUseId ? input.answer.content : null;
      prompt = [answered ?? 'The developer wrote in chat instead of answering. Their message follows.', text].filter(Boolean).join('\n\n');
      session.pending = null;
    } else {
      prompt = text ? `Here is the project I want to start:\n\n${text}` : 'I want to start a new project and I am not sure where to begin. Please guide me with questions.';
    }

    emit({ type: 'status', message: 'Thinking about your project' });
    const outcome = await runClaudeTurn({
      runner: this.deps.runner,
      hub: this.deps.hub,
      system: `${CLAUDE_CODE_NOTE}${PLANNER_SYSTEM}`,
      prompt,
      images: input.images,
      resume: session.claudeSessionId,
      model: this.deps.model(),
      tools: this.tools(session, emit),
      signal,
      onText: (delta) => emit({ type: 'text', delta }),
    });
    if (outcome.summary.sessionId) session.claudeSessionId = outcome.summary.sessionId;
    if (signal?.aborted) {
      if (!outcome.surfaced) session.pending = snapshot.pending;
      return;
    }
    if (outcome.problem) {
      session.pending = snapshot.pending;
      emit({ type: 'error', message: outcome.problem });
      emit({ type: 'done', waiting: !!session.pending });
      return;
    }
    emit({ type: 'done', waiting: outcome.surfaced });
  }
}

/**
 * Writes a skill's guide through Claude Code: one run with one tool, save_skill_guide. The reply is what the tool was given.
 * Nothing is kept as a conversation.
 */
export function makeCodeGuide(deps: ClaudeDeps): (system: string, material: string, signal?: AbortSignal) => Promise<unknown> {
  return async (system, material, signal) => {
    let captured: unknown = null;
    const def = guideTool();
    const outcome = await runClaudeTurn({
      runner: deps.runner,
      hub: deps.hub,
      system: `You are running through Claude Code with one tool, mcp__launchpad__save_skill_guide. Call it once with everything, then stop. You cannot run commands or read files.\n\n${system}`,
      prompt: material,
      persist: false,
      model: deps.model(),
      tools: [
        {
          name: def.name,
          description: def.description,
          inputSchema: def.input_schema as Record<string, unknown>,
          handle: (input) => {
            captured = input;
            return { text: 'Saved. Stop now.' };
          },
        },
      ],
      signal,
    });
    if (outcome.problem) throw new Error(outcome.problem);
    return captured;
  };
}
