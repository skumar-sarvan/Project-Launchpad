import crypto from 'node:crypto';
import type Anthropic from '@anthropic-ai/sdk';
import type { Finding } from './guard.ts';
import type { SkillPack } from './skills.ts';

export type Message = Anthropic.Beta.BetaMessageParam;
export type ToolResult = Anthropic.Beta.BetaToolResultBlockParam;

export interface ProposalFile {
  path: string;
  content: string;
  /** Current content on disk, or null for a new file. */
  existing: string | null;
  action: 'create' | 'update' | 'unchanged';
  note?: string;
}

export interface StoredProposal {
  toolUseId: string;
  summary: string;
  files: ProposalFile[];
  findings: Finding[];
  assumptions: string[];
  nextSteps: string[];
  /** The address that shows the page, if the assistant said. */
  previewRoute?: string;
}

/** One developer, one project, one conversation. Kept in memory. */
export interface Session {
  id: string;
  /** A build session works on a project. A plan session is planning a new one (root is empty). */
  kind: 'build' | 'plan';
  root: string;
  /** The UI libraries in use in the project: what the assistant knows how to build with. */
  skills: SkillPack[];
  /** A factual summary of the project, added to the front of the first request. */
  brief: string;
  messages: Message[];
  /** An interactive tool call waiting for the developer. */
  pending: { toolUseId: string; tool: string; earlyResults: ToolResult[] } | null;
  /** What to tell the assistant about the pending step if the developer acts outside the chat (apply, reject). */
  resolution: string | null;
  proposals: Map<string, StoredProposal>;
  /** The Claude Code conversation this session continues, when the assistant runs through Claude Code. */
  claudeSessionId: string | null;
  /** How many times the assistant has been sent back to fix a failed check for the current request. */
  fixAttempts: number;
  /** The developer's first request, for the history record. */
  firstRequest: string;
  busy: boolean;
  lastUsed: number;
}

export class SessionStore {
  private readonly sessions = new Map<string, Session>();

  create(root: string, brief = '', skills: SkillPack[] = []): Session {
    this.prune();
    const session: Session = {
      id: crypto.randomUUID(),
      kind: 'build',
      skills,
      root,
      brief,
      messages: [],
      pending: null,
      resolution: null,
      proposals: new Map(),
      claudeSessionId: null,
      fixAttempts: 0,
      firstRequest: '',
      busy: false,
      lastUsed: Date.now(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  /** A conversation that plans a new project. It has no folder yet. */
  createPlan(): Session {
    const session = this.create('');
    session.kind = 'plan';
    return session;
  }

  get(id: string): Session | undefined {
    const s = this.sessions.get(id);
    if (s) s.lastUsed = Date.now();
    return s;
  }

  /** Sessions older than 8 hours are dropped. */
  private prune(): void {
    const cutoff = Date.now() - 8 * 60 * 60 * 1000;
    for (const [id, s] of this.sessions) if (s.lastUsed < cutoff && !s.busy) this.sessions.delete(id);
  }
}
