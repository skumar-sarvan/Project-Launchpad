import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, ApiService } from './api.service';
import type { Candidate, DraftView, LearnEvent, LearnSourceBody, SkillSummary, SourceSummary } from './models';
import { Workspace } from './workspace';

type Stage = 'source' | 'summary' | 'drafting' | 'review' | 'saved';
type Mode = 'package' | 'docs' | 'project';

interface StepLine {
  id: string;
  label: string;
  state: 'running' | 'done' | 'failed' | 'skipped';
}

/**
 * Teaching Launchpad a new library. Launchpad reads the library (its component typings, or a folder of docs),
 * the AI writes a short guide for the assistant, and the developer reviews it before it is saved.
 * Nothing is saved until the last step.
 */
@Component({
  selector: 'app-learn-wizard',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="lp-page" aria-labelledby="learn-title">
      <h1 id="learn-title" class="h3 mb-1">Teach Launchpad a library</h1>
      <ol class="lp-steps small mb-3" aria-label="Progress">
        @for (n of stepNames; track n; let i = $index) {
          <li [class.is-done]="i < stepIndex()" [class.is-current]="i === stepIndex()" [attr.aria-current]="i === stepIndex() ? 'step' : null">
            <span class="lp-steps__dot">{{ i < stepIndex() ? '✓' : i + 1 }}</span> {{ n }}
          </li>
        }
      </ol>

      @if (error()) {
        <div class="alert alert-danger" role="alert">{{ error() }}</div>
      }

      @switch (stage()) {
        @case ('source') {
          <p class="text-secondary mb-3">Launchpad can learn any Angular component library. It reads the library's own files, so the assistant uses real component names and inputs instead of guessing. Where is the library?</p>

          <div class="lp-cards mb-3">
            <button type="button" class="card card-body text-start lp-action" [class.border-primary]="mode() === 'package'" (click)="mode.set('package')">
              <div class="lp-action__icon" aria-hidden="true">📦</div>
              <div class="fw-semibold">Installed in a project</div>
              <div class="text-secondary small">Best choice. Reads the component list straight from the package.</div>
            </button>
            <button type="button" class="card card-body text-start lp-action" [class.border-primary]="mode() === 'project'" (click)="mode.set('project')">
              <div class="lp-action__icon" aria-hidden="true">🏠</div>
              <div class="fw-semibold">This project's own pages</div>
              <div class="text-secondary small">Learns how the project is written (folders, habits, controls used most) so new pages match what is already there.</div>
            </button>
            <button type="button" class="card card-body text-start lp-action" [class.border-primary]="mode() === 'docs'" (click)="mode.set('docs')">
              <div class="lp-action__icon" aria-hidden="true">📄</div>
              <div class="fw-semibold">A folder of documents</div>
              <div class="text-secondary small">Markdown or text files about the library, such as a wiki or an export of its docs.</div>
            </button>
          </div>

          @if (mode() === 'project') {
            @if (!ws.project()) {
              <div class="alert alert-info" role="note">
                Open the project to learn from first.
                <button type="button" class="btn btn-sm btn-primary ms-2" (click)="ws.go('home')">Open a project</button>
              </div>
            } @else {
              <div class="card card-body mb-3">
                <div class="fw-semibold">Learn from {{ ws.project()!.name }}</div>
                <p class="text-secondary small mb-2">Launchpad reads the pages, templates and services (nothing is changed, and files that can hold secrets are never read). The result is a short "house style" guide and a few example pages. The assistant then follows it for every new page in this project.</p>
                <div><button type="button" class="btn btn-primary" [disabled]="busy()" (click)="scan({ type: 'project', path: ws.project()!.root })">Read the project</button></div>
              </div>
            }
          } @else if (mode() === 'package') {
            @if (!ws.project()) {
              <div class="alert alert-info" role="note">
                Open the project that has the library installed first. Launchpad then lists what it finds.
                <button type="button" class="btn btn-sm btn-primary ms-2" (click)="ws.go('home')">Open a project</button>
              </div>
            } @else {
              <div class="card mb-3">
                <div class="card-header d-flex justify-content-between align-items-center">
                  <span class="fw-semibold">Libraries in {{ ws.project()!.name }}</span>
                  <div class="form-check form-switch m-0">
                    <input class="form-check-input" type="checkbox" role="switch" id="all-pkgs" [checked]="showAll()" (change)="showAll.set($any($event.target).checked)" />
                    <label class="form-check-label small" for="all-pkgs">Show every package</label>
                  </div>
                </div>
                @if (loadingCandidates()) {
                  <div class="card-body text-secondary" role="status"><span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Looking…</div>
                }
                <ul class="list-group list-group-flush">
                  @for (c of visibleCandidates(); track c.name) {
                    <li class="list-group-item d-flex align-items-center justify-content-between gap-2">
                      <div>
                        <code>{{ c.name }}</code> <span class="text-secondary small">{{ c.version }}</span>
                        @if (c.taught) {
                          <span class="badge text-bg-success ms-1">Already taught</span>
                        }
                        @if (!c.isAngularLibrary) {
                          <span class="badge text-bg-light border ms-1">Not an Angular library?</span>
                        }
                      </div>
                      <button type="button" class="btn btn-sm btn-primary" [disabled]="busy()" (click)="scan({ type: 'package', projectPath: ws.project()!.root, package: c.name })">Teach this</button>
                    </li>
                  } @empty {
                    @if (!loadingCandidates()) {
                      <li class="list-group-item text-secondary">No Angular libraries found. Turn on "Show every package", or install the library in the project first.</li>
                    }
                  }
                </ul>
              </div>
            }
          } @else {
            <div class="card card-body mb-3">
              <div class="fw-semibold mb-2">Choose the folder</div>
              @if (docsFolder()) {
                <p class="mb-2"><strong>{{ docsFolder() }}</strong></p>
              }
              <div class="mb-3"><button type="button" class="btn btn-outline-primary" [disabled]="busy()" (click)="chooseDocs()">{{ docsFolder() ? 'Choose a different folder…' : 'Choose folder…' }}</button></div>
              <label class="form-label" for="docs-name">Library name <span class="text-secondary small">(optional, for example acme-ui)</span></label>
              <input id="docs-name" class="form-control mb-3" type="text" spellcheck="false" autocomplete="off" [(ngModel)]="docsName" />
              <div><button type="button" class="btn btn-primary" [disabled]="!docsFolder() || busy()" (click)="scanDocs()">Read the folder</button></div>
            </div>
          }
          @if (busy()) {
            <div class="d-flex align-items-center gap-2 text-secondary" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Reading the library…</div>
          }
        }

        @case ('summary') {
          @if (summary(); as s) {
            <p class="text-secondary mb-3">Here is what Launchpad found. If this looks right, continue.</p>
            <div class="card mb-3">
              <div class="card-body">
                <h2 class="h5 mb-1">{{ s.name }} <span class="text-secondary fs-6">{{ s.version }}</span></h2>
                @if (s.description) {
                  <p class="text-secondary mb-2">{{ s.description }}</p>
                }
                <div class="row text-center g-2 mb-3">
                  <div class="col"><div class="h4 mb-0">{{ s.components }}</div><div class="small text-secondary">{{ s.kind === 'project' ? 'pages' : 'components' }}</div></div>
                  <div class="col"><div class="h4 mb-0">{{ s.directives }}</div><div class="small text-secondary">directives</div></div>
                  <div class="col"><div class="h4 mb-0">{{ s.pipes }}</div><div class="small text-secondary">pipes</div></div>
                  <div class="col"><div class="h4 mb-0">{{ s.services }}</div><div class="small text-secondary">services</div></div>
                  <div class="col"><div class="h4 mb-0">{{ s.docs }}</div><div class="small text-secondary">doc pages</div></div>
                </div>
                @if (s.sample.length) {
                  <div class="small text-secondary mb-1">A few it found</div>
                  <div class="d-flex flex-wrap gap-1 mb-2">
                    @for (x of s.sample; track x) {
                      <code class="badge text-bg-light border fw-normal">{{ x }}</code>
                    }
                  </div>
                }
                @for (n of s.notes; track n) {
                  <div class="alert py-2 mb-2" [class]="s.kind === 'project' ? 'alert alert-secondary py-2 mb-2' : 'alert alert-warning py-2 mb-2'" role="note">{{ n }}</div>
                }
              </div>
            </div>

            <div class="card card-body mb-3 vstack gap-3">
              <div>
                <label class="form-label fw-semibold" for="skill-name">Name</label>
                <input id="skill-name" class="form-control" type="text" [(ngModel)]="name" />
              </div>
              @if (summary()?.kind !== 'project') {
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" role="switch" id="strict" [(ngModel)]="strict" />
                <label class="form-check-label" for="strict">Library controls only</label>
                <div class="form-text">When on, the assistant is told to use this library's components for every control, and pages that use plain form fields or buttons are flagged. Turn it off for a library you only use in places.</div>
              </div>
              }
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" role="switch" id="use-ai" [(ngModel)]="useAi" [disabled]="ws.needsKey()" />
                <label class="form-check-label" for="use-ai">Let the AI write the guide</label>
                <div class="form-text">
                  {{ ws.needsKey() ? 'Needs Claude Code set up in Settings. Without AI, Launchpad writes a plain guide from the component list.' : 'Claude reads the component list and writes short rules and tips for the assistant. You review it before it is saved.' }}
                </div>
              </div>
            </div>

            <div class="d-flex justify-content-between">
              <button type="button" class="btn btn-link px-0" (click)="again()">Back</button>
              <button type="button" class="btn btn-primary btn-lg" (click)="draft()">Write the guide</button>
            </div>
          }
        }

        @case ('drafting') {
          <div class="card">
            <div class="card-body">
              <h2 class="h5 mb-3">{{ failed() ? 'It did not finish' : 'Learning the library' }}</h2>
              <ol class="list-unstyled vstack gap-2 mb-0" aria-live="polite">
                @for (s of steps(); track s.id) {
                  <li class="d-flex align-items-center gap-2">
                    @switch (s.state) {
                      @case ('running') { <span class="spinner-border spinner-border-sm text-primary" aria-hidden="true"></span> }
                      @case ('done') { <span class="text-success" aria-hidden="true">✓</span> }
                      @case ('failed') { <span class="text-danger" aria-hidden="true">✗</span> }
                      @default { <span aria-hidden="true">–</span> }
                    }
                    <span [class.fw-semibold]="s.state === 'running'">{{ s.label }}</span>
                    <span class="lp-sr-only">{{ s.state }}</span>
                  </li>
                }
              </ol>
              @if (failed()) {
                <div class="alert alert-danger mt-3 mb-0" role="alert">{{ failed() }}</div>
              }
            </div>
            <div class="card-footer d-flex justify-content-end gap-2">
              @if (failed()) {
                <button type="button" class="btn btn-outline-secondary" (click)="stage.set('summary')">Back</button>
              } @else {
                <button type="button" class="btn btn-outline-secondary" (click)="cancelDraft()">Cancel</button>
              }
            </div>
          </div>
        }

        @case ('review') {
          @if (draftView(); as d) {
            <p class="text-secondary mb-3">Read the guide the assistant will be given. Change anything that is wrong. Nothing is saved until you press Save.</p>
            @for (n of d.notes; track n) {
              <div class="alert alert-warning py-2" role="note">{{ n }}</div>
            }
            <div class="card card-body mb-3 vstack gap-3">
              <div class="row g-3">
                <div class="col-md-8">
                  <label class="form-label fw-semibold" for="review-name">Name</label>
                  <input id="review-name" class="form-control" type="text" [(ngModel)]="name" />
                </div>
                <div class="col-md-4 d-flex align-items-end">
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="review-strict" [(ngModel)]="strict" />
                    <label class="form-check-label" for="review-strict">Library controls only</label>
                  </div>
                </div>
              </div>
              <div>
                <label class="form-label fw-semibold" for="review-guide">Guide for the assistant <span class="badge text-bg-light border fw-normal">{{ d.aiUsed ? 'written by AI' : 'plain, from the component list' }}</span></label>
                <textarea id="review-guide" class="form-control font-monospace small" rows="18" spellcheck="false" [(ngModel)]="guide"></textarea>
                <div class="form-text">Markdown. Keep it short and specific: rules, how to choose between components, and anything the component list cannot say.</div>
              </div>
            </div>
            <div class="d-flex justify-content-between align-items-center">
              <button type="button" class="btn btn-link px-0" (click)="stage.set('summary')">Back</button>
              <button type="button" class="btn btn-primary btn-lg" [disabled]="busy() || !guide.trim() || !name.trim()" (click)="save()">Save the skill</button>
            </div>
          }
        }

        @case ('saved') {
          @if (saved(); as s) {
            <div class="card border-success">
              <div class="card-body">
                <h2 class="h5">{{ s.name }} is ready</h2>
                <p class="mb-3">Launchpad now knows this library. {{ s.stats.components }} components are in its catalogue.</p>
                @if (ws.project(); as p) {
                  @if (!enabledHere()) {
                    <p class="mb-2">Use it in <strong>{{ p.name }}</strong>?</p>
                    <button type="button" class="btn btn-primary me-2" [disabled]="busy()" (click)="enableHere(s)">Yes, use it here</button>
                  } @else {
                    <div class="alert alert-success py-2">On for {{ p.name }}. The next conversation in Build uses it.</div>
                  }
                } @else {
                  <p class="text-secondary small">Open a project and switch it on in Skills when you want to use it.</p>
                }
              </div>
              <div class="card-footer d-flex flex-wrap gap-2 justify-content-end">
                <button type="button" class="btn btn-outline-secondary" (click)="again()">Teach another</button>
                <button type="button" class="btn btn-outline-primary" (click)="ws.go('skills')">See all skills</button>
                @if (ws.project()) {
                  <button type="button" class="btn btn-primary" (click)="ws.go('build')">Back to building</button>
                }
              </div>
            </div>
          }
        }
      }
    </section>
  `,
})
export class LearnWizard implements OnInit, OnDestroy {
  protected readonly ws = inject(Workspace);
  private readonly api = inject(ApiService);

  protected readonly stage = signal<Stage>('source');
  protected readonly mode = signal<Mode>('package');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly candidates = signal<Candidate[]>([]);
  protected readonly loadingCandidates = signal(false);
  protected readonly showAll = signal(false);
  protected readonly docsFolder = signal('');
  protected docsName = '';
  protected readonly summary = signal<SourceSummary | null>(null);
  protected readonly steps = signal<StepLine[]>([]);
  protected readonly failed = signal('');
  protected readonly draftView = signal<DraftView | null>(null);
  protected readonly saved = signal<SkillSummary | null>(null);
  protected readonly enabledHere = signal(false);
  protected name = '';
  protected strict = true;
  protected useAi = true;
  protected guide = '';

  protected readonly stepNames = ['Choose the library', 'Check what it found', 'Write the guide', 'Review and save'];
  protected readonly stepIndex = computed(() => ({ source: 0, summary: 1, drafting: 2, review: 3, saved: 4 })[this.stage()]);
  protected readonly visibleCandidates = computed(() => (this.showAll() ? this.candidates() : this.candidates().filter((c) => c.isAngularLibrary)));

  private source: LearnSourceBody | null = null;
  private abort: AbortController | null = null;

  ngOnInit(): void {
    this.useAi = !this.ws.needsKey();
    if (!this.ws.project()) this.mode.set('docs');
    // Sent here from another screen ("learn this skill again", "learn from this project")?
    const pre = this.ws.learnPrefill();
    this.ws.learnPrefill.set(null);
    const root = this.ws.project()?.root;
    if (pre && root) {
      this.mode.set(pre.mode);
      if (pre.mode === 'package' && pre.package) void this.scan({ type: 'package', projectPath: root, package: pre.package });
      else if (pre.mode === 'project') void this.scan({ type: 'project', path: root });
    }
    void this.loadCandidates();
  }

  ngOnDestroy(): void {
    this.abort?.abort();
  }

  private async loadCandidates(): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    this.loadingCandidates.set(true);
    try {
      const res = await this.api.request<{ candidates: Candidate[] }>('GET', `/api/skills/candidates?path=${encodeURIComponent(root)}`);
      this.candidates.set(res.candidates);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not look at the project.');
    } finally {
      this.loadingCandidates.set(false);
    }
  }

  protected async chooseDocs(): Promise<void> {
    this.error.set('');
    try {
      const folder = await this.ws.chooseFolder();
      if (folder) this.docsFolder.set(folder);
    } catch (e) {
      if (!(e instanceof ApiError && e.message === 'Cancelled.')) this.error.set(e instanceof Error ? e.message : 'The folder window could not open.');
    }
  }

  protected async scanDocs(): Promise<void> {
    const name = this.docsName.trim();
    await this.scan({ type: 'docs', path: this.docsFolder(), ...(name ? { package: name } : {}) });
  }

  protected async scan(source: LearnSourceBody): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      const s = await this.api.request<SourceSummary>('POST', '/api/skills/scan', { source });
      this.source = source;
      this.summary.set(s);
      this.name = s.name;
      this.stage.set('summary');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not read that library.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async draft(): Promise<void> {
    if (!this.source) return;
    this.error.set('');
    this.failed.set('');
    this.steps.set([]);
    this.stage.set('drafting');
    this.abort = new AbortController();
    try {
      for await (const e of this.api.stream<LearnEvent>('/api/skills/draft', { source: this.source, name: this.name.trim() || undefined, strict: this.strict, useAi: this.useAi && !this.ws.needsKey() }, this.abort.signal)) {
        if (e.type === 'step') {
          this.steps.update((list) => (list.some((s) => s.id === e.id) ? list.map((s) => (s.id === e.id ? { ...s, label: e.label, state: e.state } : s)) : [...list, { id: e.id, label: e.label, state: e.state }]));
        } else if (e.type === 'draft') {
          this.draftView.set(e.draft);
          this.guide = e.draft.guide;
          this.name = e.draft.manifest.name;
          this.strict = e.draft.manifest.strict;
          this.stage.set('review');
        } else {
          this.failed.set(e.message);
        }
      }
    } catch (e) {
      this.failed.set(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      this.abort = null;
    }
  }

  protected cancelDraft(): void {
    this.abort?.abort();
    this.stage.set('summary');
  }

  protected async save(): Promise<void> {
    const d = this.draftView();
    if (!d) return;
    this.error.set('');
    this.busy.set(true);
    try {
      const s = await this.api.request<SkillSummary>('POST', '/api/skills/save', { draftId: d.draftId, name: this.name.trim(), guide: this.guide, strict: this.strict });
      this.saved.set(s);
      this.enabledHere.set(false);
      this.stage.set('saved');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not save the skill.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async enableHere(s: SkillSummary): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    this.busy.set(true);
    try {
      const res = await this.api.request<{ skills: SkillSummary[] }>('POST', '/api/projects/skills', { path: root, id: s.id, enabled: true });
      this.ws.projectSkills.set(res.skills);
      this.enabledHere.set(true);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not switch it on.');
    } finally {
      this.busy.set(false);
    }
  }

  protected again(): void {
    this.stage.set('source');
    this.summary.set(null);
    this.draftView.set(null);
    this.saved.set(null);
    this.source = null;
    this.error.set('');
    void this.loadCandidates();
  }
}
