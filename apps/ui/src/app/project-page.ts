import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { HistoryPanel } from './history-panel';
import { PreviewCard } from './preview-card';
import { JobPanel } from './job-panel';
import type { A11yReport, CheckItem, SkillUpdate } from './models';
import type { Job } from './setup-state';
import { Workspace } from './workspace';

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
 * Everything about the open project in one place: is it healthy (with a button to fix what is not),
 * which libraries it uses, the plan and its pages, and what Launchpad has changed.
 */
@Component({
  selector: 'app-project-page',
  imports: [JobPanel, HistoryPanel, PreviewCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ws.project(); as p) {
      <section class="lp-page" aria-labelledby="project-title">
        @if (running(); as r) {
          <h1 id="project-title" class="h3 mb-3">{{ r.label }}</h1>
          <app-job-panel
            [job]="r.job"
            [url]="r.url"
            [body]="r.body"
            [usesCoreKit]="ws.usesCoreKit()"
            doneLabel="Back to the project"
            otherLabel="Back to the project"
            (finished)="finish()"
            (back)="finish()"
          />
        } @else {
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
            <div>
              <h1 id="project-title" class="h3 mb-0">{{ p.name }}</h1>
              <div class="small text-secondary">{{ p.root }}</div>
            </div>
            <button type="button" class="btn btn-primary" (click)="ws.go('build')">Build a page</button>
          </div>

          <app-preview-card />

          <div class="card mb-3">
            <div class="card-header d-flex justify-content-between align-items-center">
              <span class="fw-semibold">Health</span>
              <span class="d-flex gap-2">
                <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="loading()" (click)="refresh()">{{ loading() ? 'Checking…' : 'Check again' }}</button>
                <button type="button" class="btn btn-sm btn-outline-primary" (click)="start({ job: 'build', url: '/api/projects/build-check', body: { path: p.root }, label: 'Checking the project builds' })">Run a build</button>
              </span>
            </div>
            @if (error()) {
              <div class="card-body text-danger">{{ error() }}</div>
            }
            <ul class="list-group list-group-flush">
              @for (c of checks(); track c.id) {
                <li class="list-group-item d-flex align-items-start gap-3">
                  <span class="lp-dot mt-2" [class]="'lp-dot is-' + c.status" aria-hidden="true"></span>
                  <div class="flex-grow-1">
                    <div class="fw-semibold">{{ c.label }}<span class="lp-sr-only"> ({{ statusWord(c) }})</span></div>
                    <div class="small text-secondary">{{ c.detail }}</div>
                  </div>
                  @if (c.action) {
                    <button type="button" class="btn btn-sm btn-outline-primary text-nowrap" (click)="act(c)">{{ actionLabel(c) }}</button>
                  }
                </li>
              }
            </ul>
          </div>

          @if (updates().length) {
            <div class="card mb-3">
              <div class="card-header d-flex justify-content-between align-items-center">
                <span class="fw-semibold">Skill updates</span>
                <span class="small text-secondary">{{ checkingOnline() ? 'Checking the registry…' : onlineChecked() ? 'Checked against the registry' : '' }}</span>
              </div>
              <ul class="list-group list-group-flush">
                @for (u of updates(); track u.id) {
                  <li class="list-group-item d-flex flex-wrap align-items-start gap-3">
                    <span class="lp-dot mt-2" [class]="'lp-dot ' + dotClass(u)" aria-hidden="true"></span>
                    <div class="flex-grow-1">
                      <div class="fw-semibold">{{ u.name }} <span class="text-secondary small fw-normal">knows {{ u.knownVersion ?? 'no version' }}, project has {{ u.installedVersion ?? 'none' }}{{ u.latestVersion ? ', registry has ' + u.latestVersion : '' }}</span></div>
                      <div class="small text-secondary">{{ u.message }}</div>
                      @if (u.action === 'upgrade-package') {
                        <div class="small mt-1">To upgrade, run <code>npm install {{ u.package }}@latest</code> in the project.</div>
                      }
                    </div>
                    @if (u.action === 'relearn') {
                      <button type="button" class="btn btn-sm btn-outline-primary text-nowrap" (click)="relearn(u)">Learn it again</button>
                    }
                  </li>
                }
              </ul>
            </div>
          }

          <div class="card mb-3">
            <div class="card-header d-flex justify-content-between align-items-center">
              <span class="fw-semibold">Accessibility</span>
              <button type="button" class="btn btn-sm btn-outline-primary" [disabled]="scanning()" (click)="scan()">{{ scanning() ? 'Scanning…' : report() ? 'Scan again' : 'Scan the project' }}</button>
            </div>
            <div class="card-body">
              @if (!report()) {
                <p class="text-secondary small mb-0">Looks through every page and style for things a screen reader or a keyboard cannot cope with: images without descriptions, buttons without names, fields without labels, clicks a keyboard cannot reach, skipped headings, tables without headers and removed focus outlines. It reads the code only and changes nothing.</p>
              } @else if (report(); as r) {
                @if (r.total === 0) {
                  <div class="alert alert-success mb-0" role="status">No problems found in {{ r.scanned }} files. (These checks catch what shows in the code. Testing with a screen reader and the keyboard is still worth doing.)</div>
                } @else {
                  <div class="mb-2"><strong>{{ r.total }}</strong> thing{{ r.total === 1 ? '' : 's' }} to look at in {{ r.files.length }} file{{ r.files.length === 1 ? '' : 's' }} ({{ r.scanned }} checked).</div>
                  <div class="d-flex flex-wrap gap-1 mb-3">
                    @for (entry of ruleCounts(); track entry.rule) {
                      <span class="badge text-bg-light border fw-normal">{{ entry.label }}: {{ entry.count }}</span>
                    }
                  </div>
                  <div class="vstack gap-2">
                    @for (f of r.files.slice(0, filesShown()); track f.file) {
                      <details class="card card-body py-2">
                        <summary class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                          <span><code>{{ f.file }}</code> <span class="badge text-bg-warning">{{ f.findings.length }}</span></span>
                        </summary>
                        <ul class="small mt-2 mb-2 ps-3">
                          @for (x of f.findings; track $index) {
                            <li>Line {{ x.line }}: {{ x.message }}</li>
                          }
                        </ul>
                        <div><button type="button" class="btn btn-sm btn-primary" [disabled]="ws.needsKey()" (click)="fixFile(f)">Fix with the assistant</button></div>
                      </details>
                    }
                  </div>
                  @if (r.files.length > filesShown()) {
                    <button type="button" class="btn btn-sm btn-link mt-2" (click)="filesShown.update(n => n + 10)">Show more files</button>
                  }
                }
              }
              @if (scanError()) {
                <div class="text-danger small mt-2" role="alert">{{ scanError() }}</div>
              }
            </div>
          </div>

          <div class="card mb-3">
            <div class="card-header d-flex justify-content-between align-items-center">
              <span class="fw-semibold">Libraries this project uses</span>
              <span class="d-flex gap-2">
                <button type="button" class="btn btn-sm btn-outline-secondary" (click)="learnProject()">Learn from this project</button>
                <button type="button" class="btn btn-sm btn-outline-secondary" (click)="ws.go('skills')">Manage skills</button>
              </span>
            </div>
            <div class="card-body">
              @for (s of ws.libraries(); track s.id) {
                <span class="badge text-bg-secondary me-1 fs-6 fw-normal">{{ s.name }}</span>
              } @empty {
                <span class="text-secondary">None. The assistant writes plain Angular.</span>
              }
            </div>
          </div>

          @if (ws.plan(); as plan) {
            <div class="card mb-3">
              <div class="card-header d-flex justify-content-between align-items-center">
                <span class="fw-semibold">Plan: {{ plan.title }}</span>
                <span class="small text-secondary">{{ built() }} of {{ plan.pages.length }} pages built</span>
              </div>
              <div class="progress rounded-0" style="height: 4px" aria-hidden="true">
                <div class="progress-bar bg-success" [style.width.%]="plan.pages.length ? (built() / plan.pages.length) * 100 : 0"></div>
              </div>
              <ul class="list-group list-group-flush">
                @for (pg of plan.pages; track pg.id) {
                  <li class="list-group-item d-flex flex-wrap align-items-center gap-2">
                    <div class="flex-grow-1">
                      <span class="fw-semibold">{{ pg.name }}</span>
                      <code class="ms-2 small">{{ pg.route }}</code>
                      <span class="badge text-bg-light border ms-2">{{ pg.kind }}</span>
                      @if (pg.status === 'built') {
                        <span class="badge text-bg-success ms-1">Built</span>
                      }
                      @if (pg.description) {
                        <div class="small text-secondary">{{ pg.description }}</div>
                      }
                    </div>
                    <button type="button" class="btn btn-sm btn-primary" (click)="ws.buildPage(pg)">{{ pg.status === 'built' ? 'Change it' : 'Build this page' }}</button>
                    <button type="button" class="btn btn-sm btn-outline-secondary" (click)="ws.markPage(pg.id, pg.status === 'built' ? 'todo' : 'built')">{{ pg.status === 'built' ? 'Mark as not built' : 'Mark as built' }}</button>
                  </li>
                }
              </ul>
            </div>
          } @else {
            <div class="card card-body mb-3 text-secondary small">
              This project has no plan. Projects made with "Start a new project" keep one in <code>docs/PROJECT-PLAN.md</code>, with a to-do list of pages.
            </div>
          }

          <app-history-panel [root]="p.root" [refresh]="0" />
        }
      </section>
    }
  `,
})
export class ProjectPage implements OnInit {
  protected readonly ws = inject(Workspace);
  protected readonly checks = signal<CheckItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly running = signal<JobRequest | null>(null);
  private readonly api = inject(ApiService);
  protected readonly updates = signal<SkillUpdate[]>([]);
  protected readonly checkingOnline = signal(false);
  protected readonly onlineChecked = signal(false);
  protected readonly report = signal<A11yReport | null>(null);
  protected readonly scanning = signal(false);
  protected readonly scanError = signal('');
  protected readonly filesShown = signal(10);
  protected readonly ruleCounts = computed(() =>
    Object.entries(this.report()?.byRule ?? {})
      .map(([rule, count]) => ({ rule, count, label: RULE_LABELS[rule] ?? rule }))
      .sort((a, b) => b.count - a.count),
  );
  protected readonly built = computed(() => this.ws.plan()?.pages.filter((p) => p.status === 'built').length ?? 0);

  ngOnInit(): void {
    // Sent here to install the packages (from the preview card)?
    if (this.ws.projectAction() === 'install') {
      this.ws.projectAction.set(null);
      this.installNow();
    }
    void this.refresh();
    void this.loadUpdates(false).then(() => this.loadUpdates(true));
  }

  /** The quick check uses what is on disk. The second one also asks the registry, so it can take a moment. */
  private async loadUpdates(online: boolean): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    if (online) this.checkingOnline.set(true);
    try {
      const res = await this.api.request<{ updates: SkillUpdate[] }>('GET', `/api/skills/updates?path=${encodeURIComponent(root)}${online ? '&online=1' : ''}`);
      this.updates.set(res.updates);
      if (online) this.onlineChecked.set(true);
    } catch {
      /* the card just stays as it was */
    } finally {
      if (online) this.checkingOnline.set(false);
    }
  }

  protected dotClass(u: SkillUpdate): string {
    return u.status === 'current' ? 'is-ok' : u.status === 'not-installed' || u.status === 'unknown' ? '' : 'is-warn';
  }

  protected relearn(u: SkillUpdate): void {
    this.ws.learnPrefill.set({ mode: 'package', package: u.package });
    this.ws.go('learn');
  }

  protected learnProject(): void {
    this.ws.learnPrefill.set({ mode: 'project' });
    this.ws.go('learn');
  }

  protected async scan(): Promise<void> {
    const root = this.ws.project()?.root;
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
    this.ws.initialLabel.set(`Fix accessibility in ${f.file}`);
    this.ws.initialPrompt.set(
      `Fix these accessibility problems found in ${f.file} (and in the template or styles it uses). Read the file first. Keep the page working as it does now, change only what is needed, and use the library controls' own label and aria inputs.\n\n` +
        f.findings.map((x) => `- Line ${x.line}: ${x.message}`).join('\n'),
    );
    this.ws.go('build');
  }


  protected async refresh(): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const info = await this.ws.inspect(root);
      this.checks.set(info.checks ?? []);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not check the project.');
    } finally {
      this.loading.set(false);
    }
  }

  protected statusWord(c: CheckItem): string {
    return { ok: 'fine', warn: 'worth a look', todo: 'to do', fail: 'a problem', info: 'for your information' }[c.status];
  }

  protected actionLabel(c: CheckItem): string {
    return c.action === 'repair' ? 'Fix it' : c.action === 'setup-ck' ? 'Add the CK controls' : c.action === 'install' ? 'Install packages' : 'Teach a library';
  }

  protected installNow(): void {
    const root = this.ws.project()?.root;
    if (root) this.start({ job: 'install', url: '/api/projects/install', body: { path: root }, label: 'Installing the packages' });
  }

  protected start(request: JobRequest): void {
    this.running.set(request);
  }

  protected act(c: CheckItem): void {
    const root = this.ws.project()?.root;
    if (!root) return;
    if (c.action === 'install') this.installNow();
    else if (c.action === 'repair') this.start({ job: 'repair', url: '/api/projects/repair', body: { path: root }, label: 'Fixing the project' });
    else if (c.action === 'setup-ck') this.start({ job: 'ck', url: '/api/projects/setup-ck', body: { path: root }, label: 'Adding the CK controls' });
    else if (c.action === 'teach') this.ws.go('learn');
  }

  /** A job ended. Read the project again, since a fix may have changed what it uses. */
  protected finish(): void {
    const root = this.ws.project()?.root;
    const changed = this.running()?.job !== 'build';
    this.running.set(null);
    if (root && changed) void this.ws.openProject(root, null).then(() => this.refresh());
    else void this.refresh();
  }
}
