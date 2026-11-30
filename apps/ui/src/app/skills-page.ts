import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError, ApiService } from './api.service';
import { MarkdownPipe } from './markdown.pipe';
import type { CatalogueEntry, SkillDetail, SkillSummary, SkillUpdate } from './models';
import { matches } from './palette';
import { Workspace } from './workspace';

const PAGE = 40;

// Cuts a description where a code comment ends, collapses spaces and keeps about 160 characters.
export function tidyDescription(text: string | null): string {
  if (!text) return '';
  const flat = text.split('*/')[0].replace(/\s+/g, ' ').trim();
  return flat.length > 160 ? `${flat.slice(0, 157).trimEnd()}…` : flat;
}

/**
 * What Launchpad knows. Each skill is a UI library the assistant can build with. The developer can switch a skill on or off
 * for the open project, look through its components, share it with a teammate, or remove it.
 */
@Component({
  selector: 'app-skills-page',
  imports: [FormsModule, MarkdownPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="lp-page" aria-labelledby="skills-title">
      @if (detail(); as d) {
        <button type="button" class="btn btn-link px-0 mb-2" (click)="closeDetail()">← All skills</button>
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
          <div>
            <h1 id="skills-title" class="h3 mb-1">{{ d.skill.name }}</h1>
            <p class="text-secondary mb-0">{{ d.skill.description }}</p>
          </div>
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-sm btn-outline-secondary" (click)="share(d.skill)">Export to a folder</button>
            @if (!d.skill.bundled) {
              <button type="button" class="btn btn-sm btn-outline-danger" (click)="confirmRemove.set(d.skill.id)">Remove</button>
            }
          </div>
        </div>

        @if (message()) {
          <div class="alert alert-info py-2" role="status">{{ message() }}</div>
        }
        @if (confirmRemove() === d.skill.id) {
          <div class="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
            <span>Remove {{ d.skill.name }} from Launchpad? Projects that use it go back to plain Angular. The library in your projects is not touched.</span>
            <span class="d-flex gap-2">
              <button type="button" class="btn btn-sm btn-danger" (click)="remove(d.skill)">Yes, remove it</button>
              <button type="button" class="btn btn-sm btn-outline-secondary" (click)="confirmRemove.set(null)">Keep it</button>
            </span>
          </div>
        }

        <ul class="nav nav-tabs mb-3" role="tablist">
          <li class="nav-item"><button type="button" class="nav-link" [class.active]="tab() === 'components'" role="tab" [attr.aria-selected]="tab() === 'components'" (click)="tab.set('components')">Components ({{ d.entries.length + d.moreEntries }})</button></li>
          <li class="nav-item"><button type="button" class="nav-link" [class.active]="tab() === 'guide'" role="tab" [attr.aria-selected]="tab() === 'guide'" (click)="tab.set('guide')">What the assistant is told</button></li>
        </ul>

        @if (tab() === 'components') {
          <input class="form-control mb-3" type="search" aria-label="Search components" placeholder="Search by name or what it does" [ngModel]="query()" (ngModelChange)="query.set($event); limit.set(40)" />
          @if (!d.entries.length) {
            <p class="text-secondary">This skill has no component list. It was taught from documents, so the assistant reads those instead.</p>
          }
          <div class="vstack gap-2">
            @for (e of shownEntries(); track e.selector) {
              <details class="card card-body py-2">
                <summary>
                  <code>{{ e.selector }}</code>
                  <span class="badge text-bg-light border ms-2">{{ e.kind }}</span>
                  @if (e.cva) {
                    <span class="badge text-bg-info ms-1">form control</span>
                  }
                  @if (short(e.description); as text) {
                    <span class="text-secondary small ms-2">{{ text }}</span>
                  }
                </summary>
                <div class="mt-2 small">
                  @if (e.inputs.length) {
                    <div class="fw-semibold">Inputs</div>
                    <ul class="mb-2 ps-3">
                      @for (i of e.inputs; track i.name) {
                        <li><code>{{ i.alias || i.name }}</code>{{ i.type ? ': ' + i.type : '' }}{{ i.required ? ' (required)' : '' }}@if (i.description) { <span class="text-secondary"> — {{ i.description }}</span> }</li>
                      }
                    </ul>
                  }
                  @if (e.outputs.length) {
                    <div class="fw-semibold">Outputs</div>
                    <ul class="mb-2 ps-3">
                      @for (o of e.outputs; track o.name) {
                        <li><code>{{ o.name }}</code>{{ o.payload ? ': ' + o.payload : '' }}@if (o.description) { <span class="text-secondary"> — {{ o.description }}</span> }</li>
                      }
                    </ul>
                  }
                  @if (e.contentSlots.length) {
                    <div class="fw-semibold">Content slots</div>
                    <div class="mb-2">{{ e.contentSlots.join(', ') }}</div>
                  }
                  @if (!e.inputs.length && !e.outputs.length && !e.contentSlots.length) {
                    <span class="text-secondary">No inputs or outputs listed.</span>
                  }
                </div>
              </details>
            } @empty {
              @if (d.entries.length) {
                <p class="text-secondary">Nothing matches that.</p>
              }
            }
          </div>
          @if (hasMore()) {
            <button type="button" class="btn btn-outline-secondary mt-3" (click)="limit.update(n => n + 40)">Show more</button>
          }
          @if (d.moreEntries) {
            <p class="small text-secondary mt-2">{{ d.moreEntries }} more components are known to the assistant but not listed here.</p>
          }
        } @else {
          <div class="card card-body lp-markdown" [innerHTML]="d.guide | md"></div>
        }
      } @else {
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
          <div>
            <h1 id="skills-title" class="h3 mb-1">Skills</h1>
            <p class="text-secondary mb-0">Each skill is a component library the assistant knows how to build with. Teach it another and it can build with that too.</p>
          </div>
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-outline-secondary" (click)="importSkill()">Import…</button>
            <button type="button" class="btn btn-primary" (click)="ws.go('learn')">Teach a library</button>
          </div>
        </div>

        @if (message()) {
          <div class="alert alert-info py-2" role="status">{{ message() }}</div>
        }
        @if (error()) {
          <div class="alert alert-danger" role="alert">{{ error() }}</div>
        }
        @for (u of attention(); track u.id) {
          <div class="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2" role="status">
            <span><strong>{{ u.name }}:</strong> {{ u.message }}</span>
            <span class="d-flex gap-2">
              @if (u.action === 'relearn') {
                <button type="button" class="btn btn-sm btn-primary" (click)="relearn(u)">Learn it again</button>
              }
              <button type="button" class="btn btn-sm btn-outline-secondary" (click)="ws.go('project')">Details</button>
            </span>
          </div>
        }
        @if (loading()) {
          <div class="d-flex align-items-center gap-2 text-secondary" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Loading…</div>
        }

        <div class="vstack gap-3">
          @for (s of skills(); track s.id) {
            <div class="card">
              <div class="card-body">
                <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
                  <div>
                    <h2 class="h5 mb-1">{{ s.name }}</h2>
                    <div class="d-flex flex-wrap gap-1 mb-2">
                      <span class="badge" [class]="s.bundled ? 'badge text-bg-primary' : s.house ? 'badge text-bg-info' : 'badge text-bg-success'">{{ s.bundled ? 'Built in' : s.house ? 'Project style' : 'Taught' }}</span>
                      @if (s.library) {
                        <span class="badge text-bg-light border">{{ s.library.package }}{{ s.library.version ? ' ' + s.library.version : '' }}</span>
                      }
                      <span class="badge text-bg-light border">{{ s.strict ? 'Strict: library controls only' : 'Flexible' }}</span>
                      @if (s.aiGuide) {
                        <span class="badge text-bg-light border">Guide written by AI</span>
                      }
                    </div>
                  </div>
                  @if (ws.project() && s.usedHere !== undefined) {
                    <div class="form-check form-switch">
                      <input class="form-check-input" type="checkbox" role="switch" [id]="'use-' + s.id" [checked]="s.usedHere" (change)="toggle(s, $any($event.target).checked)" />
                      <label class="form-check-label small" [for]="'use-' + s.id">Use in {{ ws.project()!.name }}</label>
                    </div>
                  }
                </div>
                <p class="text-secondary small mb-2">{{ s.description }}</p>
                <div class="small text-secondary mb-3">
                  {{ s.stats.components }} components · {{ s.stats.directives }} directives · {{ s.stats.pipes }} pipes · {{ s.stats.docs }} reference pages
                </div>
                <button type="button" class="btn btn-sm btn-outline-primary" (click)="open(s)">Look inside</button>
              </div>
            </div>
          } @empty {
            @if (!loading()) {
              <p class="text-secondary">No skills yet.</p>
            }
          }
        </div>
      }
    </section>
  `,
})
export class SkillsPage implements OnInit {
  protected readonly ws = inject(Workspace);
  private readonly api = inject(ApiService);

  protected readonly skills = signal<SkillSummary[]>([]);
  protected readonly detail = signal<SkillDetail | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly tab = signal<'components' | 'guide'>('components');
  protected readonly query = signal('');
  protected readonly limit = signal(PAGE);
  protected readonly confirmRemove = signal<string | null>(null);
  protected readonly updates = signal<SkillUpdate[]>([]);
  protected readonly attention = computed(() => this.updates().filter((u) => u.status === 'project-newer' || u.status === 'update-available' || u.status === 'project-older'));

  private readonly filtered = computed<CatalogueEntry[]>(() => {
    const d = this.detail();
    if (!d) return [];
    const q = this.query().trim();
    return q ? d.entries.filter((e) => matches(`${e.selector} ${e.className} ${e.description ?? ''}`, q)) : d.entries;
  });
  protected readonly shownEntries = computed(() => this.filtered().slice(0, this.limit()));
  protected readonly hasMore = computed(() => this.filtered().length > this.limit());

  ngOnInit(): void {
    void this.load();
    void this.loadUpdates();
  }

  /** What the open project has installed, compared with what each skill knows (no network needed). */
  private async loadUpdates(): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    try {
      this.updates.set((await this.api.request<{ updates: SkillUpdate[] }>('GET', `/api/skills/updates?path=${encodeURIComponent(root)}`)).updates);
    } catch {
      this.updates.set([]);
    }
  }

  protected relearn(u: SkillUpdate): void {
    this.ws.learnPrefill.set({ mode: 'package', package: u.package });
    this.ws.go('learn');
  }

  /** A one-line description. Some come from code comments, so stop where the comment ends and keep it short. */
  protected short(text: string | null): string {
    return tidyDescription(text);
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const root = this.ws.project()?.root;
      const res = await this.api.request<{ skills: SkillSummary[] }>('GET', root ? `/api/skills?path=${encodeURIComponent(root)}` : '/api/skills');
      this.skills.set(res.skills);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not load the skills.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async open(s: SkillSummary): Promise<void> {
    this.message.set('');
    this.query.set('');
    this.limit.set(PAGE);
    this.tab.set('components');
    try {
      this.detail.set(await this.api.request<SkillDetail>('GET', `/api/skills/${encodeURIComponent(s.id)}`));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not open that skill.');
    }
  }

  protected closeDetail(): void {
    this.detail.set(null);
    this.confirmRemove.set(null);
    this.message.set('');
  }

  /** Turns a skill on or off for the open project. The assistant uses the change from the next conversation. */
  protected async toggle(s: SkillSummary, enabled: boolean): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    try {
      const res = await this.api.request<{ skills: SkillSummary[] }>('POST', '/api/projects/skills', { path: root, id: s.id, enabled });
      this.ws.projectSkills.set(res.skills);
      this.skills.update((list) => list.map((x) => (x.id === s.id ? { ...x, usedHere: enabled } : x)));
      this.message.set(`${s.name} is now ${enabled ? 'on' : 'off'} for ${this.ws.project()!.name}. Start a new conversation in Build to use the change.`);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not change that.');
      await this.load();
    }
  }

  protected async remove(s: SkillSummary): Promise<void> {
    try {
      await this.api.request<{ removed: boolean }>('DELETE', `/api/skills/${encodeURIComponent(s.id)}`);
      this.confirmRemove.set(null);
      this.detail.set(null);
      this.message.set(`${s.name} was removed.`);
      await this.load();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not remove that skill.');
    }
  }

  /** Writes a skill into a folder the developer chooses, so a teammate can import it. */
  protected async share(s: SkillSummary): Promise<void> {
    this.message.set('');
    try {
      const folder = await this.ws.chooseFolder();
      if (!folder) return;
      const res = await this.api.request<{ path: string }>('POST', `/api/skills/${encodeURIComponent(s.id)}/export`, { folder });
      this.message.set(`Saved to ${res.path}. Send that folder to a teammate. They can use Import on this page.`);
    } catch (e) {
      if (!(e instanceof ApiError && e.message === 'Cancelled.')) this.error.set(e instanceof Error ? e.message : 'Could not export the skill.');
    }
  }

  protected async importSkill(): Promise<void> {
    this.message.set('');
    this.error.set('');
    try {
      const folder = await this.ws.chooseFolder();
      if (!folder) return;
      const added = await this.api.request<SkillSummary>('POST', '/api/skills/import', { folder });
      this.message.set(`${added.name} was added.`);
      await this.load();
    } catch (e) {
      if (!(e instanceof ApiError && e.message === 'Cancelled.')) this.error.set(e instanceof Error ? e.message : 'Could not import that folder.');
    }
  }
}
