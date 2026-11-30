import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { ApiService } from './api.service';
import { PreviewService } from './preview.service';
import type { ProposalItem, ProposalOutcome } from './chat';
import { buildDiff, type DiffResult } from './diff';
import type { ApplyResult, ProposalFile, RedoResult, UndoResult } from './models';

/**
 * The files the assistant wants to write. The developer sees a diff for each,
 * ticks the ones to keep, and applies them. The automatic checks are shown first.
 */
@Component({
  selector: 'app-proposal-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card" [class.border-danger]="errors().length && !item().outcome" [class.border-success-subtle]="!errors().length">
      <div class="card-header d-flex align-items-center justify-content-between">
        <span class="fw-semibold">Files to review</span>
        <span class="small text-secondary">
          {{ counts().create }} new · {{ counts().update }} changed
          @if (counts().unchanged) {
            · {{ counts().unchanged }} unchanged
          }
        </span>
      </div>

      <div class="card-body">
        <p class="mb-2">{{ item().summary }}</p>

        @if (errors().length) {
          <div class="alert alert-danger" role="alert">
            <div class="fw-semibold mb-1">The automatic checks found {{ errors().length }} problem{{ errors().length === 1 ? '' : 's' }}</div>
            <ul class="mb-0 ps-3">
              @for (f of errors(); track $index) {
                <li><code>{{ f.file }}</code>: {{ f.message }}</li>
              }
            </ul>
          </div>
        } @else {
          <div class="alert alert-success py-2" role="status">The automatic checks passed: CK controls only, tokens only, nothing outside the project.</div>
        }
        @if (warnings().length) {
          <details class="mb-3">
            <summary class="text-warning-emphasis">{{ warnings().length }} warning{{ warnings().length === 1 ? '' : 's' }} to look at</summary>
            <ul class="mt-2 ps-3">
              @for (f of warnings(); track $index) {
                <li><code>{{ f.file }}</code>: {{ f.message }}</li>
              }
            </ul>
          </details>
        }

        @if (item().assumptions.length) {
          <div class="mb-3">
            <div class="fw-semibold">Assumptions to check</div>
            <ul class="mb-0 ps-3">
              @for (a of item().assumptions; track a) {
                <li>{{ a }}</li>
              }
            </ul>
          </div>
        }

        <ul class="list-group mb-3">
          @for (f of item().files; track f.path) {
            <li class="list-group-item p-0">
              <div class="d-flex align-items-center gap-2 p-2">
                @if (!item().outcome && f.action !== 'unchanged') {
                  <input class="form-check-input mt-0" type="checkbox" [id]="'sel-' + f.path" [checked]="selected().has(f.path)" (change)="toggle(f.path)" [attr.aria-label]="'Apply ' + f.path" />
                }
                <span class="badge" [class.text-bg-success]="f.action === 'create'" [class.text-bg-primary]="f.action === 'update'" [class.text-bg-secondary]="f.action === 'unchanged'">
                  {{ f.action === 'create' ? 'New' : f.action === 'update' ? 'Changed' : 'Same' }}
                </span>
                <code class="flex-grow-1 text-break">{{ f.path }}</code>
                @if (f.action !== 'unchanged') {
                  <button type="button" class="btn btn-sm btn-link" (click)="toggleOpen(f.path)" [attr.aria-expanded]="open().has(f.path)">
                    {{ open().has(f.path) ? 'Hide' : 'View' }} {{ f.action === 'create' ? 'file' : 'changes' }}
                  </button>
                }
              </div>
              @if (f.note) {
                <div class="px-2 pb-2 small text-secondary">{{ f.note }}</div>
              }
              @if (open().has(f.path)) {
                @let d = diffFor(f);
                <div class="lp-diff-head small text-secondary px-2 py-1">+{{ d.added }} −{{ d.removed }}</div>
                <div class="lp-diff" role="region" [attr.aria-label]="'Changes to ' + f.path" tabindex="0">
                  @for (row of d.rows; track $index) {
                    <div class="lp-diff__row" [class.is-add]="row.type === 'add'" [class.is-del]="row.type === 'del'" [class.is-gap]="row.type === 'gap'">
                      @if (row.type === 'gap') {
                        <span class="lp-diff__gap">{{ row.text }}</span>
                      } @else {
                        <span class="lp-diff__no">{{ row.oldNo ?? '' }}</span>
                        <span class="lp-diff__no">{{ row.newNo ?? '' }}</span>
                        <span class="lp-diff__sign">{{ row.type === 'add' ? '+' : row.type === 'del' ? '−' : ' ' }}</span>
                        <span class="lp-diff__text">{{ row.text }}</span>
                      }
                    </div>
                  }
                </div>
              }
            </li>
          }
        </ul>

        @if (item().nextSteps.length) {
          <div class="mb-3">
            <div class="fw-semibold">Still to do by hand</div>
            <ul class="mb-0 ps-3">
              @for (s of item().nextSteps; track s) {
                <li>{{ s }}</li>
              }
            </ul>
          </div>
        }

        @if (item().outcome; as o) {
          @if (o.kind === 'applied') {
            <div class="alert alert-success mb-0" role="status">
              <div class="fw-semibold">{{ o.undone ? 'Undone' : 'Applied' }}: {{ o.result.written.length }} file{{ o.result.written.length === 1 ? '' : 's' }}</div>
              @if (o.undone) {
                <div>{{ o.undone }}</div>
              } @else {
                <div class="small">Backed up in <code>.launchpad/backups</code>. You can undo this.</div>
              }
              @if (o.result.skipped.length) {
                <div class="small text-danger-emphasis mt-1">Not written: {{ skippedText(o.result) }}</div>
              }
            </div>
          } @else {
            <div class="alert alert-secondary mb-0" role="status">Not applied.</div>
          }
        } @else {
          @if (errors().length) {
            <div class="form-check mb-2">
              <input class="form-check-input" type="checkbox" id="ack-{{ item().toolUseId }}" [checked]="acknowledge()" (change)="acknowledge.set(!acknowledge())" />
              <label class="form-check-label" for="ack-{{ item().toolUseId }}">I have read the problems and want to apply these files anyway</label>
            </div>
          }
        }
        @if (error()) {
          <div class="alert alert-danger mt-2 mb-0" role="alert">{{ error() }}</div>
        }
      </div>

      @if (!item().outcome) {
        <div class="card-footer d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-outline-secondary" [disabled]="busy()" (click)="reject()">Not now</button>
          <button type="button" class="btn btn-primary" [disabled]="busy() || selected().size === 0 || (errors().length > 0 && !acknowledge())" (click)="apply()">
            {{ busy() ? 'Applying' : 'Apply ' + selected().size + ' file' + (selected().size === 1 ? '' : 's') }}
          </button>
        </div>
      } @else if (isApplied()) {
        <div class="card-footer d-flex flex-wrap justify-content-end align-items-center gap-2">
          @if (error()) {
            <span class="text-danger small me-auto" role="alert">{{ error() }}</span>
          }
          @if (!undone()) {
            <button type="button" class="btn btn-primary" [disabled]="preview.status().state === 'starting'" (click)="openPreview()">
              {{ preview.status().state === 'starting' ? 'Starting the preview…' : item().previewRoute ? 'Preview this page ↗' : 'Preview the app ↗' }}
            </button>
          }
          @if (undone()) {
            <button type="button" class="btn btn-outline-primary" [disabled]="busy()" (click)="redo()">{{ busy() ? 'Putting it back' : 'Redo this change' }}</button>
          } @else {
            <button type="button" class="btn btn-outline-secondary" [disabled]="busy()" (click)="undo()">{{ busy() ? 'Undoing' : 'Undo this change' }}</button>
          }
        </div>
      }
    </div>
  `,
})
export class ProposalCard {
  private readonly api = inject(ApiService);

  readonly item = input.required<ProposalItem>();
  readonly sessionId = input.required<string>();
  readonly projectRoot = input.required<string>();
  readonly outcome = output<ProposalOutcome>();

  protected readonly selected = signal<Set<string>>(new Set());
  protected readonly open = signal<Set<string>>(new Set());
  protected readonly acknowledge = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly diffs = new Map<string, DiffResult>();

  protected readonly errors = computed(() => this.item().findings.filter((f) => f.level === 'error'));
  protected readonly warnings = computed(() => this.item().findings.filter((f) => f.level === 'warn'));
  protected readonly counts = computed(() => {
    const c = { create: 0, update: 0, unchanged: 0 };
    for (const f of this.item().files) c[f.action]++;
    return c;
  });
  protected readonly isApplied = computed(() => this.item().outcome?.kind === 'applied');
  protected readonly undone = computed(() => {
    const o = this.item().outcome;
    return o?.kind === 'applied' && !!o.undone;
  });

  constructor() {
    // Everything that would change starts ticked. The first file is opened so the diff is the first thing seen.
    queueMicrotask(() => {
      const changing = this.item().files.filter((f) => f.action !== 'unchanged');
      this.selected.set(new Set(changing.map((f) => f.path)));
      if (changing.length) this.open.set(new Set([changing[0].path]));
    });
  }

  protected diffFor(f: ProposalFile): DiffResult {
    let d = this.diffs.get(f.path);
    if (!d) {
      d = buildDiff(f.existing, f.content);
      this.diffs.set(f.path, d);
    }
    return d;
  }

  protected toggle(path: string): void {
    this.selected.update((s) => {
      const next = new Set(s);
      next.has(path) ? next.delete(path) : next.add(path);
      return next;
    });
  }

  protected toggleOpen(path: string): void {
    this.open.update((s) => {
      const next = new Set(s);
      next.has(path) ? next.delete(path) : next.add(path);
      return next;
    });
  }

  protected skippedText(r: ApplyResult): string {
    return r.skipped.map((s) => `${s.path} (${s.reason})`).join('; ');
  }

  protected async apply(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const result = await this.api.request<ApplyResult>('POST', `/api/sessions/${this.sessionId()}/apply`, {
        toolUseId: this.item().toolUseId,
        paths: [...this.selected()],
        acknowledgeErrors: this.acknowledge(),
      });
      this.outcome.emit({ kind: 'applied', result });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not apply the files.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async reject(): Promise<void> {
    this.busy.set(true);
    try {
      await this.api.request('POST', `/api/sessions/${this.sessionId()}/reject`, { toolUseId: this.item().toolUseId });
      this.outcome.emit({ kind: 'rejected' });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      this.busy.set(false);
    }
  }

  protected readonly preview = inject(PreviewService);

  /** Opens the page the assistant made. If the dev server is not running it is started and the page opens when it is ready. */
  protected openPreview(): void {
    void this.preview.open(this.item().previewRoute ?? '/');
  }

  protected async undo(): Promise<void> {
    const current = this.item().outcome;
    if (current?.kind !== 'applied') return;
    this.busy.set(true);
    this.error.set('');
    try {
      // This card's own change, not whichever change happens to be the latest.
      const r = await this.api.request<UndoResult>('POST', '/api/projects/undo', { path: this.projectRoot(), id: current.result.id });
      const text = `Restored ${r.restored.length}, removed ${r.deleted.length}.${r.skipped.length ? ` Left alone: ${r.skipped.map((s) => s.path).join(', ')}.` : ''}`;
      this.outcome.emit({ ...current, undone: text });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not undo.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async redo(): Promise<void> {
    const current = this.item().outcome;
    if (current?.kind !== 'applied') return;
    this.busy.set(true);
    this.error.set('');
    try {
      const r = await this.api.request<RedoResult>('POST', '/api/projects/redo', { path: this.projectRoot(), id: current.result.id });
      if (r.skipped.length) {
        this.error.set(r.skipped[0].reason);
        return;
      }
      this.outcome.emit({ ...current, undone: undefined });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not redo.');
    } finally {
      this.busy.set(false);
    }
  }
}
