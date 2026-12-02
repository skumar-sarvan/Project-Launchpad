import fs from 'node:fs';
import { libraryPacks } from './skills.ts';
import type Anthropic from '@anthropic-ai/sdk';
import type { ImageInput } from './images.ts';
import type { Guard } from './guard.ts';
import type { Knowledge } from './knowledge.ts';
import { ModelCaller, friendlyError, type CreateClient } from './modelcall.ts';
import { PathError, resolveInside, toPosix, writeBlockReason } from './paths.ts';
import { listProjectFiles, readProjectFile } from './project.ts';
import type { SettingsStore } from './secrets.ts';
import type { Message, ProposalFile, Session, StoredProposal, ToolResult } from './sessions.ts';
import {
  AskQuestionsInput,
  GetLibraryDocsInput,
  GetTemplateInput,
  ListProjectFilesInput,
  ProposeFilesInput,
  ProposeSpecInput,
  ReadProjectFileInput,
  toolDefinitions,
} from './tools.ts';

export type AgentEvent =
  | { type: 'status'; message: string }
  | { type: 'text'; delta: string }
  | { type: 'ask'; toolUseId: string; intro?: string; questions: z_Questions }
  | { type: 'spec'; toolUseId: string; title: string; markdown: string }
  | ({ type: 'proposal' } & StoredProposal)
  | { type: 'error'; message: string }
  | { type: 'usage'; input: number; output: number; cacheRead: number }
  | { type: 'done'; waiting: boolean };

type z_Questions = {
  id: string;
  question: string;
  options?: string[];
  multiple?: boolean;
  default?: string;
  helpText?: string;
}[];

export type { ClientLike, StreamLike } from './modelcall.ts';
export { friendlyError } from './modelcall.ts';

export interface AgentDeps {
  knowledge: Knowledge;
  guard: Guard;
  settings: SettingsStore;
  createClient: CreateClient;
}

export interface UserInput {
  text?: string;
  /** Pictures from the developer for this message (checked by images.ts). Only Claude Code can look at them. */
  images?: ImageInput[];
  /** The developer's structured answer to the pending step (the form, or approval of the spec). */
  answer?: { toolUseId: string; content: string };
  /** Quick mode: no questions and no spec. The assistant uses sensible defaults and goes straight to proposing files. */
  quick?: boolean;
}

const MAX_STEPS = 30;

/** Runs the conversation: Claude asks, specs, reads the project and wiki, and proposes files. */
export class Agent {
  private readonly deps: AgentDeps;
  private readonly caller: ModelCaller;

  constructor(deps: AgentDeps) {
    this.deps = deps;
    this.caller = new ModelCaller(deps.createClient, deps.settings);
  }

  async runTurn(session: Session, input: UserInput, emit: (e: AgentEvent) => void, signal?: AbortSignal): Promise<void> {
    // If anything goes wrong or the browser goes away mid-turn, put the conversation back as it was.
    const snapshot = { length: session.messages.length, pending: session.pending, resolution: session.resolution, fix: session.fixAttempts };
    try {
      this.addUserMessage(session, input);
      await this.loop(session, emit, signal);
    } catch (err) {
      session.messages.length = snapshot.length;
      session.pending = snapshot.pending;
      session.resolution = snapshot.resolution;
      session.fixAttempts = snapshot.fix;
      if (signal?.aborted) return;
      emit({ type: 'error', message: friendlyError(err) });
      emit({ type: 'done', waiting: !!session.pending });
    }
  }

  private addUserMessage(session: Session, input: UserInput): void {
    const text = input.text?.trim();
    if (!session.firstRequest && text) session.firstRequest = text;
    session.fixAttempts = 0;

    if (session.pending) {
      const p = session.pending;
      const answered = input.answer && input.answer.toolUseId === p.toolUseId ? input.answer.content : null;
      const content: Anthropic.Beta.BetaContentBlockParam[] = [
        ...p.earlyResults,
        {
          type: 'tool_result',
          tool_use_id: p.toolUseId,
          content: answered ?? session.resolution ?? 'The developer did not answer this step. They wrote in chat instead. Their message follows.',
        },
      ];
      if (text) content.push({ type: 'text', text });
      session.messages.push({ role: 'user', content });
      session.pending = null;
      session.resolution = null;
      return;
    }
    if (!text) throw new Error('Write a request first.');
    const first = session.messages.length === 0 && session.brief;
    session.messages.push({
      role: 'user',
      content: first ? `# The developer's project
${session.brief}

# The developer's request
${text}` : text,
    });
  }

  private async loop(session: Session, emit: (e: AgentEvent) => void, signal?: AbortSignal): Promise<void> {
    for (let step = 0; step < MAX_STEPS; step++) {
      emit({ type: 'status', message: step === 0 ? 'Thinking' : 'Working' });
      const message = await this.callModel(session, emit, signal);
      session.messages.push({ role: 'assistant', content: message.content as Anthropic.Beta.BetaContentBlockParam[] });
      emit({
        type: 'usage',
        input: message.usage.input_tokens,
        output: message.usage.output_tokens,
        cacheRead: message.usage.cache_read_input_tokens ?? 0,
      });

      if (message.stop_reason === 'refusal') {
        emit({ type: 'error', message: 'Claude declined this request. Try describing the page differently.' });
        emit({ type: 'done', waiting: false });
        return;
      }
      if (message.stop_reason === 'max_tokens') {
        session.messages.pop(); // a half-written tool call cannot stay in the history
        emit({ type: 'error', message: 'The answer was too long to finish. Ask for fewer pages or files at a time.' });
        emit({ type: 'done', waiting: false });
        return;
      }

      const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
      if (toolUses.length === 0) {
        emit({ type: 'done', waiting: false });
        return;
      }

      const results: ToolResult[] = [];
      let surfaced = false;
      for (const tu of toolUses) {
        const server = this.runServerTool(session, tu, emit);
        if (server) {
          results.push(server);
          continue;
        }
        if (surfaced) {
          results.push(errorResult(tu.id, 'Only one of ask_questions, propose_spec and propose_files can be used at a time. Call this one again after the developer has answered.'));
          continue;
        }
        const outcome = this.handleInteractive(session, tu, emit);
        if (outcome.result) {
          results.push(outcome.result);
        } else {
          surfaced = true;
          session.pending = { toolUseId: tu.id, tool: tu.name, earlyResults: results };
        }
      }

      if (surfaced) {
        emit({ type: 'done', waiting: true });
        return;
      }
      session.messages.push({ role: 'user', content: results });
    }
    emit({ type: 'error', message: 'The assistant took too many steps. Try a smaller request.' });
    emit({ type: 'done', waiting: false });
  }

  private buildParams(session: Session, fallbacks: boolean) {
    return this.caller.baseParams(
      {
        system: [{ type: 'text', text: this.deps.knowledge.promptFor(session.skills), cache_control: { type: 'ephemeral' } }],
        tools: toolDefinitions(),
        messages: session.messages as Message[],
      },
      fallbacks,
    );
  }

  private callModel(session: Session, emit: (e: AgentEvent) => void, signal?: AbortSignal): Promise<Anthropic.Beta.BetaMessage> {
    return this.caller.call((fallbacks) => this.buildParams(session, fallbacks), (delta) => emit({ type: 'text', delta }), signal);
  }

  /** Tools the server answers itself. Returns null for the tools the developer answers. */
  runServerTool(session: Session, tu: Anthropic.Beta.BetaToolUseBlock, emit: (e: AgentEvent) => void): ToolResult | null {
    const { knowledge } = this.deps;
    switch (tu.name) {
      case 'read_project_file': {
        const p = ReadProjectFileInput.safeParse(tu.input);
        if (!p.success) return invalid(tu.id);
        emit({ type: 'status', message: `Reading ${p.data.path}` });
        const r = readProjectFile(session.root, p.data.path);
        if (!r.ok) return errorResult(tu.id, r.reason);
        return okResult(tu.id, r.truncated ? `${r.text}\n\n[file truncated]` : r.text);
      }
      case 'list_project_files': {
        const p = ListProjectFilesInput.safeParse(tu.input);
        if (!p.success) return invalid(tu.id);
        const dir = p.data.dir?.trim() || 'src';
        emit({ type: 'status', message: `Listing ${dir}` });
        try {
          const { files, truncated } = listProjectFiles(session.root, dir);
          return okResult(tu.id, files.length ? files.join('\n') + (truncated ? '\n[list truncated]' : '') : `No files under "${dir}".`);
        } catch (e) {
          return errorResult(tu.id, e instanceof PathError ? e.message : 'Could not list that folder.');
        }
      }
      case 'get_library_docs': {
        const p = GetLibraryDocsInput.safeParse(tu.input);
        if (!p.success) return invalid(tu.id);
        emit({ type: 'status', message: `Reading CK docs: ${p.data.names.join(', ')}` });
        const parts: string[] = [];
        let found = 0;
        for (const name of p.data.names) {
          const r = knowledge.getLibraryDocs(name, session.skills);
          if (r.ok) {
            found++;
            parts.push(`===== ${r.name} =====\n${r.text}`);
          } else {
            parts.push(`===== ${name} =====\n${r.message}`);
          }
        }
        return found ? okResult(tu.id, parts.join('\n\n')) : errorResult(tu.id, parts.join('\n\n'));
      }
      case 'get_template': {
        const p = GetTemplateInput.safeParse(tu.input);
        if (!p.success) return invalid(tu.id);
        const r = knowledge.getTemplate(p.data.name);
        return r.ok ? okResult(tu.id, r.text) : errorResult(tu.id, r.message);
      }
      default:
        return null;
    }
  }

  /** Either returns a result to hand straight back to Claude, or shows the step to the developer (result: null). */
  handleInteractive(session: Session, tu: Anthropic.Beta.BetaToolUseBlock, emit: (e: AgentEvent) => void): { result: ToolResult | null } {
    if (tu.name === 'ask_questions') {
      const p = AskQuestionsInput.safeParse(tu.input);
      if (!p.success) return { result: invalid(tu.id) };
      emit({ type: 'ask', toolUseId: tu.id, intro: p.data.intro, questions: p.data.questions });
      return { result: null };
    }
    if (tu.name === 'propose_spec') {
      const p = ProposeSpecInput.safeParse(tu.input);
      if (!p.success) return { result: invalid(tu.id) };
      emit({ type: 'spec', toolUseId: tu.id, title: p.data.title, markdown: p.data.markdown });
      return { result: null };
    }
    if (tu.name === 'propose_files') {
      const p = ProposeFilesInput.safeParse(tu.input);
      if (!p.success) return { result: invalid(tu.id) };
      return this.handleProposal(session, tu.id, p.data, emit);
    }
    return { result: errorResult(tu.id, `Unknown tool "${tu.name}".`) };
  }

  private handleProposal(
    session: Session,
    toolUseId: string,
    input: { summary: string; files: { path: string; content: string; note?: string }[]; assumptions?: string[]; nextSteps?: string[]; previewRoute?: string },
    emit: (e: AgentEvent) => void,
  ): { result: ToolResult | null } {
    const problems: string[] = [];
    const seen = new Set<string>();
    const files: ProposalFile[] = [];

    for (const f of input.files) {
      const rel = toPosix(f.path.trim());
      if (seen.has(rel)) {
        problems.push(`${rel}: listed twice.`);
        continue;
      }
      seen.add(rel);
      const blocked = writeBlockReason(rel);
      if (blocked) {
        problems.push(`${rel}: ${blocked}`);
        continue;
      }
      let existing: string | null = null;
      try {
        const abs = resolveInside(session.root, rel);
        if (fs.existsSync(abs)) {
          if (!fs.statSync(abs).isFile()) {
            problems.push(`${rel}: a folder with this name exists.`);
            continue;
          }
          existing = fs.readFileSync(abs, 'utf8');
        }
      } catch (e) {
        problems.push(`${rel}: ${e instanceof PathError ? e.message : 'invalid path.'}`);
        continue;
      }
      files.push({
        path: rel,
        content: f.content,
        existing,
        action: existing === null ? 'create' : existing === f.content ? 'unchanged' : 'update',
        note: f.note,
      });
    }
    if (problems.length) {
      return { result: errorResult(toolUseId, `Some files cannot be written. Fix the paths and propose again:\n- ${problems.join('\n- ')}`) };
    }

    const readExisting = (rel: string) => {
      try {
        const abs = resolveInside(session.root, rel);
        return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
      } catch {
        return null;
      }
    };
    const findings = this.deps.guard.check(files, readExisting, session.skills, libraryPacks(session.skills).length === 0);
    const errors = findings.filter((f) => f.level === 'error');

    // The assistant's rules are not trusted on their own. One failed check goes back for a fix.
    if (errors.length && session.fixAttempts < 1) {
      session.fixAttempts++;
      emit({ type: 'status', message: 'Fixing problems found by the checks' });
      const list = findings.map((f) => `- [${f.level}] ${f.file}: ${f.message}`).join('\n');
      return { result: errorResult(toolUseId, `The automatic checks found problems. Fix every error and call propose_files again with all the files:\n${list}`) };
    }

    const proposal: StoredProposal = {
      toolUseId,
      summary: input.summary,
      files,
      findings,
      assumptions: input.assumptions ?? [],
      nextSteps: input.nextSteps ?? [],
      previewRoute: input.previewRoute && !input.previewRoute.includes(':') ? input.previewRoute : undefined,
    };
    session.proposals.set(toolUseId, proposal);
    emit({ type: 'proposal', ...proposal });
    return { result: null };
  }
}

const okResult = (id: string, text: string): ToolResult => ({ type: 'tool_result', tool_use_id: id, content: text });
const errorResult = (id: string, text: string): ToolResult => ({ type: 'tool_result', tool_use_id: id, is_error: true, content: text });
const invalid = (id: string): ToolResult => errorResult(id, 'The tool input was not valid or was cut off. Call the tool again with the complete input.');
