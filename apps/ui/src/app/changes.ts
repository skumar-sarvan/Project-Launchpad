import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { ApiService } from './core/api.service';
import type { ProposalItem, ProposalOutcome } from './core/chat';
import { type DiffResult, buildDiff } from './core/diff';
import type { ApplyResult, ProposalFile, RedoResult, UndoResult } from './core/models';

/** A proposed change as a file-by-file diff. Nothing is written until the developer applies it. */
@Component({
  selector: 'lp-changes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .sum {
      margin: 0 0 12px;
    }
    .file {
      margin-bottom: 10px;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 10px;
    }
    .fh {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 8px 12px;
      border: 0;
      border-bottom: 1px solid var(--line);
      background: var(--soft);
      text-align: start;
    }
    .fh.closed {
      border-bottom: 0;
    }
    .fh code {
      color: var(--muted);
    }
    .fh .name {
      font-weight: 600;
    }
    .diff {
      overflow-x: auto;
      font: 12px/1.6 ui-monospace, 'Cascadia Code', Consolas, monospace;
    }
    .diff div {
      display: flex;
      gap: 8px;
      min-width: max-content;
      padding: 0 12px;
      white-space: pre;
    }
    .diff .no {
      width: 2.5em;
      flex: none;
      color: var(--muted);
      text-align: end;
      user-select: none;
    }
    .diff .add {
      background: var(--add);
    }
    .diff .del {
      background: var(--del);
    }
    .diff .gap {
      color: var(--muted);
      background: var(--soft);
      font-style: italic;
    }
    .finds {
      margin: 0 0 12px;
      padding: 0;
      list-style: none;
    }
    .finds li {
      margin-bottom: 4px;
      padding: 6px 10px;
      border-radius: 8px;
      font-size: 13px;
    }
    .finds .error {
      background: var(--bad-soft);
    }
    .finds .warn {
      background: var(--warn-soft);
    }
    .bar {
      position: sticky;
      bottom: -12px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 12px -20px -12px;
      padding: 12px 20px;
      border-top: 1px solid var(--line);
      background: var(--panel);
      /* Covers the strip of the pane padding below the bar, so no diff line shows through under it. */
      box-shadow: 0 16px 0 0 var(--panel);
    }
    .small {
      font-size: 12px;
    }
    ul.plain {
      margin: 0 0 12px;
      padding-left: 18px;
    }
  `,
  template: `
    <div class="sum"><strong>{{ item().summary }}</strong></div>

    @if (item().findings.length) {
      <ul class="finds">
        @for (f of item().findings; track $index) {
          <li [class]="f.level"><strong>{{ f.level === 'error' ? 'Problem' : 'Note' }}</strong> · <code>{{ f.file }}</code> {{ f.message }}</li>
        }
      </ul>
    }

    @for (f of item().files; track f.path) {
      <div class="file">
        <button type="button" class="fh" [class.closed]="!open().has(f.path)" [attr.aria-expanded]="open().has(f.path)" (click)="toggleOpen(f.path)">
          @if (!item().outcome && f.action !== 'unchanged') {
            <input type="checkbox" [checked]="selected().has(f.path)" [attr.aria-label]="'Include ' + f.path" (click)="$event.stopPropagation()" (change)="toggle(f.path)" />
          }
          <span class="tag" [class.g]="f.action === 'create'" [class.a]="f.action === 'update'">{{ f.action === 'create' ? 'new' : f.action === 'update' ? 'changed' : 'same' }}</span>
          <span class="name">{{ fileName(f.path) }}</span>
          <code>{{ dirName(f.path) }}</code>
          <span class="sp"></span>
          @if (f.action !== 'unchanged') {
            <span class="small" style="color: var(--ok)">+{{ diffFor(f).added }}</span>
            <span class="small" style="color: var(--bad)">−{{ diffFor(f).removed }}</span>
          }
        </button>
        @if (open().has(f.path)) {
          @if (f.note) {
            <div class="small muted" style="padding: 6px 12px">{{ f.note }}</div>
          }
          <div class="diff" role="region" [attr.aria-label]="'Changes to ' + f.path">
            @for (r of diffFor(f).rows; track $index) {
              <div [class]="r.type">
                <span class="no">{{ r.type === 'del' ? r.oldNo : r.newNo ?? '' }}</span>
                <span>{{ r.type === 'add' ? '+ ' : r.type === 'del' ? '− ' : r.type === 'gap' ? '' : '  ' }}{{ r.text }}</span>
              </div>
            }
          </div>
        }
      </div>
    }

    @if (item().assumptions.length) {
      <div class="label" style="margin-top: 16px">Assumptions the assistant made</div>
      <ul class="plain">
        @for (a of item().assumptions; track $index) { <li>{{ a }}</li> }
      </ul>
    }
    @if (item().nextSteps.length) {
      <div class="label" style="margin-top: 16px">Next steps</div>
      <ul class="plain">
        @for (a of item().nextSteps; track $index) { <li>{{ a }}</li> }
      </ul>
    }

    @if (error()) {
      <div class="notice bad" role="alert">{{ error() }}</div>
    }

    @if (item().outcome; as o) {
      <div class="notice" [class.warn]="o.kind === 'applied' && !!o.undone">
        @if (o.kind === 'rejected') {
          <span>Discarded. Nothing was written.</span>
        } @else if (o.undone) {
          <span>Undone. {{ o.undone }}</span>
          <span class="sp"></span>
          <button type="button" class="btn sm" [disabled]="busy()" (click)="redo()">Put it back</button>
        } @else {
          <span>✓ Applied {{ o.result.written.length }} file{{ o.result.written.length === 1 ? '' : 's' }}. Backed up in <code>.launchpad/backups</code>.
            @if (o.result.skipped.length) { Skipped: {{ skipped(o.result) }}. }</span>
          <span class="sp"></span>
          <button type="button" class="btn sm" [disabled]="busy()" (click)="undo()">{{ busy() ? 'Working…' : 'Undo' }}</button>
        }
      </div>
    } @else {
      <div class="bar">
        @if (errors().length) {
          <label class="small" style="display: flex; gap: 6px; align-items: center">
            <input type="checkbox" [checked]="acknowledge()" (change)="acknowledge.set(!acknowledge())" /> Apply even with problems
          </label>
        }
        <span class="sp"></span>
        <button type="button" class="btn" [disabled]="busy()" (click)="reject()">Discard</button>
        <button type="button" class="btn ok" [disabled]="busy() || !selected().size || (errors().length > 0 && !acknowledge())" (click)="apply()">
          {{ busy() ? 'Applying…' : 'Apply ' + selected().size + ' file' + (selected().size === 1 ? '' : 's') }}
        </button>
      </div>
    }
  `,
})
export class Changes {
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

  constructor() {
    // Everything that would change starts ticked, and the first file is open so the diff is the first thing seen.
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

  protected fileName(p: string): string {
    return p.slice(p.lastIndexOf('/') + 1);
  }

  protected dirName(p: string): string {
    const i = p.lastIndexOf('/');
    return i > 0 ? p.slice(0, i + 1) : '';
  }

  protected toggle(path: string): void {
    this.selected.update((s) => {
      const next = new Set(s);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  protected toggleOpen(path: string): void {
    this.open.update((s) => {
      const next = new Set(s);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  protected skipped(r: ApplyResult): string {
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

  protected async undo(): Promise<void> {
    const current = this.item().outcome;
    if (current?.kind !== 'applied') return;
    this.busy.set(true);
    this.error.set('');
    try {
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
