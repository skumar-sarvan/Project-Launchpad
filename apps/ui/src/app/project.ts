import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ApiService } from './core/api.service';
import type { A11yReport, CheckItem, ProjectInfo, SkillUpdate } from './core/models';
import type { Job } from './core/setup-state';
import { JobRunner } from './job';
import { Store } from './store';

const RULE_LABELS: Record<string, string> = {
  'img-alt': 'Images without alt text',
  'iframe-title': 'Frames without a title',
  'button-name': 'Buttons without a name',
  'a-name': 'Links without text',
  'link-target': 'Links with no destination',
  'click-keyboard': 'Clicks a keyboard cannot use',
  tabindex: 'Tab order forced',
  autofocus: 'Autofocus',
  'field-label': 'Fields without a label',
  'heading-order': 'Skipped headings',
  'heading-empty': 'Empty headings',
  'h1-count': 'More than one h1',
  'table-headers': 'Tables without headers',
  'focus-outline': 'Focus outline removed',
  'html-lang': 'Page language missing',
};

interface JobRequest {
  job: Job;
  url: string;
  body: unknown;
  label: string;
}

/**
 * Everything about the open project in one place: is it healthy (with a button to fix what is not), which libraries it
 * uses and whether their skills are up to date, an accessibility scan, and the plan with its pages.
 */
@Component({
  selector: 'lp-project',
  imports: [JobRunner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 4px;
    }
    .sec {
      margin: 28px 0 8px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .sec .label {
      margin: 0;
    }
    .main {
      flex: 1;
      min-width: 0;
    }
    .name {
      font-weight: 600;
    }
    .meta {
      color: var(--muted);
      font-size: 13px;
    }
    .dot {
      width: 10px;
      height: 10px;
      margin-top: 6px;
      flex: none;
      border-radius: 50%;
      background: var(--muted);
    }
    .dot.ok {
      background: var(--ok);
    }
    .dot.warn,
    .dot.todo {
      background: var(--warn);
    }
    .dot.fail {
      background: var(--bad);
    }
    .bar {
      height: 4px;
      overflow: hidden;
      background: var(--line);
    }
    .bar > span {
      display: block;
      height: 100%;
      background: var(--ok);
    }
    details.f {
      padding: 10px 16px;
      border-top: 1px solid var(--line);
    }
    details.f:first-child {
      border-top: 0;
    }
    details.f summary {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }
    details.f ul {
      margin: 8px 0;
      padding-left: 18px;
      font-size: 13px;
    }
  `,
  template: `
    <div class="page">
      @if (store.project(); as p) {
        @if (running(); as r) {
          <h1 class="h1">{{ r.label }}</h1>
          <lp-job [job]="r.job" [url]="r.url" [body]="r.body" [usesCoreKit]="usesCoreKit()" doneLabel="Back to the project" backLabel="Back to the project" (finished)="finish()" (back)="finish()" />
        } @else {
          <div class="head">
            <div>
              <h1 class="h1">{{ p.name }}</h1>
              <p class="lead" style="margin: 0"><code>{{ p.root }}</code></p>
            </div>
            <button type="button" class="btn pri" (click)="store.go('pages')">Build a page</button>
          </div>

          <!-- Health -->
          <div class="sec">
            <span class="label">Health</span>
            <span class="sp"></span>
            <button type="button" class="btn sm" [disabled]="loading()" (click)="refresh()">{{ loading() ? 'Checking…' : 'Check again' }}</button>
            <button type="button" class="btn sm" (click)="start({ job: 'build', url: '/api/projects/build-check', body: { path: p.root }, label: 'Checking the project builds' })">Run a build</button>
          </div>
          <div class="card">
            @if (error()) { <div class="row" style="color: var(--bad)">{{ error() }}</div> }
            @for (c of checks(); track c.id) {
              <div class="row" style="align-items: flex-start">
                <span class="dot" [class]="c.status" aria-hidden="true"></span>
                <div class="main">
                  <div class="name">{{ c.label }}<span class="sr"> ({{ statusWord(c) }})</span></div>
                  <div class="meta">{{ c.detail }}</div>
                </div>
                @if (c.action) { <button type="button" class="btn sm" (click)="act(c)">{{ actionLabel(c) }}</button> }
              </div>
            } @empty {
              <div class="row muted">{{ loading() ? 'Checking…' : 'No checks yet.' }}</div>
            }
          </div>

          <!-- Libraries and skill updates -->
          <div class="sec">
            <span class="label">Libraries this project uses</span>
            <span class="sp"></span>
            <button type="button" class="btn sm" (click)="learnProject()">Learn from this project</button>
            <button type="button" class="btn sm" (click)="store.go('skills')">Manage skills</button>
          </div>
          <div class="card" style="padding: 14px 16px">
            <div class="chips">
              @for (s of store.libraries(); track s.id) { <span class="tag a" style="font-size: 13px">{{ s.name }}</span> }
              @empty { <span class="muted">None. The assistant writes plain Angular.</span> }
            </div>
          </div>
          @if (updates().length) {
            <div class="sec"><span class="label">Skill updates</span><span class="sp"></span><span class="muted" style="font-size: 12px">{{ checkingOnline() ? 'Checking the registry…' : onlineChecked() ? 'Checked against the registry' : '' }}</span></div>
            <div class="card">
              @for (u of updates(); track u.id) {
                <div class="row" style="align-items: flex-start">
                  <span class="dot" [class]="dotClass(u)" aria-hidden="true"></span>
                  <div class="main">
                    <div class="name">{{ u.name }} <span class="meta">knows {{ u.knownVersion ?? 'no version' }}, project has {{ u.installedVersion ?? 'none' }}{{ u.latestVersion ? ', registry has ' + u.latestVersion : '' }}</span></div>
                    <div class="meta">{{ u.message }}</div>
                    @if (u.action === 'upgrade-package') { <div class="meta">To upgrade, run <code>npm install {{ u.package }}&#64;latest</code> in the project.</div> }
                  </div>
                  @if (u.action === 'relearn') { <button type="button" class="btn sm" (click)="relearn(u)">Learn it again</button> }
                </div>
              }
            </div>
          }

          <!-- Accessibility -->
          <div class="sec">
            <span class="label">Accessibility</span>
            <span class="sp"></span>
            <button type="button" class="btn sm" [disabled]="scanning()" (click)="scan()">{{ scanning() ? 'Scanning…' : report() ? 'Scan again' : 'Scan the project' }}</button>
          </div>
          <div class="card" style="padding: 14px 16px">
            @if (!report()) {
              <span class="muted">Looks through every page and style for things a screen reader or a keyboard cannot cope with: images without descriptions, buttons without names, fields without labels, skipped headings, tables without headers and removed focus outlines. It reads the code only and changes nothing.</span>
            } @else if (report(); as r) {
              @if (r.total === 0) {
                <div class="notice" style="background: var(--ok-soft)" role="status">No problems found in {{ r.scanned }} files. These checks catch what shows in the code. Testing with a screen reader and the keyboard is still worth doing.</div>
              } @else {
                <div><strong>{{ r.total }}</strong> thing{{ r.total === 1 ? '' : 's' }} to look at in {{ r.files.length }} file{{ r.files.length === 1 ? '' : 's' }} ({{ r.scanned }} checked).</div>
                <div class="chips" style="margin: 10px 0">
                  @for (e of ruleCounts(); track e.rule) { <span class="tag">{{ e.label }}: {{ e.count }}</span> }
                </div>
              }
            }
            @if (scanError()) { <div role="alert" style="color: var(--bad); margin-top: 8px">{{ scanError() }}</div> }
          </div>
          @if (report(); as r) {
            @if (r.total > 0) {
              <div class="card" style="margin-top: 10px">
                @for (f of r.files.slice(0, filesShown()); track f.file) {
                  <details class="f">
                    <summary><code>{{ f.file }}</code> <span class="tag w">{{ f.findings.length }}</span></summary>
                    <ul>@for (x of f.findings; track $index) { <li>Line {{ x.line }}: {{ x.message }}</li> }</ul>
                    <button type="button" class="btn sm pri" [disabled]="!store.ready()" (click)="fixFile(f)">Fix with the assistant</button>
                  </details>
                }
              </div>
              @if (r.files.length > filesShown()) { <p style="text-align: center"><button type="button" class="btn sm" (click)="filesShown.set(filesShown() + 10)">Show more files</button></p> }
            }
          }

          <!-- Plan -->
          <div class="sec"><span class="label">Plan</span></div>
          @if (store.plan(); as plan) {
            <div class="card" style="overflow: hidden">
              <div class="row"><b>{{ plan.title }}</b><span class="sp"></span><span class="muted">{{ built() }} of {{ plan.pages.length }} pages built</span></div>
              <div class="bar" aria-hidden="true"><span [style.width.%]="plan.pages.length ? (built() / plan.pages.length) * 100 : 0"></span></div>
              @for (pg of plan.pages; track pg.id) {
                <div class="row" style="align-items: flex-start">
                  <div class="main">
                    <div class="name">{{ pg.name }} <code class="meta">{{ pg.route }}</code> <span class="tag">{{ pg.kind }}</span> @if (pg.status === 'built') { <span class="tag g">Built</span> }</div>
                    @if (pg.description) { <div class="meta">{{ pg.description }}</div> }
                  </div>
                  <button type="button" class="btn sm" [disabled]="!store.ready()" (click)="store.buildPlanned(pg)">{{ pg.status === 'built' ? 'Change it' : 'Build with AI' }}</button>
                  <button type="button" class="btn sm ghost" (click)="mark(pg.id, pg.status === 'built' ? 'todo' : 'built')">{{ pg.status === 'built' ? 'Mark not built' : 'Mark built' }}</button>
                </div>
              }
            </div>
          } @else {
            <div class="card muted" style="padding: 14px 16px">This project has no plan. Projects made with "Start a new project" keep one in <code>docs/PROJECT-PLAN.md</code>, with a to-do list of pages.</div>
          }
        }
      }
    </div>
  `,
})
export class Project implements OnInit {
  protected readonly store = inject(Store);
  private readonly api = inject(ApiService);

  protected readonly checks = signal<CheckItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly running = signal<JobRequest | null>(null);
  protected readonly updates = signal<SkillUpdate[]>([]);
  protected readonly checkingOnline = signal(false);
  protected readonly onlineChecked = signal(false);
  protected readonly report = signal<A11yReport | null>(null);
  protected readonly scanning = signal(false);
  protected readonly scanError = signal('');
  protected readonly filesShown = signal(10);
  protected readonly usesCoreKit = computed(() => this.store.skills().some((s) => s.id === 'corekit'));
  protected readonly built = computed(() => this.store.plan()?.pages.filter((p) => p.status === 'built').length ?? 0);
  protected readonly ruleCounts = computed(() =>
    Object.entries(this.report()?.byRule ?? {})
      .map(([rule, count]) => ({ rule, count, label: RULE_LABELS[rule] ?? rule }))
      .sort((a, b) => b.count - a.count),
  );

  ngOnInit(): void {
    void this.refresh();
    void this.loadUpdates(false).then(() => this.loadUpdates(true));
  }

  protected async refresh(): Promise<void> {
    const root = this.store.project()?.root;
    if (!root) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const info = await this.api.request<ProjectInfo>('POST', '/api/projects/inspect', { path: root });
      this.checks.set(info.checks ?? []);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not check the project.');
    } finally {
      this.loading.set(false);
    }
  }

  /** The quick check uses what is on disk. The second one also asks the registry, so it can take a moment. */
  private async loadUpdates(online: boolean): Promise<void> {
    const root = this.store.project()?.root;
    if (!root) return;
    if (online) this.checkingOnline.set(true);
    try {
      const res = await this.api.request<{ updates: SkillUpdate[] }>('GET', `/api/skills/updates?path=${encodeURIComponent(root)}${online ? '&online=1' : ''}`);
      this.updates.set(res.updates);
      if (online) this.onlineChecked.set(true);
    } catch {
      /* the list just stays as it was */
    } finally {
      if (online) this.checkingOnline.set(false);
    }
  }

  protected dotClass(u: SkillUpdate): string {
    return u.status === 'current' ? 'ok' : u.status === 'not-installed' || u.status === 'unknown' ? '' : 'warn';
  }

  protected statusWord(c: CheckItem): string {
    return { ok: 'fine', warn: 'worth a look', todo: 'to do', fail: 'a problem', info: 'for your information' }[c.status];
  }

  protected actionLabel(c: CheckItem): string {
    return c.action === 'repair' ? 'Fix it' : c.action === 'setup-ck' ? 'Add the CK controls' : c.action === 'install' ? 'Install packages' : 'Teach a library';
  }

  protected act(c: CheckItem): void {
    const root = this.store.project()?.root;
    if (!root) return;
    if (c.action === 'install') this.start({ job: 'install', url: '/api/projects/install', body: { path: root }, label: 'Installing the packages' });
    else if (c.action === 'repair') this.start({ job: 'repair', url: '/api/projects/repair', body: { path: root }, label: 'Fixing the project' });
    else if (c.action === 'setup-ck') this.start({ job: 'ck', url: '/api/projects/setup-ck', body: { path: root }, label: 'Adding the CK controls' });
    else if (c.action === 'teach') this.store.go('skills');
  }

  protected start(request: JobRequest): void {
    this.running.set(request);
  }

  /** A job ended. Read the project again, since a fix may have changed what it uses. */
  protected finish(): void {
    const root = this.store.project()?.root;
    const changed = this.running()?.job !== 'build';
    this.running.set(null);
    if (root && changed) void this.store.openProject(root).then(() => this.store.go('project')).then(() => this.refresh());
    else void this.refresh();
  }

  protected relearn(u: SkillUpdate): void {
    this.store.skillPrefill.set(u.package);
    this.store.go('skills');
  }

  protected learnProject(): void {
    this.store.skillPrefill.set('@project');
    this.store.go('skills');
  }

  protected async scan(): Promise<void> {
    const root = this.store.project()?.root;
    if (!root) return;
    this.scanning.set(true);
    this.scanError.set('');
    try {
      this.report.set(await this.api.request<A11yReport>('POST', '/api/projects/accessibility', { path: root }));
      this.filesShown.set(10);
    } catch (e) {
      this.scanError.set(e instanceof Error ? e.message : 'Could not scan the project.');
    } finally {
      this.scanning.set(false);
    }
  }

  /** Sends the assistant the findings for one file, and the way to fix each. */
  protected fixFile(f: { file: string; findings: { line: number; message: string }[] }): void {
    this.store.askAssistant(
      `Fix these accessibility problems found in ${f.file} (and in the template or styles it uses). Read the file first. Keep the page working as it does now, change only what is needed, and use the library controls' own label and aria inputs.\n\n` +
        f.findings.map((x) => `- Line ${x.line}: ${x.message}`).join('\n'),
      `Fix accessibility in ${f.file}`,
    );
  }

  protected async mark(id: string, status: 'todo' | 'built'): Promise<void> {
    await this.store.markPage(id, status);
  }
}
