import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { ImageInput } from './images.ts';
import { type ModelCaller, friendlyError } from './modelcall.ts';
import { PAGE_KINDS, PlanSchema, type Plan, tidyPlan } from './plan.ts';
import { normaliseAngularVersion, validateName, SetupError, RECOMMENDED_ANGULAR } from './scaffold.ts';
import type { Session, ToolResult } from './sessions.ts';
import type { SkillStore } from './skills.ts';
import { AskQuestionsInput } from './tools.ts';

export type PlannerEvent =
  | { type: 'status'; message: string }
  | { type: 'text'; delta: string }
  | { type: 'ask'; toolUseId: string; intro?: string; questions: z.infer<typeof AskQuestionsInput>['questions'] }
  | { type: 'plan'; toolUseId: string; plan: Plan }
  | { type: 'error'; message: string }
  | { type: 'usage'; input: number; output: number; cacheRead: number }
  | { type: 'done'; waiting: boolean };

export interface PlannerInput {
  text?: string;
  /** Pictures from the developer for this message (checked by images.ts). Only Claude Code can look at them. */
  images?: ImageInput[];
  answer?: { toolUseId: string; content: string };
}

const MAX_STEPS = 12;

export const PLANNER_SYSTEM = `You are Launchpad's project planner. A developer at Designpluz wants to start a new Angular project. Your job is to turn their idea into a clear plan by asking a few good questions, then proposing the plan.

How to work:
1. Read what they wrote. If they wrote nothing, they want to be guided from scratch.
2. Call list_skills once to see which UI libraries Launchpad knows. Offer the one that fits (CoreKit is the default for Designpluz projects).
3. Ask your questions with ask_questions, in at most two rounds of at most 6 questions. Give every question a sensible default, and options when the answer is a choice. Skip anything they already told you. Ask about: what the app is for and who uses it; the main pages or features; whether people sign in and whether there are different roles; whether a backend API already exists; which UI library; which Angular version (recommend ${RECOMMENDED_ANGULAR}, which the CoreKit controls are made for, unless they have a reason); and a project name.
4. Then call propose_plan exactly once. The plan has: a short lower-case name (letters, numbers and dashes, such as "clinic-bookings"), a title, a summary of two or three sentences, the Angular version, the library (a skill id from list_skills, or "none"), a list of features, and 3 to 12 pages. Each page has a short name, a route, a kind (${PAGE_KINDS.join(', ')}), and one or two sentences on what it does. Order the pages in the order they should be built, with the sign-in page and the main list or dashboard first.
5. Call only one of ask_questions or propose_plan at a time, and write nothing after it. The developer's answers arrive as the result.
6. If they ask for changes to the plan, call propose_plan again with the changes.

Style: Australian English, plain words, short sentences. Do not write code. Do not ask for secrets.`;

const ProposePlanInput = PlanSchema;

export function tools() {
  const schema = (s: z.ZodType) => {
    const { $schema: _ignored, ...rest } = z.toJSONSchema(s) as Record<string, unknown>;
    return rest as { type: 'object'; [k: string]: unknown };
  };
  return [
    {
      name: 'ask_questions',
      description: 'Ask the developer questions as a form. At most 6 per round, each with a default, with options for choices. Call it alone and write nothing after it.',
      input_schema: schema(AskQuestionsInput),
    },
    {
      name: 'propose_plan',
      description: 'Propose the project plan for the developer to review and edit. Call it alone and write nothing after it.',
      input_schema: schema(ProposePlanInput),
    },
    {
      name: 'list_skills',
      description: 'List the UI libraries Launchpad knows (skills): their ids, names and what they offer.',
      input_schema: { type: 'object', properties: {}, additionalProperties: false },
    },
  ];
}

const okResult = (id: string, text: string): ToolResult => ({ type: 'tool_result', tool_use_id: id, content: text });
const errorResult = (id: string, text: string): ToolResult => ({ type: 'tool_result', tool_use_id: id, is_error: true, content: text });

export interface PlannerDeps {
  caller: ModelCaller;
  skills: SkillStore;
}

/** Plans a new project with the developer: it asks questions, then proposes a plan. */
export class Planner {
  private readonly deps: PlannerDeps;

  constructor(deps: PlannerDeps) {
    this.deps = deps;
  }

  async runTurn(session: Session, input: PlannerInput, emit: (e: PlannerEvent) => void, signal?: AbortSignal): Promise<void> {
    const snapshot = { length: session.messages.length, pending: session.pending };
    try {
      this.addUserMessage(session, input);
      await this.loop(session, emit, signal);
    } catch (err) {
      session.messages.length = snapshot.length;
      session.pending = snapshot.pending;
      if (signal?.aborted) return;
      emit({ type: 'error', message: friendlyError(err) });
      emit({ type: 'done', waiting: !!session.pending });
    }
  }

  private addUserMessage(session: Session, input: PlannerInput): void {
    const text = input.text?.trim();
    if (session.pending) {
      const p = session.pending;
      const answered = input.answer && input.answer.toolUseId === p.toolUseId ? input.answer.content : null;
      const content: Anthropic.Beta.BetaContentBlockParam[] = [
        ...p.earlyResults,
        { type: 'tool_result', tool_use_id: p.toolUseId, content: answered ?? 'The developer wrote in chat instead of answering. Their message follows.' },
      ];
      if (text) content.push({ type: 'text', text });
      session.messages.push({ role: 'user', content });
      session.pending = null;
      return;
    }
    session.messages.push({
      role: 'user',
      content: text ? `Here is the project I want to start:\n\n${text}` : 'I want to start a new project and I am not sure where to begin. Please guide me with questions.',
    });
  }

  private async loop(session: Session, emit: (e: PlannerEvent) => void, signal?: AbortSignal): Promise<void> {
    for (let step = 0; step < MAX_STEPS; step++) {
      emit({ type: 'status', message: step === 0 ? 'Thinking about your project' : 'Working' });
      const message = await this.deps.caller.call(
        (fallbacks) =>
          this.deps.caller.baseParams(
            {
              system: [{ type: 'text', text: PLANNER_SYSTEM, cache_control: { type: 'ephemeral' } }],
              tools: tools(),
              messages: session.messages,
              output_config: { effort: 'medium' },
              max_tokens: 16000,
            },
            fallbacks,
          ),
        (delta) => emit({ type: 'text', delta }),
        signal,
      );
      session.messages.push({ role: 'assistant', content: message.content as Anthropic.Beta.BetaContentBlockParam[] });
      emit({ type: 'usage', input: message.usage.input_tokens, output: message.usage.output_tokens, cacheRead: message.usage.cache_read_input_tokens ?? 0 });

      if (message.stop_reason === 'refusal') {
        emit({ type: 'error', message: 'Claude declined this request. Try describing the project differently.' });
        emit({ type: 'done', waiting: false });
        return;
      }
      if (message.stop_reason === 'max_tokens') {
        session.messages.pop();
        emit({ type: 'error', message: 'The answer was too long to finish. Try a shorter description.' });
        emit({ type: 'done', waiting: false });
        return;
      }
      const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
      if (!toolUses.length) {
        emit({ type: 'done', waiting: false });
        return;
      }

      const results: ToolResult[] = [];
      let surfaced = false;
      for (const tu of toolUses) {
        if (tu.name === 'list_skills') {
          emit({ type: 'status', message: 'Checking which libraries Launchpad knows' });
          results.push(okResult(tu.id, this.describeSkills()));
          continue;
        }
        if (surfaced) {
          results.push(errorResult(tu.id, 'Only one of ask_questions and propose_plan can be used at a time. Call this one again after the developer has answered.'));
          continue;
        }
        const outcome = this.handleInteractive(tu, emit);
        if (outcome) results.push(outcome);
        else {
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
    emit({ type: 'error', message: 'The planner took too many steps. Try again with a shorter description.' });
    emit({ type: 'done', waiting: false });
  }

  describeSkills(): string {
    const skills = this.deps.skills.list().filter((s) => !s.manifest.house);
    if (!skills.length) return 'No libraries are known. Use "none".';
    return skills
      .map((s) => `- id "${s.id}": ${s.manifest.name}${s.manifest.library ? ` (${s.manifest.library.package}${s.manifest.library.version ? ` ${s.manifest.library.version}` : ''})` : ''}. ${s.manifest.description} ${s.manifest.stats.components} components${s.manifest.bundled ? ', built in, the default for Designpluz projects' : ''}.`)
      .join('\n') + '\n- id "none": plain Angular with no UI library.';
  }

  /** Returns a result to hand straight back to Claude, or null when the step is shown to the developer. */
  handleInteractive(tu: Anthropic.Beta.BetaToolUseBlock, emit: (e: PlannerEvent) => void): ToolResult | null {
    if (tu.name === 'ask_questions') {
      const p = AskQuestionsInput.safeParse(tu.input);
      if (!p.success) return errorResult(tu.id, 'The questions were not valid or were cut off. Call ask_questions again with the complete input.');
      emit({ type: 'ask', toolUseId: tu.id, intro: p.data.intro, questions: p.data.questions });
      return null;
    }
    if (tu.name === 'propose_plan') {
      const p = ProposePlanInput.safeParse(tu.input);
      if (!p.success) return errorResult(tu.id, 'The plan was not valid or was cut off. Call propose_plan again with the complete plan.');
      try {
        const plan = tidyPlan(p.data);
        plan.name = validateName(plan.name);
        normaliseAngularVersion(plan.angularVersion);
        if (plan.library !== 'none' && !this.deps.skills.get(plan.library)) return errorResult(tu.id, `There is no library "${plan.library}". Use an id from list_skills, or "none".`);
        emit({ type: 'plan', toolUseId: tu.id, plan });
        return null;
      } catch (e) {
        return errorResult(tu.id, e instanceof SetupError ? e.message : 'The plan was not valid.');
      }
    }
    return errorResult(tu.id, `Unknown tool "${tu.name}".`);
  }
}
