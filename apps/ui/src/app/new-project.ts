import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, ApiService } from './api.service';
import { AskCard } from './ask-card';
import type { AskItem } from './chat';
import { CreateForm } from './create-form';
import { JobPanel } from './job-panel';
import { MarkdownPipe } from './markdown.pipe';
import type { PageKind, Plan, PlannerEvent, SkillSummary } from './models';
import { ANGULAR_CHOICES, projectNameProblem, versionProblem } from './setup-state';
import { Workspace } from './workspace';

const BASE_LIBRARIES = [
  { id: 'corekit', label: 'CoreKit controls (@ck-core/ck-controls)', note: 'Form fields, selects, date and time pickers, upload, dialogs, toasts and side navigation. Installed and set up for you. Needs your CoreKit sign-in.' },
  { id: 'none', label: 'Plain Angular (no UI library)', note: 'Standard Angular only. Nothing extra is installed.' },
];

type Stage = 'folder' | 'library' | 'describe' | 'planning' | 'review' | 'quick' | 'creating';

const EXAMPLES = [
  'A booking portal for a physio clinic: patients book and staff manage the diary',
  'An internal tool to track equipment loans, with an admin area',
  'A customer onboarding app with a multi-step form and a review page',
  'A dashboard that shows sales by region, with a filter and an export',
];

const KINDS: { value: PageKind; label: string }[] = [
  { value: 'list', label: 'List' },
  { value: 'form', label: 'Form' },
  { value: 'detail', label: 'Detail' },
  { value: 'wizard', label: 'Wizard' },
  { value: 'dashboard', label: 'Dashboard' },
  { value: 'auth', label: 'Sign in' },
  { value: 'settings', label: 'Settings' },
  { value: 'other', label: 'Other' },
];

type Line = { id: number; kind: 'user'; text: string } | { id: number; kind: 'assistant'; text: string } | { id: number; kind: 'error'; text: string } | ({ id: number } & AskItem);

/**
 * Starting a new project. The developer describes it, the planner asks a few questions and proposes a plan
 * (pages, library, Angular version), the developer edits the plan, chooses a folder, and Launchpad creates the project.
 */
@Component({
  selector: 'app-new-project',
  imports: [FormsModule, AskCard, CreateForm, JobPanel, MarkdownPipe],
  templateUrl: './new-project.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewProject implements OnInit, OnDestroy {
  protected readonly ws = inject(Workspace);
  private readonly api = inject(ApiService);

  protected readonly examples = EXAMPLES;
  protected readonly kinds = KINDS;
  protected readonly angularChoices = ANGULAR_CHOICES;
  protected readonly stage = signal<Stage>('folder');
  /** The UI library chosen in step 2. The plan is made for it. */
  protected readonly chosenLibrary = signal('corekit');
  protected readonly lines = signal<Line[]>([]);
  protected readonly busy = signal(false);
  protected readonly status = signal('');
  protected readonly libraries = signal<{ id: string; label: string; note: string }[]>(BASE_LIBRARIES);
  protected readonly folder = signal<{ path: string; subfolder: boolean } | null>(null);
  protected readonly picking = signal(false);
  protected readonly error = signal('');
  protected readonly touched = signal(false);
  protected idea = '';
  protected changes = '';
  /** The plan being edited. Replaced whenever the planner proposes a new one. */
  protected plan: Plan | null = null;
  protected readonly planVersion = signal(0);
  protected readonly createBody = signal<unknown>(null);
  protected readonly quickBody = signal<unknown>(null);
  protected readonly quickDefault = signal('my-app');

  private sessionId: string | null = null;
  private planToolUseId: string | null = null;
  private nextId = 1;
  private controller: AbortController | null = null;
  private pickAbort: AbortController | null = null;
  private readonly bottom = viewChild<ElementRef<HTMLElement>>('bottom');

  protected readonly usesCoreKit = computed(() => (this.planVersion(), this.plan?.library === 'corekit'));
  protected readonly canPlan = computed(() => !this.ws.needsKey());

  ngOnInit(): void {
    const preset = this.ws.folderPreset();
    if (preset) {
      this.ws.folderPreset.set(null);
      this.folder.set({ path: preset.folder, subfolder: preset.subfolder });
      this.quickDefault.set(preset.suggestedName);
    }
    void this.loadLibraries();
  }

  ngOnDestroy(): void {
    this.controller?.abort();
    this.pickAbort?.abort();
  }

  private async loadLibraries(): Promise<void> {
    try {
      const res = await this.api.request<{ skills: SkillSummary[] }>('GET', '/api/skills');
      const list = [...BASE_LIBRARIES];
      for (const s of res.skills) if (s.id !== 'corekit' && s.library) list.push({ id: s.id, label: s.name, note: `${s.description} (taught to Launchpad; the assistant sets it up as your first task)` });
      this.libraries.set(list);
    } catch {
      /* the two built-in choices stay */
    }
  }

  protected useExample(text: string): void {
    this.idea = text;
  }

  /* ---- 1. Describe, and the planner's questions ---- */

  protected async startPlanning(): Promise<void> {
    const text = this.idea.trim();
    if (this.busy()) return;
    this.error.set('');
    try {
      this.sessionId = (await this.api.request<{ sessionId: string }>('POST', '/api/plans')).sessionId;
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not start planning.');
      return;
    }
    this.lines.set(text ? [{ id: this.nextId++, kind: 'user', text }] : []);
    const lib = this.libraries().find((l) => l.id === this.chosenLibrary());
    const hint = `The developer already chose the UI library: ${lib?.label ?? this.chosenLibrary()} (library id "${this.chosenLibrary()}"). Use that library in the plan.`;
    this.stage.set('planning');
    await this.run({ text: text ? `${text}

${hint}` : hint });
  }

  protected async answer(line: Line, content: string): Promise<void> {
    if (this.busy() || line.kind !== 'ask') return;
    this.lines.update((all) => all.map((l) => (l.id === line.id ? { ...l, answered: content } : l)));
    await this.run({ answer: { toolUseId: line.toolUseId, content } });
  }

  protected async askForChanges(): Promise<void> {
    const text = this.changes.trim();
    if (!text || !this.planToolUseId || this.busy()) return;
    this.changes = '';
    this.lines.update((all) => [...all, { id: this.nextId++, kind: 'user', text }]);
    this.stage.set('planning');
    await this.run({ answer: { toolUseId: this.planToolUseId, content: `Please change the plan: ${text}` } });
  }

  protected stop(): void {
    this.controller?.abort();
  }

  private async run(body: { text?: string; answer?: { toolUseId: string; content: string } }): Promise<void> {
    if (!this.sessionId) return;
    this.busy.set(true);
    this.status.set('Thinking');
    this.controller = new AbortController();
    try {
      for await (const event of this.api.stream<PlannerEvent>(`/api/plans/${this.sessionId}/messages`, body, this.controller.signal)) this.handle(event);
    } catch (e) {
      this.push({ kind: 'error', text: e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong.' });
    } finally {
      this.busy.set(false);
      this.status.set('');
      this.controller = null;
    }
  }

  private handle(e: PlannerEvent): void {
    switch (e.type) {
      case 'status':
        this.status.set(e.message);
        break;
      case 'text': {
        const last = this.lines().at(-1);
        if (last?.kind === 'assistant') this.lines.update((all) => all.map((l) => (l.id === last.id ? { ...l, text: (l as { text: string }).text + e.delta } : l)) as Line[]);
        else this.push({ kind: 'assistant', text: e.delta });
        break;
      }
      case 'ask':
        this.push({ kind: 'ask', toolUseId: e.toolUseId, intro: e.intro, questions: e.questions });
        break;
      case 'plan':
        this.plan = { ...structuredClone(e.plan), library: this.chosenLibrary() };
        this.planToolUseId = e.toolUseId;
        this.planVersion.update((v) => v + 1);
        this.touched.set(false);
        this.stage.set('review');
        break;
      case 'error':
        this.push({ kind: 'error', text: e.message });
        break;
      default:
        break;
    }
  }

  private push(line: DistributiveOmit<Line, 'id'>): void {
    this.lines.update((all) => [...all, { ...line, id: this.nextId++ } as Line]);
    requestAnimationFrame(() => this.bottom()?.nativeElement.scrollIntoView({ block: 'end', behavior: 'smooth' }));
  }

  /* ---- 2. Edit the plan ---- */

  protected addPage(): void {
    if (!this.plan) return;
    const n = this.plan.pages.length + 1;
    this.plan = { ...this.plan, pages: [...this.plan.pages, { id: `page-${n}`, name: `Page ${n}`, route: `/page-${n}`, kind: 'other', description: '' }] };
    this.planVersion.update((v) => v + 1);
  }

  protected removePage(index: number): void {
    if (!this.plan) return;
    this.plan = { ...this.plan, pages: this.plan.pages.filter((_, i) => i !== index) };
    this.planVersion.update((v) => v + 1);
  }

  protected addFeature(): void {
    if (this.plan) this.plan = { ...this.plan, features: [...this.plan.features, ''] };
    this.planVersion.update((v) => v + 1);
  }

  protected removeFeature(index: number): void {
    if (this.plan) this.plan = { ...this.plan, features: this.plan.features.filter((_, i) => i !== index) };
    this.planVersion.update((v) => v + 1);
  }

  protected trackIndex(index: number): number {
    return index;
  }

  protected nameProblem(): string | null {
    return this.plan ? projectNameProblem(this.plan.name) : null;
  }

  protected versionProblem(): string | null {
    return this.plan ? versionProblem(this.plan.angularVersion) : null;
  }

  protected pagesProblem(): string | null {
    const pages = this.plan?.pages ?? [];
    if (!pages.length) return 'Add at least one page.';
    if (pages.some((p) => !p.name.trim() || !p.route.trim())) return 'Every page needs a name and an address.';
    return null;
  }

  protected folderProblem(): string | null {
    return this.folder() ? null : 'Choose where the project should go.';
  }

  /* ---- 3. Folder, then create ---- */

  /** Opens the computer's folder window, then checks the folder can hold a new project. */
  protected async chooseFolder(): Promise<void> {
    this.error.set('');
    this.picking.set(true);
    this.pickAbort = new AbortController();
    try {
      const path = await this.ws.chooseFolder(this.pickAbort.signal);
      if (!path) return;
      const info = await this.ws.inspect(path);
      if (info.kind === 'ready' || info.kind === 'needs-library') {
        this.error.set('That folder is already an Angular project. Choose an empty folder, or a folder to put the new project in. To work on an existing project, use "Open a project" on the Home page.');
        return;
      }
      this.folder.set({ path: info.root, subfolder: !info.isEmpty });
    } catch (e) {
      if (!(e instanceof ApiError && e.message === 'Cancelled.')) this.error.set(e instanceof Error ? e.message : 'The folder window could not open.');
    } finally {
      this.picking.set(false);
      this.pickAbort = null;
    }
  }

  protected cancelPick(): void {
    this.pickAbort?.abort();
  }

  protected create(): void {
    this.touched.set(true);
    const f = this.folder();
    if (!this.plan || !f || this.nameProblem() || this.versionProblem() || this.pagesProblem()) return;
    const plan: Plan = { ...this.plan, features: this.plan.features.map((x) => x.trim()).filter(Boolean) };
    this.quickBody.set(null);
    this.createBody.set({ folder: f.path, subfolder: f.subfolder, plan });
    this.stage.set('creating');
  }

  /** Quick start: no AI, no plan. Two questions, then the project. */
  protected quickCreate(form: { name: string; angularVersion: string }): void {
    const f = this.folder();
    if (!f) {
      this.error.set('Choose where the project should go first.');
      return;
    }
    this.createBody.set(null);
    this.quickBody.set({ path: f.path, ...form, subfolder: f.subfolder });
    this.stage.set('creating');
  }

  protected openProject(root: string): void {
    void this.ws.openProject(root, 'build');
  }

  protected backFromCreate(): void {
    this.stage.set(this.plan ? 'review' : 'quick');
  }

  protected isPlanCreate(): boolean {
    return this.createBody() !== null;
  }

  protected reset(): void {
    this.controller?.abort();
    this.stage.set(this.folder() ? 'describe' : 'folder');
    this.lines.set([]);
    this.plan = null;
    this.planToolUseId = null;
    this.sessionId = null;
    this.createBody.set(null);
    this.quickBody.set(null);
    this.error.set('');
  }

  protected startQuick(): void {
    this.error.set('');
    this.quickBody.set(null);
    this.stage.set('quick');
  }

  protected readonly stepIndex = computed(() => ({ folder: 0, library: 1, describe: 2, planning: 3, review: 4, quick: 5, creating: 5 })[this.stage()]);
  protected readonly stepNames = ['Folder', 'Library', 'Describe', 'Questions', 'Review the plan', 'Create'];
}

type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;
