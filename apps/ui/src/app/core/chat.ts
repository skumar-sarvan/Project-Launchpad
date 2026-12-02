import type { ApplyResult, Finding, ProposalFile, Question } from './models';

/** Everything that can appear in the conversation. */
export type ChatItem = UserItem | AssistantItem | ErrorItem | AskItem | SpecItem | ProposalItem;

interface Base {
  id: number;
}
export interface UserItem extends Base {
  kind: 'user';
  text: string;
  /** Pictures that went with the message (data addresses, for looking at). */
  images?: string[];
}
export interface AssistantItem extends Base {
  kind: 'assistant';
  text: string;
}
export interface ErrorItem extends Base {
  kind: 'error';
  text: string;
}
export interface AskItem extends Base {
  kind: 'ask';
  toolUseId: string;
  intro?: string;
  questions: Question[];
  /** What the developer answered, once they have. */
  answered?: string;
}
export interface SpecItem extends Base {
  kind: 'spec';
  toolUseId: string;
  title: string;
  markdown: string;
  answered?: string;
}
export type ProposalOutcome =
  | { kind: 'applied'; result: ApplyResult; undone?: string; pageId?: string }
  | { kind: 'rejected' };
export interface ProposalItem extends Base {
  kind: 'proposal';
  toolUseId: string;
  summary: string;
  files: ProposalFile[];
  findings: Finding[];
  assumptions: string[];
  nextSteps: string[];
  /** The address that shows the page, when the assistant said. */
  previewRoute?: string;
  outcome?: ProposalOutcome;
}

/** "45 s", "1 min 05 s": how long the assistant has been working, for the busy line. */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

/** The answers to the questions, as plain lines the assistant reads, and the same lines for the screen. */
export function formatAnswers(questions: Question[], values: Record<string, string | string[]>): string {
  return questions
    .map((q) => {
      const raw = values[q.id];
      const answer = Array.isArray(raw) ? raw.join(', ') : (raw ?? '').trim();
      return `- ${q.id} (${q.question}): ${answer || '(no answer, use the default)'}`;
    })
    .join('\n');
}

/** The starting answer for each question: its default, or nothing. */
export function defaultAnswers(questions: Question[]): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const q of questions) {
    if (q.multiple) out[q.id] = q.default ? q.default.split(',').map((s) => s.trim()).filter(Boolean) : [];
    else out[q.id] = q.default ?? '';
  }
  return out;
}
