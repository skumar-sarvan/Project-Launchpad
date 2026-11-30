import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, ApiService } from './api.service';
import { AskCard } from './ask-card';
import { type ChatItem, type ProposalOutcome, formatElapsed } from './chat';
import { type ChangeEvent, HistoryPanel } from './history-panel';
import { MarkdownPipe } from './markdown.pipe';
import type { AgentEvent, HistoryEntry, RedoResult, UndoResult } from './models';
import { EDIT_ACTIONS, PagesPanel, canPreview } from './pages-panel';
import { PreviewService } from './preview.service';
import { ProposalCard } from './proposal-card';
import { SpecCard } from './spec-card';
import { Workspace, editPrompt } from './workspace';

const EXAMPLES = [
  'A contact form with name, email, topic and message',
  'A customer onboarding wizard with a review step',
  'A customers list with search, filters and paging',
  'An edit page for a customer with delete and unsaved-changes warning',
];

@Component({
  selector: 'app-build-step',
  imports: [FormsModule, DecimalPipe, MarkdownPipe, AskCard, SpecCard, ProposalCard, HistoryPanel, PagesPanel],
  templateUrl: './build-step.html',
  styleUrl: './build-step.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildStep {
  protected readonly ws = inject(Workspace);
  private readonly api = inject(ApiService);
  protected readonly preview = inject(PreviewService);
  /** The ready-made changes. "Use the library controls" only makes sense when the project has a library. */
  protected readonly editActions = computed(() => EDIT_ACTIONS.filter((a) => a.label !== 'Use the library controls' || this.ws.libraries().length > 0));
  /** Warnings about the project. The one about having no library is left out when the project was made without one on purpose. */
  protected readonly warnings = computed(() => {
    const plain = this.ws.plan()?.library === 'none';
    return (this.ws.project()?.warnings ?? []).filter((w) => !(plain && /does not use a UI library Launchpad knows/.test(w)));
  });
  protected readonly canPreview = canPreview;

  constructor() {
    effect(() => {
      this.historyVersion();
      void this.ws.project(); // reload for another project too
      untracked(() => {
        void this.loadChanges();
        void this.loadPageCount();
      });
    });
    // A request waiting for this screen (for example "fix the build error", or "build this page of the plan") is sent once.
    effect(() => {
      const waiting = this.ws.initialPrompt();
      if (waiting && this.ws.sessionId() && this.ws.view() === 'build') untracked(() => this.sendInitial(waiting));
    });
    // A different project means a new conversation.
    effect(() => {
      const id = this.ws.sessionId();
      untracked(() => {
        if (this.lastSession !== undefined && id !== this.lastSession) {
          this.mode.set('choose');
          this.items.set([]);
          this.waiting.set(false);
          this.tokens.set({ input: 0, output: 0 });
        }
        this.lastSession = id;
      });
    });
  }

  private lastSession: string | null | undefined;

  private sendInitial(waiting: string): void {
    const label = this.ws.initialLabel();
    this.ws.initialPrompt.set(null);
    this.ws.initialLabel.set(null);
    if (this.ws.needsKey()) {
      this.draft = waiting; // no key yet: leave it in the box, ready to send once a key is added
      return;
    }
    // The chat shows a short line. The assistant gets the full text.
    this.push({ kind: 'user', text: label ?? waiting });
    void this.run({ text: waiting });
  }

  /** The first task for a project that has a taught library installed but not set up in the app. */
  protected setUpLibrary(name: string): void {
    this.ws.initialLabel.set(`Set up ${name} in this app`);
    this.ws.initialPrompt.set(
      `Set up ${name} in this project so pages can use it: provide it in the app configuration, add its styles if it needs any, and show it working with a small example in the app page. Read the library skill first and use its own set-up instructions.`,
    );
  }

  protected readonly examples = EXAMPLES;
  protected readonly items = signal<ChatItem[]>([]);
  protected readonly busy = signal(false);
  protected readonly status = signal('');
  /** Seconds since the assistant started on this request. */
  protected readonly elapsed = signal(0);
  protected readonly elapsedText = computed(() => formatElapsed(this.elapsed()));
  private elapsedTimer: ReturnType<typeof setInterval> | null = null;
  protected readonly waiting = signal(false);
  protected readonly tokens = signal({ input: 0, output: 0 });
  /** Bumped when files are applied or undone, so the history panel reloads. */
  protected readonly historyVersion = signal(0);
  protected draft = '';

  private nextId = 1;
  private controller: AbortController | null = null;
  private readonly bottom = viewChild<ElementRef<HTMLElement>>('bottom');

  protected readonly empty = computed(() => this.items().length === 0);

  /** Which path the developer chose at the start: a new page, or a change to one that exists. */
  protected readonly mode = signal<'choose' | 'create' | 'change'>('choose');
  /** How many pages the project has, for the "Change an existing page" choice. Null while it is being looked up. */
  protected readonly pageCount = signal<number | null>(null);
  /**
   * What the screen shows: the first choice, the create form, the page list (or the page being changed), or the conversation.
   * A page picked on another screen (for example the Project screen) goes straight to changing it.
   */
  protected readonly view = computed<'choose' | 'create' | 'change' | 'chat'>(() => {
    if (!this.empty()) return 'chat';
    if (this.ws.editTarget()) return 'change';
    return this.mode();
  });

  /** Back to the first choice, with a fresh conversation. */
  protected async startOver(): Promise<void> {
    this.ws.editTarget.set(null);
    this.mode.set('choose');
    await this.newConversation();
  }

  private async loadPageCount(): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    try {
      this.pageCount.set((await this.api.request<{ pages: unknown[] }>('GET', `/api/projects/pages?path=${encodeURIComponent(root)}`)).pages.length);
    } catch {
      this.pageCount.set(0);
    }
  }
  protected readonly placeholder = computed(() =>
    this.ws.editTarget()
      ? `What should change on ${this.ws.editTarget()!.name}?`
      : this.waiting()
        ? 'Or describe a change in your own words'
        : this.empty()
          ? 'Describe the page you want, in your own words'
          : 'Ask for a change or another page',
  );

  protected readonly todoPages = computed(() => this.ws.plan()?.pages.filter((p) => p.status === 'todo') ?? []);
  /** A taught library that may still need setting up in the app. Offered once on an empty chat, and can be dismissed. */
  protected readonly setupDismissed = signal(false);
  protected readonly libraryToSetUp = computed(() => {
    if (this.setupDismissed() || !this.empty() || this.ws.usesCoreKit()) return null;
    return this.ws.projectSkills().find((s) => !s.bundled && s.library) ?? null;
  });

  /** One of the ready-made changes for the page being edited. */
  protected doAction(action: { label: string; text: string }): void {
    const t = this.ws.editTarget();
    if (t) this.ws.editPage(t, action.text, `${t.name}: ${action.label}`);
  }

  protected useExample(text: string): void {
    this.draft = text;
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void this.sendDraft();
    }
  }

  protected async sendDraft(): Promise<void> {
    const text = this.draft.trim();
    if (!text || this.busy()) return;
    this.draft = '';
    const target = this.ws.editTarget();
    // When a page is being changed, the request is sent with its name and files, and the chat shows what was typed.
    this.push({ kind: 'user', text: target ? `${target.name}: ${text}` : text });
    await this.run({ text: target ? editPrompt(target, text) : text });
  }

  protected async answer(item: ChatItem, content: string, summary?: string): Promise<void> {
    if (this.busy() || (item.kind !== 'ask' && item.kind !== 'spec')) return;
    this.patch(item.id, { answered: summary ?? content });
    await this.run({ answer: { toolUseId: item.toolUseId, content } });
  }

  protected setOutcome(item: ChatItem, outcome: ProposalOutcome): void {
    const before = item.kind === 'proposal' && item.outcome?.kind === 'applied' ? item.outcome : null;
    let next = outcome;
    const page = this.ws.pendingPageId();
    if (outcome.kind === 'applied' && !before && page) {
      // A page of the plan was being built: it counts as built now, and goes back to "to do" if the change is undone.
      this.ws.pendingPageId.set(null);
      next = { ...outcome, pageId: page };
      void this.ws.markPage(page, 'built');
    } else if (outcome.kind === 'applied' && before?.pageId) {
      next = { ...outcome, pageId: before.pageId };
      void this.ws.markPage(before.pageId, outcome.undone ? 'todo' : 'built');
    }
    this.patch(item.id, { outcome: next });
    this.historyVersion.update((v) => v + 1);
  }

  /** A change was undone or put back from the history list or the buttons below: update the card for it, and the plan. */
  protected onChange(e: ChangeEvent): void {
    for (const item of this.items()) {
      if (item.kind !== 'proposal' || item.outcome?.kind !== 'applied' || item.outcome.result.id !== e.id) continue;
      const outcome = { ...item.outcome, undone: e.kind === 'undo' ? 'Undone from the history.' : undefined };
      this.patch(item.id, { outcome });
      if (item.outcome.pageId) void this.ws.markPage(item.outcome.pageId, e.kind === 'undo' ? 'todo' : 'built');
    }
    this.historyVersion.update((v) => v + 1);
  }

  /** The newest changes, for the Undo and Redo buttons under the message box. */
  protected readonly changes = signal<HistoryEntry[]>([]);
  protected readonly canUndo = computed(() => this.changes().some((c) => !c.undoneAt));
  protected readonly canRedo = computed(() => this.changes().some((c) => !!c.undoneAt));
  protected readonly changing = signal(false);

  private async loadChanges(): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    try {
      this.changes.set((await this.api.request<{ history: HistoryEntry[] }>('GET', `/api/projects/history?path=${encodeURIComponent(root)}`)).history);
    } catch {
      this.changes.set([]);
    }
  }

  /** Undoes the latest change that is still in place. */
  protected async undoLatest(): Promise<void> {
    await this.step('undo');
  }

  protected async redoLatest(): Promise<void> {
    await this.step('redo');
  }

  private async step(kind: 'undo' | 'redo'): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root || this.changing()) return;
    this.changing.set(true);
    try {
      const url = kind === 'undo' ? '/api/projects/undo' : '/api/projects/redo';
      const r = await this.api.request<UndoResult | RedoResult>('POST', url, { path: root });
      const skipped = r.skipped.length ? (kind === 'undo' ? ` Left alone because you changed them since: ${r.skipped.map((s) => s.path).join(', ')}.` : ` Nothing was put back. ${r.skipped[0].reason}`) : '';
      this.push({ kind: 'assistant', text: `${kind === 'undo' ? 'Undone' : 'Put back'}: ${r.summary ?? 'the last change'}.${skipped}` });
      if (kind === 'undo' || !r.skipped.length) this.onChange({ id: r.id, kind });
    } catch (e) {
      this.push({ kind: 'error', text: e instanceof Error ? e.message : 'Could not do that.' });
    } finally {
      this.changing.set(false);
    }
  }

  protected stop(): void {
    this.controller?.abort();
  }

  protected async newConversation(): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root || this.busy()) return;
    try {
      await this.ws.openProject(root, null);
      this.items.set([]);
      this.waiting.set(false);
      this.tokens.set({ input: 0, output: 0 });
    } catch (e) {
      this.push({ kind: 'error', text: e instanceof Error ? e.message : 'Could not start again.' });
    }
  }

  private async run(body: { text?: string; answer?: { toolUseId: string; content: string } }): Promise<void> {
    const sessionId = this.ws.sessionId();
    if (!sessionId) return;
    this.busy.set(true);
    this.waiting.set(false);
    this.status.set('Thinking');
    this.elapsed.set(0);
    const startedAt = Date.now();
    this.elapsedTimer = setInterval(() => this.elapsed.set((Date.now() - startedAt) / 1000), 1000);
    this.controller = new AbortController();
    try {
      for await (const event of this.api.stream(`/api/sessions/${sessionId}/messages`, body, this.controller.signal)) this.handle(event);
    } catch (e) {
      this.push({ kind: 'error', text: e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong.' });
    } finally {
      if (this.elapsedTimer) clearInterval(this.elapsedTimer);
      this.elapsedTimer = null;
      this.busy.set(false);
      this.status.set('');
      this.controller = null;
    }
  }

  private handle(e: AgentEvent): void {
    switch (e.type) {
      case 'status':
        this.status.set(e.message);
        break;
      case 'text': {
        const last = this.items().at(-1);
        if (last?.kind === 'assistant') this.patch(last.id, { text: last.text + e.delta });
        else this.push({ kind: 'assistant', text: e.delta });
        break;
      }
      case 'ask':
        this.push({ kind: 'ask', toolUseId: e.toolUseId, intro: e.intro, questions: e.questions });
        break;
      case 'spec':
        this.push({ kind: 'spec', toolUseId: e.toolUseId, title: e.title, markdown: e.markdown });
        break;
      case 'proposal':
        this.push({
          kind: 'proposal',
          toolUseId: e.toolUseId,
          summary: e.summary,
          files: e.files,
          findings: e.findings,
          assumptions: e.assumptions,
          nextSteps: e.nextSteps,
          previewRoute: e.previewRoute,
        });
        break;
      case 'error':
        this.push({ kind: 'error', text: e.message });
        break;
      case 'usage':
        this.tokens.update((t) => ({ input: t.input + e.input, output: t.output + e.output }));
        break;
      case 'done':
        this.waiting.set(e.waiting);
        break;
    }
  }

  private push(item: DistributiveOmit<ChatItem, 'id'>): void {
    this.items.update((list) => [...list, { ...item, id: this.nextId++ } as ChatItem]);
    this.scrollSoon();
  }

  private patch(id: number, change: Partial<Record<string, unknown>>): void {
    this.items.update((list) => list.map((i) => (i.id === id ? ({ ...i, ...change } as ChatItem) : i)));
    this.scrollSoon();
  }

  private scrollSoon(): void {
    requestAnimationFrame(() => this.bottom()?.nativeElement.scrollIntoView({ block: 'end', behavior: 'smooth' }));
  }
}

type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;
