import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { ApiService } from './api.service';
import type { HistoryEntry, RedoResult, UndoResult } from './models';

/** One change was undone or put back, so the chat can update the matching card. */
export interface ChangeEvent {
  id: string;
  kind: 'undo' | 'redo';
}

/**
 * What Launchpad has changed in this project, newest first. Each change can be undone, and put back again (redo).
 * Folded away until it is wanted.
 */
@Component({
  selector: 'app-history-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details class="card card-body py-2 mb-3">
      <summary class="small">
        Changes Launchpad has made in this project
        @if (history().length) {
          <span class="badge text-bg-secondary ms-1">{{ history().length }}</span>
        }
      </summary>

      <div class="mt-3">
        @if (message()) {
          <div class="alert alert-info py-2" role="status">{{ message() }}</div>
        }
        @if (history().length === 0) {
          <p class="text-secondary small mb-0">Nothing yet. Every file Launchpad writes is backed up first, so you can always undo it.</p>
        } @else {
          <ul class="list-group mb-2">
            @for (h of history(); track h.id) {
              <li class="list-group-item">
                <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
                  <div>
                    <span class="fw-semibold" [class.text-decoration-line-through]="!!h.undoneAt" [class.text-secondary]="!!h.undoneAt">{{ h.summary }}</span>
                    @if (h.undoneAt) {
                      <span class="badge text-bg-secondary ms-1">Undone</span>
                    }
                    <div class="small text-secondary">{{ formatTime(h.time) }} · {{ h.files.length }} file{{ h.files.length === 1 ? '' : 's' }}</div>
                  </div>
                  @if (h.undoneAt) {
                    <button type="button" class="btn btn-sm btn-outline-primary" [disabled]="!!working()" (click)="redo(h)">{{ working() === h.id ? 'Putting it back' : 'Redo' }}</button>
                  } @else {
                    <button type="button" class="btn btn-sm btn-outline-secondary" [disabled]="!!working()" (click)="undo(h)">{{ working() === h.id ? 'Undoing' : 'Undo' }}</button>
                  }
                </div>
                <details class="small mt-1">
                  <summary class="text-secondary">Files</summary>
                  <ul class="mb-0 ps-3">
                    @for (f of h.files; track f.path) {
                      <li><code>{{ f.path }}</code> <span class="text-secondary">({{ f.action === 'create' ? 'new' : 'changed' }})</span></li>
                    }
                  </ul>
                </details>
              </li>
            }
          </ul>
          <p class="small text-secondary mb-0">A change that touched the same file as a newer one has to wait: undo the newer one first. A file you have edited yourself since is never overwritten.</p>
        }
      </div>
    </details>
  `,
})
export class HistoryPanel {
  private readonly api = inject(ApiService);

  readonly root = input.required<string>();
  /** Change this number to make the panel load again (after files are applied or undone). */
  readonly refresh = input(0);
  readonly changed = output<ChangeEvent>();

  protected readonly history = signal<HistoryEntry[]>([]);
  /** The id of the change being undone or redone right now. */
  protected readonly working = signal<string | null>(null);
  protected readonly message = signal('');

  constructor() {
    effect(() => {
      this.refresh();
      void this.load(this.root());
    });
  }

  private async load(root: string): Promise<void> {
    try {
      this.history.set((await this.api.request<{ history: HistoryEntry[] }>('GET', `/api/projects/history?path=${encodeURIComponent(root)}`)).history);
    } catch {
      this.history.set([]);
    }
  }

  protected async undo(h: HistoryEntry): Promise<void> {
    this.working.set(h.id);
    this.message.set('');
    try {
      const r = await this.api.request<UndoResult>('POST', '/api/projects/undo', { path: this.root(), id: h.id });
      const parts = [`Undone: ${h.summary}. Restored ${r.restored.length} file${r.restored.length === 1 ? '' : 's'}, removed ${r.deleted.length}.`];
      if (r.skipped.length) parts.push(`Left alone because you changed them since: ${r.skipped.map((s) => s.path).join(', ')}.`);
      this.message.set(parts.join(' '));
      this.changed.emit({ id: h.id, kind: 'undo' });
      await this.load(this.root());
    } catch (e) {
      this.message.set(e instanceof Error ? e.message : 'Could not undo.');
    } finally {
      this.working.set(null);
    }
  }

  protected async redo(h: HistoryEntry): Promise<void> {
    this.working.set(h.id);
    this.message.set('');
    try {
      const r = await this.api.request<RedoResult>('POST', '/api/projects/redo', { path: this.root(), id: h.id });
      if (r.skipped.length) {
        this.message.set(`Nothing was put back. ${r.skipped[0].reason}`);
      } else {
        this.message.set(`Put back: ${h.summary}. ${r.written.length} file${r.written.length === 1 ? '' : 's'} written.`);
        this.changed.emit({ id: h.id, kind: 'redo' });
      }
      await this.load(this.root());
    } catch (e) {
      this.message.set(e instanceof Error ? e.message : 'Could not redo.');
    } finally {
      this.working.set(null);
    }
  }

  protected formatTime(iso: string): string {
    return new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  }
}
