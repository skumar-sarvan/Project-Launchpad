import { ChangeDetectionStrategy, Component, HostListener, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, ApiService } from './core/api.service';
import type { AskItem } from './core/chat';
import type { PageKind, Plan, PlannerEvent, SetupEvent, SkillSummary } from './core/models';
import { ANGULAR_CHOICES, type SetupState, applySetupEvent, projectNameProblem, startSetup, versionProblem } from './core/setup-state';
import { Questions } from './questions';
import { Store } from './store';

type Stage = 'describe' | 'planning' | 'review' | 'creating';

interface Library {
  id: string;
  label: string;
  note: string;
}

const BASE_LIBRARIES: Library[] = [
  { id: 'corekit', label: 'CoreKit controls', note: 'Form fields, selects, pickers, dialogs and navigation. Installed and set up for you. Needs your CoreKit sign-in.' },
  { id: 'none', label: 'Plain Angular', note: 'Standard Angular only. Nothing extra is installed.' },
];

const IDEAS = [
  'A booking portal for a physio clinic: patients book and staff manage the diary',
  'An internal tool to track equipment loans, with an admin area',
  'A customer onboarding app with a multi-step form and a review page',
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

interface CkModule {
  id: string;
  package: string;
  label: string;
  description: string;
  required: boolean;
  default: boolean;
  note?: string;
}

type Line = { id: number; kind: 'user' | 'assistant' | 'error'; text: string } | ({ id: number } & AskItem);

/** Starting a new project: describe it, answer a few questions, edit the plan, choose a folder, create it. */
@Component({
  selector: 'lp-new-project',
  imports: [FormsModule, Questions],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .steps {
      display: flex;
      gap: 6px;
      margin-bottom: 24px;
      color: var(--muted);
      font-size: 13px;
    }
    .steps span.on {
      color: var(--ink);
      font-weight: 600;
    }
    .box {
      padding: 18px;
    }
    .opts {
      display: grid;
      gap: 8px;
    }
    .opt {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--panel);
      text-align: start;
    }
    .opt.on {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .opt .mark {
      flex: none;
      width: 16px;
      height: 16px;
      margin-top: 3px;
      border: 1.5px solid var(--line);
      border-radius: 50%;
    }
    .opt.on .mark {
      border: 5px solid var(--accent);
    }
    textarea.input {
      min-height: 110px;
      resize: vertical;
    }
    .g2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .pg {
      display: grid;
      grid-template-columns: 1.1fr 1fr 120px 2fr auto;
      gap: 8px;
      align-items: center;
      padding: 8px 12px;
      border-top: 1px solid var(--line);
    }
    .pg:first-child {
      border-top: 0;
    }
    .fl {
      display: block;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .err {
      color: var(--bad);
      font-size: 12px;
      margin-top: 4px;
    }
    .st {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 0;
      color: var(--muted);
    }
    .st.done,
    .st.running {
      color: var(--ink);
    }
    .st .d {
      width: 16px;
      text-align: center;
    }
    pre.log {
      max-height: 14rem;
      margin: 10px 0 0;
      padding: 10px 12px;
      overflow: auto;
      border-radius: 8px;
      background: var(--soft);
      white-space: pre-wrap;
    }
    .bub {
      padding: 9px 13px;
      border-radius: 12px;
      background: var(--soft);
      max-width: 92%;
    }
    .bub.u {
      align-self: flex-end;
      background: var(--accent);
      color: var(--accent-ink);
    }
    @media (max-width: 760px) {
      .g2,
      .pg {
        grid-template-columns: 1fr;
      }
    }
  `,
  template: `
    <div class="page">
      <button type="button" class="btn ghost sm" style="margin-bottom: 8px" (click)="leave()">← Projects</button>
      <h1 class="h1">Start a new project</h1>
      <div class="steps" aria-label="Progress">
        <span [class.on]="stage() === 'describe'">1 Describe</span> ›
        <span [class.on]="stage() === 'planning'">2 Questions</span> ›
        <span [class.on]="stage() === 'review'">3 Plan</span> ›
        <span [class.on]="stage() === 'creating'">4 Create</span>
      </div>

      @if (error()) {
        <div class="notice bad" role="alert" style="margin-bottom: 14px">{{ error() }}</div>
      }

      @switch (stage()) {
        <!-- ===== 1. Describe ===== -->
        @case ('describe') {
          <div class="card box">
            <label class="fl" for="idea">What do you want to build?</label>
            <textarea id="idea" class="input" placeholder="In your own words. A rough idea is fine, the assistant asks the rest." [ngModel]="idea()" (ngModelChange)="idea.set($event)"></textarea>
            <div class="chips" style="margin-top: 10px">
              @for (i of ideas; track i) { <button type="button" class="chip" (click)="idea.set(i)">{{ i }}</button> }
            </div>

            <div class="g2" style="margin-top: 20px">
              <div>
                <div class="fl">UI library</div>
                <div class="opts">
                  @for (l of libraries(); track l.id) {
                    <button type="button" class="opt" [class.on]="library() === l.id" (click)="library.set(l.id)">
                      <span class="mark"></span>
                      <span><strong>{{ l.label }}</strong><br /><span class="muted">{{ l.note }}</span></span>
                    </button>
                  }
                </div>
              </div>
              <div>
                <div class="fl">Where should it go?</div>
                @if (folder(); as f) {
                  <div class="notice">
                    <span style="min-width: 0; overflow: hidden; text-overflow: ellipsis"><code>{{ f.path }}</code>@if (f.subfolder) { <br /><span class="muted">The project is made in a new folder inside it.</span> }</span>
                    <span class="sp"></span>
                    <button type="button" class="btn sm" (click)="chooseFolder()">Change</button>
                  </div>
                } @else if (picking()) {
                  <div class="notice"><span class="spin"></span> A folder window has opened.<span class="sp"></span><button type="button" class="btn sm" (click)="cancelPick()">Cancel</button></div>
                } @else {
                  <button type="button" class="btn" (click)="chooseFolder()">Choose a folder…</button>
                }
              </div>
            </div>

            @if (library() === 'corekit' && ckModules().length) {
              <div style="margin-top: 20px">
                <div class="fl">CoreKit modules to install</div>
                <div class="opts">
                  @for (m of ckModules(); track m.id) {
                    <button type="button" class="opt" [class.on]="m.required || picked().has(m.id)" [disabled]="m.required" [attr.aria-pressed]="m.required || picked().has(m.id)" (click)="toggleModule(m)">
                      <span class="mark" style="border-radius: 4px"></span>
                      <span>
                        <strong>{{ m.label }}</strong> <code class="muted">{{ m.package }}</code>@if (m.required) { <span class="tag" style="margin-left: 6px">Always included</span> }<br />
                        <span class="muted">{{ m.description }}</span>
                        @if (m.note && (m.required || picked().has(m.id))) { <br /><span class="muted" style="font-size: 12px">{{ m.note }}</span> }
                      </span>
                    </button>
                  }
                </div>
              </div>
            }

            <div style="display: flex; align-items: center; gap: 10px; margin-top: 22px">
              <button type="button" class="btn pri" [disabled]="!canPlan()" (click)="startPlanning()">Plan it with AI</button>
              @if (!store.ready()) {
                <span class="muted">Set up Claude Code in Settings to plan with AI.</span>
              }
              <span class="sp"></span>
              <button type="button" class="btn ghost" (click)="stage.set('describe'); quick.set(!quick())">{{ quick() ? 'Hide quick start' : 'Skip the AI: quick start' }}</button>
            </div>

            @if (quick()) {
              <div class="g2" style="margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--line)">
                <div>
                  <label class="fl" for="qn">Project name</label>
                  <input id="qn" class="input" autocomplete="off" spellcheck="false" [ngModel]="quickName()" (ngModelChange)="quickName.set($event)" />
                  @if (quickName() && nameProblem(quickName())) { <div class="err">{{ nameProblem(quickName()) }}</div> }
                </div>
                <div>
                  <label class="fl" for="qv">Angular version</label>
                  <select id="qv" class="input" [ngModel]="quickVersion()" (ngModelChange)="quickVersion.set($event)">
                    @for (v of versions; track v.value) { <option [value]="v.value">{{ v.label }}</option> }
                  </select>
                </div>
              </div>
              <button type="button" class="btn" style="margin-top: 12px" [disabled]="!folder() || !!nameProblem(quickName())" (click)="quickCreate()">Create the project</button>
            }
          </div>
        }

        <!-- ===== 2. Questions ===== -->
        @case ('planning') {
          <div style="display: flex; flex-direction: column; gap: 12px">
            @for (l of lines(); track l.id) {
              @switch (l.kind) {
                @case ('user') { <div class="bub u">{{ $any(l).text }}</div> }
                @case ('assistant') { <div class="bub">{{ $any(l).text }}</div> }
                @case ('error') { <div class="notice bad">{{ $any(l).text }}</div> }
                @case ('ask') { <lp-questions [item]="$any(l)" (answer)="answer($any(l), $event.content)" /> }
              }
            }
            @if (busy()) {
              <div class="notice" role="status"><span class="spin"></span> {{ status() }}… <span class="sp"></span><button type="button" class="btn sm ghost" (click)="stop()">Stop</button></div>
            }
            @if (!busy() && !plan() ) {
              <div><button type="button" class="btn" (click)="reset()">Start again</button></div>
            }
          </div>
        }

        <!-- ===== 3. Review the plan ===== -->
        @case ('review') {
          @if (plan(); as p) {
            <div class="card box">
              <div class="g2">
                <div>
                  <label class="fl" for="pn">Project name</label>
                  <input id="pn" class="input" autocomplete="off" spellcheck="false" [ngModel]="p.name" (ngModelChange)="patch({ name: $event })" />
                  @if (touched() && nameProblem(p.name)) { <div class="err">{{ nameProblem(p.name) }}</div> }
                </div>
                <div>
                  <label class="fl" for="pv">Angular version</label>
                  <input id="pv" class="input" autocomplete="off" [ngModel]="p.angularVersion" (ngModelChange)="patch({ angularVersion: $event })" />
                  @if (touched() && versionIssue(p.angularVersion)) { <div class="err">{{ versionIssue(p.angularVersion) }}</div> }
                </div>
              </div>
              <label class="fl" for="pt" style="margin-top: 12px">Title</label>
              <input id="pt" class="input" [ngModel]="p.title" (ngModelChange)="patch({ title: $event })" />
              <label class="fl" for="ps" style="margin-top: 12px">Summary</label>
              <textarea id="ps" class="input" rows="3" [ngModel]="p.summary" (ngModelChange)="patch({ summary: $event })"></textarea>
              <div class="muted" style="margin-top: 8px">Library: <strong style="color: var(--ink)">{{ p.library === 'corekit' ? 'CoreKit' : p.library === 'none' ? 'Plain Angular' : p.library }}</strong>@if (p.library === 'corekit' && moduleLabels()) { · Modules: <strong style="color: var(--ink)">{{ moduleLabels() }}</strong> }</div>
            </div>

            <div class="label">Pages · {{ p.pages.length }}</div>
            <div class="card">
              @for (pg of p.pages; track pg.id; let i = $index) {
                <div class="pg">
                  <input class="input" aria-label="Page name" [ngModel]="pg.name" (ngModelChange)="patchPage(i, { name: $event })" />
                  <input class="input" aria-label="Address" [ngModel]="pg.route" (ngModelChange)="patchPage(i, { route: $event })" />
                  <select class="input" aria-label="Kind" [ngModel]="pg.kind" (ngModelChange)="patchPage(i, { kind: $event })">
                    @for (k of kinds; track k.value) { <option [value]="k.value">{{ k.label }}</option> }
                  </select>
                  <input class="input" aria-label="What it does" [ngModel]="pg.description" (ngModelChange)="patchPage(i, { description: $event })" />
                  <button type="button" class="btn sm ghost danger" [attr.aria-label]="'Remove ' + pg.name" (click)="removePage(i)">Remove</button>
                </div>
              }
            </div>
            <div style="margin-top: 8px"><button type="button" class="btn sm" (click)="addPage()">＋ Add a page</button></div>
            @if (touched() && pagesIssue()) { <div class="err">{{ pagesIssue() }}</div> }

            @if (p.features.length) {
              <div class="label">Features</div>
              <ul style="margin: 0; padding-left: 18px">
                @for (f of p.features; track $index) { <li>{{ f }}</li> }
              </ul>
            }

            <div class="label">Not right yet?</div>
            <form class="field" (ngSubmit)="askForChanges()">
              <input name="chg" autocomplete="off" aria-label="Ask for changes" placeholder="For example: add a reports page, drop the settings page" [ngModel]="changes()" (ngModelChange)="changes.set($event)" />
              <button type="submit" class="btn" [disabled]="!changes().trim() || busy()">Ask for changes</button>
            </form>

            <div style="display: flex; gap: 8px; margin-top: 22px; align-items: center">
              <button type="button" class="btn pri" (click)="create()">Create the project</button>
              <button type="button" class="btn" (click)="reset()">Start again</button>
              @if (!folder()) { <span class="muted">Choose a folder first.</span> }
            </div>
          }
        }

        <!-- ===== 4. Creating ===== -->
        @case ('creating') {
          <div class="card box">
            @for (s of job().steps; track s.id) {
              <div class="st" [class.done]="s.state === 'done'" [class.running]="s.state === 'running'">
                <span class="d">@if (s.state === 'running') { <span class="spin"></span> } @else if (s.state === 'done') { ✓ } @else if (s.state === 'failed') { ✕ } @else { · }</span>
                {{ s.label }}
              </div>
            }

            @if (job().failure; as f) {
              <div class="notice bad" role="alert" style="margin-top: 14px; display: block">
                <strong>{{ f.title }}</strong>
                <p style="margin: 4px 0">{{ f.message }}</p>
                <p style="margin: 0 0 8px"><strong>What to do:</strong> {{ f.fix }}</p>
                <div style="display: flex; gap: 8px; flex-wrap: wrap">
                  @if (f.needsLogin) { <button type="button" class="btn pri" [disabled]="running()" (click)="signIn()">Sign in to CoreKit</button> }
                  @if (f.canRetry) { <button type="button" class="btn" [disabled]="running()" (click)="retry()">Try again</button> }
                  @if (f.root && f.log && store.ready()) { <button type="button" class="btn" (click)="store.fixBuildWithAssistant(f.root, f.log)">Ask the assistant to fix it</button> }
                  @if (f.root) { <button type="button" class="btn" (click)="openRoot(f.root)">Open the project anyway</button> }
                  <button type="button" class="btn ghost" (click)="stage.set(plan() ? 'review' : 'describe')">Back</button>
                </div>
              </div>
              @if (f.log) { <details style="margin-top: 10px"><summary class="muted">Show details</summary><pre class="log">{{ f.log }}</pre></details> }
            } @else if (job().done; as d) {
              <div class="notice" style="margin-top: 14px; display: block">
                <strong>✓ The project is ready.</strong>
                @for (n of d.notes; track n) { <p class="muted" style="margin: 4px 0 0">{{ n }}</p> }
                @for (w of d.warnings; track w) { <p style="margin: 4px 0 0; color: var(--warn)">{{ w }}</p> }
                <button type="button" class="btn pri" style="margin-top: 12px" (click)="openRoot(d.root)">Start building pages</button>
              </div>
            } @else if (job().log.length) {
              <details style="margin-top: 10px"><summary class="muted">Show details</summary><pre class="log">{{ job().log.join('\\n') }}</pre></details>
            }
          </div>
        }
      }
    </div>
  `,
})
export class NewProject implements OnInit, OnDestroy {
  protected readonly store = inject(Store);
  private readonly api = inject(ApiService);

  protected readonly ideas = IDEAS;
  protected readonly kinds = KINDS;
  protected readonly versions = ANGULAR_CHOICES;
  protected readonly stage = signal<Stage>('describe');
  protected readonly idea = signal('');
  protected readonly library = signal('corekit');
  protected readonly libraries = signal<Library[]>(BASE_LIBRARIES);
  /** The CoreKit modules that can be installed, and which are ticked. CK Controls is always included. */
  protected readonly ckModules = signal<CkModule[]>([]);
  protected readonly picked = signal<ReadonlySet<string>>(new Set(['controls', 'auth']));
  protected readonly moduleIds = computed(() => this.ckModules().filter((m) => m.required || this.picked().has(m.id)).map((m) => m.id));
  protected readonly moduleLabels = computed(() => this.ckModules().filter((m) => m.required || this.picked().has(m.id)).map((m) => m.label).join(', '));
  protected readonly folder = signal<{ path: string; subfolder: boolean } | null>(null);
  protected readonly picking = signal(false);
  protected readonly error = signal('');
  protected readonly touched = signal(false);
  protected readonly quick = signal(false);
  protected readonly quickName = signal('my-app');
  protected readonly quickVersion = signal('22.3');
  protected readonly lines = signal<Line[]>([]);
  protected readonly busy = signal(false);
  protected readonly status = signal('');
  protected readonly plan = signal<Plan | null>(null);
  protected readonly changes = signal('');
  protected readonly job = signal<SetupState>(startSetup('create'));
  protected readonly running = signal(false);
  protected readonly canPlan = computed(() => this.store.ready() && !!this.folder() && !this.busy());

  private sessionId: string | null = null;
  private planToolUseId: string | null = null;
  private nextId = 1;
  private controller: AbortController | null = null;
  private pickAbort: AbortController | null = null;
  private lastRun: { url: string; body: unknown } | null = null;

  constructor() {
    effect(() => this.store.working.set(this.busy() || this.running()));
  }

  ngOnInit(): void {
    void this.loadLibraries();
  }

  ngOnDestroy(): void {
    this.store.working.set(false);
    this.controller?.abort();
    this.pickAbort?.abort();
  }

  /** Planning or creating a project is under way: a refresh or a closed tab would interrupt it, so the browser asks first. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.busy() && !this.running()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  protected leave(): void {
    if (!this.store.go(this.store.project() ? 'pages' : 'projects')) return;
    this.controller?.abort();
  }

  protected toggleModule(m: CkModule): void {
    if (m.required) return;
    this.picked.update((s) => {
      const next = new Set(s);
      if (next.has(m.id)) next.delete(m.id);
      else next.add(m.id);
      return next;
    });
  }

  private async loadLibraries(): Promise<void> {
    try {
      const mods = await this.api.request<{ modules: CkModule[] }>('GET', '/api/ck-modules');
      this.ckModules.set(mods.modules);
      this.picked.set(new Set(mods.modules.filter((m) => m.default).map((m) => m.id)));
    } catch {
      /* without the list, the server's defaults apply */
    }
    try {
      const res = await this.api.request<{ skills: SkillSummary[] }>('GET', '/api/skills');
      const list = [...BASE_LIBRARIES];
      for (const s of res.skills) if (s.id !== 'corekit' && s.library && !s.house && !s.bundled) list.push({ id: s.id, label: s.name, note: 'Taught to Launchpad. The assistant sets it up as your first task.' });
      this.libraries.set(list);
    } catch {
      /* the two built-in choices stay */
    }
  }

  protected nameProblem(name: string): string | null {
    return projectNameProblem(name);
  }

  protected versionIssue(v: string): string | null {
    return versionProblem(v);
  }

  protected pagesIssue(): string | null {
    const pages = this.plan()?.pages ?? [];
    if (!pages.length) return 'Add at least one page.';
    if (pages.some((p) => !p.name.trim() || !p.route.trim())) return 'Every page needs a name and an address.';
    return null;
  }

  // ---- 1. Folder and idea ----

  protected async chooseFolder(): Promise<void> {
    this.error.set('');
    this.picking.set(true);
    this.pickAbort = new AbortController();
    try {
      const path = await this.store.chooseFolder(this.pickAbort.signal);
      if (!path) return;
      const info = await this.api.request<{ kind: string; root: string; isEmpty: boolean; suggestedName: string }>('POST', '/api/projects/inspect', { path });
      if (info.kind === 'ready' || info.kind === 'needs-library') {
        this.error.set('That folder is already an Angular project. Choose an empty folder, or a folder to put the new project in. To work on an existing project, use "Open a project".');
        return;
      }
      this.folder.set({ path: info.root, subfolder: !info.isEmpty });
      if (info.suggestedName) this.quickName.set(info.suggestedName);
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

  // ---- 2. The planner's questions ----

  protected async startPlanning(): Promise<void> {
    if (this.busy()) return;
    this.error.set('');
    try {
      this.sessionId = (await this.api.request<{ sessionId: string }>('POST', '/api/plans')).sessionId;
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not start planning.');
      return;
    }
    const text = this.idea().trim();
    this.lines.set(text ? [{ id: this.nextId++, kind: 'user', text }] : []);
    const lib = this.libraries().find((l) => l.id === this.library());
    const modules = this.library() === 'corekit' && this.moduleLabels() ? ` They also chose these CoreKit modules to install: ${this.moduleLabels()}. Plan pages that use them (for example sign-in pages when CK Auth is chosen, and list pages when CK Grid is chosen).` : '';
    const hint = `The developer already chose the UI library: ${lib?.label ?? this.library()} (library id "${this.library()}"). Use that library in the plan.${modules}`;
    this.stage.set('planning');
    await this.run({ text: text ? `${text}\n\n${hint}` : hint });
  }

  protected async answer(line: Line, content: string): Promise<void> {
    if (this.busy() || !('toolUseId' in line)) return;
    this.lines.update((all) => all.map((l) => (l.id === line.id ? ({ ...l, answered: content } as Line) : l)));
    await this.run({ answer: { toolUseId: line.toolUseId, content } });
  }

  protected async askForChanges(): Promise<void> {
    const text = this.changes().trim();
    if (!text || !this.planToolUseId || this.busy()) return;
    this.changes.set('');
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
        if (last?.kind === 'assistant') this.lines.update((all) => all.map((l) => (l.id === last.id ? ({ ...l, text: (l as { text: string }).text + e.delta } as Line) : l)));
        else this.push({ kind: 'assistant', text: e.delta });
        break;
      }
      case 'ask':
        this.push({ kind: 'ask', toolUseId: e.toolUseId, intro: e.intro, questions: e.questions });
        break;
      case 'plan':
        this.plan.set({ ...structuredClone(e.plan), library: this.library() });
        this.planToolUseId = e.toolUseId;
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
  }

  protected reset(): void {
    this.controller?.abort();
    this.stage.set('describe');
    this.lines.set([]);
    this.plan.set(null);
    this.planToolUseId = null;
    this.sessionId = null;
    this.error.set('');
  }

  // ---- 3. Edit the plan ----

  protected patch(change: Partial<Plan>): void {
    this.plan.update((p) => (p ? { ...p, ...change } : p));
  }

  protected patchPage(i: number, change: Partial<Plan['pages'][number]>): void {
    this.plan.update((p) => (p ? { ...p, pages: p.pages.map((pg, idx) => (idx === i ? { ...pg, ...change } : pg)) } : p));
  }

  protected addPage(): void {
    this.plan.update((p) => {
      if (!p) return p;
      const n = p.pages.length + 1;
      return { ...p, pages: [...p.pages, { id: `page-${n}`, name: `Page ${n}`, route: `/page-${n}`, kind: 'other' as PageKind, description: '' }] };
    });
  }

  protected removePage(i: number): void {
    this.plan.update((p) => (p ? { ...p, pages: p.pages.filter((_, idx) => idx !== i) } : p));
  }

  // ---- 4. Create ----

  protected create(): void {
    this.touched.set(true);
    const f = this.folder();
    const p = this.plan();
    if (!p) return;
    if (!f) {
      this.error.set('Choose where the project should go first.');
      return;
    }
    if (projectNameProblem(p.name) || versionProblem(p.angularVersion) || this.pagesIssue()) return;
    this.error.set('');
    const plan: Plan = { ...p, features: p.features.map((x) => x.trim()).filter(Boolean) };
    void this.start('/api/plans/create', { folder: f.path, subfolder: f.subfolder, plan, ...(plan.library === 'corekit' && this.ckModules().length ? { modules: this.moduleIds() } : {}) }, plan.library === 'corekit');
  }

  /** Quick start: no AI, no plan. */
  protected quickCreate(): void {
    const f = this.folder();
    if (!f) return;
    void this.start('/api/projects/create', { path: f.path, name: this.quickName().trim(), angularVersion: this.quickVersion(), subfolder: f.subfolder, ...(this.ckModules().length ? { modules: this.moduleIds() } : {}) }, true);
  }

  private async start(url: string, body: unknown, coreKit: boolean): Promise<void> {
    this.stage.set('creating');
    this.lastRun = { url, body };
    await this.job_run(url, body, startSetup('create', coreKit));
  }

  private async job_run(url: string, body: unknown, from: SetupState): Promise<SetupState> {
    this.running.set(true);
    let state = from;
    this.job.set(state);
    try {
      for await (const event of this.api.stream<SetupEvent>(url, body)) {
        state = applySetupEvent(state, event);
        this.job.set(state);
      }
    } catch (e) {
      state = { ...state, failure: { type: 'failed', step: 'create', title: 'The connection to Launchpad was lost', message: e instanceof Error ? e.message : 'Something went wrong.', fix: 'Check that Launchpad is still running in the terminal, then try again.', canRetry: false, root: null, log: '' } };
      this.job.set(state);
    } finally {
      this.running.set(false);
    }
    return state;
  }

  protected async retry(known?: { step: string; root: string | null }): Promise<void> {
    const failure = known ?? this.job().failure;
    if (!failure || !this.lastRun) return;
    // Before anything was created the same job runs again. After that, only the rest is done.
    if (failure.step === 'access' || !failure.root) {
      await this.job_run(this.lastRun.url, this.lastRun.body, startSetup('create', this.plan()?.library !== 'none'));
    } else {
      await this.job_run('/api/projects/setup-ck', { path: failure.root }, startSetup('ck'));
    }
  }

  /** Signs in (Microsoft's own window opens), then carries on with what the missing sign-in stopped. */
  protected async signIn(): Promise<void> {
    const failure = this.job().failure;
    const root = failure?.root;
    if (!failure || !root) return;
    const state = await this.job_run('/api/projects/ck-login', { path: root }, startSetup('login'));
    if (state.done) await this.retry({ step: failure.step, root });
  }

  protected async openRoot(root: string): Promise<void> {
    try {
      await this.store.openProject(root);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not open the project.');
    }
  }
}

type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;
