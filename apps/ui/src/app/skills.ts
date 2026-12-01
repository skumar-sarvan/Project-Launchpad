import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from './core/api.service';
import type { DraftView, LearnEvent, LearnSourceBody, SkillSummary, SourceSummary } from './core/models';
import { Store } from './store';

type Stage = 'idle' | 'scanning' | 'found' | 'writing' | 'review' | 'saving';

/** Every skill Launchpad knows, and a way to teach it a new one by pointing at a package, a docs folder or the project. */
@Component({
  selector: 'lp-skills',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .main {
      flex: 1;
      min-width: 0;
    }
    .name {
      font-weight: 600;
    }
    .meta {
      color: var(--muted);
      font-size: 12px;
    }
    textarea.guide {
      min-height: 16rem;
      font: 12px/1.6 ui-monospace, 'Cascadia Code', Consolas, monospace;
    }
    .step {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 2px 0;
    }
  `,
  template: `
    <div class="page">
      <h1 class="h1">Skills</h1>
      <p class="lead">What Launchpad knows. The AI builds pages using these. Add one by pointing the AI at a package or docs.</p>

      <div class="card">
        @for (s of visible(); track s.id) {
          <div class="row">
            <div class="main">
              <div class="name">{{ s.name }}</div>
              <div class="meta">{{ s.description || s.source.label }}</div>
              <div class="meta">
                @if (s.library) { {{ s.library.package }}{{ s.library.version ? ' ' + s.library.version : '' }} · }
                {{ s.stats.components }} components @if (s.stats.docs) { · {{ s.stats.docs }} doc pages }
              </div>
            </div>
            @if (s.bundled) { <span class="tag g">Built in</span> }
            @else if (s.house) { <span class="tag">This project's style</span> }
            @else { <span class="tag a">Taught</span> }
            @if (store.project() && !s.bundled && !s.house) {
              <button type="button" class="btn sm" (click)="toggle(s)">{{ s.enabled ? 'Turn off here' : 'Turn on here' }}</button>
            }
            @if (!s.bundled) {
              <button type="button" class="btn sm ghost danger" [attr.aria-label]="'Remove ' + s.name" (click)="remove(s)">Remove</button>
            }
          </div>
        } @empty {
          <div class="row muted">Loading…</div>
        }
        @if (hiddenCount() > 0) {
          <div class="row muted">
            {{ hiddenCount() }} style{{ hiddenCount() === 1 ? '' : 's' }} learned from other projects {{ showAll() ? 'shown' : 'hidden' }}.
            <button type="button" class="btn sm ghost" (click)="showAll.set(!showAll())">{{ showAll() ? 'Hide them' : 'Show them' }}</button>
          </div>
        }
      </div>

      <div class="label">Teach a new skill</div>
      <div class="card" style="padding: 16px">
        @switch (stage()) {
          @case ('idle') {
            <form class="field" (ngSubmit)="scan()">
              <label class="sr" for="src">Package, docs folder or project</label>
              <input id="src" name="src" autocomplete="off" spellcheck="false" placeholder="A package name (for example @acme/ui), or the path to a docs folder…" [ngModel]="source()" (ngModelChange)="source.set($event)" />
              <button type="submit" class="btn pri" [disabled]="!source().trim()">Learn it</button>
            </form>
            <p class="muted" style="margin: 10px 0 0">
              A package must be installed in the open project. Launchpad only reads its typings and README as text. It never runs or installs anything from it.
              @if (store.project()) {
                <button type="button" class="btn sm ghost" (click)="learnProject()">Or learn how this project is written</button>
              }
            </p>
          }
          @case ('scanning') {
            <div class="step"><span class="spin"></span> Reading it…</div>
          }
          @case ('found') {
            @if (summary(); as s) {
              <div style="font-weight: 600">{{ s.name }}@if (s.version) { <span class="muted"> {{ s.version }}</span> }</div>
              <p class="muted" style="margin: 2px 0 10px">{{ s.description }}</p>
              <div class="chips" style="margin-bottom: 12px">
                <span class="tag">{{ s.components }} components</span><span class="tag">{{ s.directives }} directives</span><span class="tag">{{ s.services }} services</span><span class="tag">{{ s.docs }} docs</span>
              </div>
              @for (n of s.notes; track n) { <p class="muted" style="margin: 0 0 6px">{{ n }}</p> }
              <div style="display: flex; gap: 8px; align-items: center; margin-top: 8px">
                <input class="input" style="max-width: 260px" aria-label="Skill name" [ngModel]="name()" (ngModelChange)="name.set($event)" />
                <button type="button" class="btn pri" [disabled]="!store.ready()" (click)="write()">Write the guide with AI</button>
                <button type="button" class="btn" (click)="reset()">Cancel</button>
              </div>
              @if (!store.ready()) { <p class="muted" style="margin: 8px 0 0">Set up Claude Code first (Settings).</p> }
            }
          }
          @case ('writing') {
            @for (st of steps(); track st.id) {
              <div class="step">
                @if (st.state === 'running') { <span class="spin"></span> } @else { <span>{{ st.state === 'done' ? '✓' : '·' }}</span> }
                {{ st.label }}
              </div>
            }
            <button type="button" class="btn sm" style="margin-top: 10px" (click)="cancel()">Stop</button>
          }
          @case ('review') {
            <p style="margin: 0 0 8px"><strong>Review the guide.</strong> The assistant reads this whenever it builds with {{ name() }}. Edit anything that is wrong.</p>
            <textarea class="input guide" aria-label="Guide" [ngModel]="guide()" (ngModelChange)="guide.set($event)"></textarea>
            <div style="display: flex; gap: 8px; margin-top: 10px">
              <button type="button" class="btn pri" [disabled]="!guide().trim()" (click)="save()">Save this skill</button>
              <button type="button" class="btn" (click)="reset()">Discard</button>
            </div>
          }
          @case ('saving') {
            <div class="step"><span class="spin"></span> Saving…</div>
          }
        }
        @if (error()) {
          <div class="notice bad" role="alert" style="margin-top: 12px">{{ error() }}</div>
        }
        @if (done()) {
          <div class="notice" style="margin-top: 12px">✓ {{ done() }}</div>
        }
      </div>
    </div>
  `,
})
export class Skills implements OnInit {
  protected readonly store = inject(Store);
  private readonly api = inject(ApiService);

  protected readonly skills = signal<(SkillSummary & { enabled?: boolean })[]>([]);
  protected readonly showAll = signal(false);
  /** A project's own style belongs to that project, so other projects' styles stay out of the way until asked for. */
  private readonly others = computed(() => {
    const name = this.store.project()?.name;
    return this.skills().filter((s) => s.house && (!name || !s.name.startsWith(name + ' ')));
  });
  protected readonly hiddenCount = computed(() => this.others().length);
  protected readonly visible = computed(() => (this.showAll() ? this.skills() : this.skills().filter((s) => !this.others().includes(s))));
  protected readonly stage = signal<Stage>('idle');
  protected readonly source = signal('');
  protected readonly name = signal('');
  protected readonly summary = signal<SourceSummary | null>(null);
  protected readonly steps = signal<{ id: string; label: string; state: string }[]>([]);
  protected readonly guide = signal('');
  protected readonly error = signal('');
  protected readonly done = signal('');
  private draft: DraftView | null = null;
  private body: LearnSourceBody | null = null;
  private abort: AbortController | null = null;
  protected readonly hasProject = computed(() => !!this.store.project());

  ngOnInit(): void {
    void this.load();
    const want = this.store.skillPrefill();
    if (want) {
      this.store.skillPrefill.set(null);
      if (want === '@project') this.learnProject();
      else {
        this.source.set(want);
        this.scan();
      }
    }
  }

  private async load(): Promise<void> {
    const root = this.store.project()?.root;
    try {
      const res = await this.api.request<{ skills: (SkillSummary & { enabled?: boolean })[] }>('GET', root ? `/api/skills?path=${encodeURIComponent(root)}` : '/api/skills');
      this.skills.set(res.skills);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not list the skills.');
    }
  }

  protected async toggle(s: SkillSummary & { enabled?: boolean }): Promise<void> {
    const root = this.store.project()?.root;
    if (!root) return;
    try {
      await this.api.request('POST', '/api/projects/skills', { path: root, id: s.id, enabled: !s.enabled });
      await this.load();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not change that.');
    }
  }

  protected async remove(s: SkillSummary): Promise<void> {
    if (!confirm(`Remove "${s.name}"? Launchpad will forget it. Projects that use the library are not changed. You can teach it again later.`)) return;
    try {
      await this.api.request('DELETE', `/api/skills/${encodeURIComponent(s.id)}`);
      this.done.set(`${s.name} was removed.`);
      await this.load();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not remove that skill.');
    }
  }

  protected reset(): void {
    this.stage.set('idle');
    this.summary.set(null);
    this.draft = null;
    this.body = null;
    this.error.set('');
  }

  protected cancel(): void {
    this.abort?.abort();
    this.reset();
  }

  protected learnProject(): void {
    const root = this.store.project()?.root;
    if (root) void this.run({ type: 'project', path: root });
  }

  /** A path (with a slash or a drive letter) is a docs folder. Anything else is a package name. */
  protected scan(): void {
    const text = this.source().trim().replace(/^"|"$/g, '');
    if (!text) return;
    const looksLikePath = /^[a-zA-Z]:/.test(text) || text.includes(String.fromCharCode(92)) || (text.includes('/') && !text.startsWith('@'));
    if (looksLikePath) {
      void this.run({ type: 'docs', path: text });
      return;
    }
    const root = this.store.project()?.root;
    if (!root) {
      this.error.set('Open a project first. A package is read from the project where it is installed.');
      return;
    }
    void this.run({ type: 'package', projectPath: root, package: text });
  }

  private async run(body: LearnSourceBody): Promise<void> {
    this.error.set('');
    this.done.set('');
    this.stage.set('scanning');
    try {
      const s = await this.api.request<SourceSummary>('POST', '/api/skills/scan', { source: body });
      this.body = body;
      this.summary.set(s);
      this.name.set(s.name);
      this.stage.set('found');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not read that.');
      this.stage.set('idle');
    }
  }

  protected async write(): Promise<void> {
    if (!this.body) return;
    this.error.set('');
    this.steps.set([]);
    this.stage.set('writing');
    this.abort = new AbortController();
    try {
      for await (const e of this.api.stream<LearnEvent>('/api/skills/draft', { source: this.body, name: this.name().trim() || undefined, strict: false, useAi: true }, this.abort.signal)) {
        if (e.type === 'step') {
          this.steps.update((list) => (list.some((s) => s.id === e.id) ? list.map((s) => (s.id === e.id ? { ...s, label: e.label, state: e.state } : s)) : [...list, { id: e.id, label: e.label, state: e.state }]));
        } else if (e.type === 'draft') {
          this.draft = e.draft;
          this.guide.set(e.draft.guide);
          this.name.set(e.draft.manifest.name);
          this.stage.set('review');
        } else {
          this.error.set(e.message);
          this.stage.set('found');
        }
      }
      if (this.stage() === 'writing') this.stage.set('found');
    } catch (e) {
      if (!this.abort?.signal.aborted) this.error.set(e instanceof Error ? e.message : 'Could not write the guide.');
      if (this.stage() === 'writing') this.stage.set('found');
    }
  }

  protected async save(): Promise<void> {
    const d = this.draft;
    if (!d) return;
    this.stage.set('saving');
    try {
      const s = await this.api.request<SkillSummary>('POST', '/api/skills/save', { draftId: d.draftId, name: this.name().trim(), guide: this.guide(), strict: d.manifest.strict });
      const root = this.store.project()?.root;
      if (root) await this.api.request('POST', '/api/projects/skills', { path: root, id: s.id, enabled: true });
      this.done.set(`${s.name} is saved${root ? ' and switched on for this project' : ''}.`);
      this.reset();
      this.done.set(`${s.name} is saved${root ? ' and switched on for this project' : ''}.`);
      await this.load();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not save it.');
      this.stage.set('review');
    }
  }
}
