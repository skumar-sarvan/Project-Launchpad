import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EnvName } from './models';
import { PreviewService } from './preview.service';
import { Workspace } from './workspace';

/**
 * Start the project's own dev server, see what it says, open the app (or one page) in a new tab, and stop it.
 * Which environment (development, UAT or production settings) it runs with can be chosen once the API screen has set them up.
 */
@Component({
  selector: 'app-preview-card',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card mb-3">
      <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
        <span class="fw-semibold">Preview</span>
        <span class="badge" [class]="badgeClass()">{{ stateText() }}</span>
      </div>
      <div class="card-body">
        <p class="small text-secondary mb-2">
          Runs this project's own dev server (<code>ng serve</code>) on your computer, so you can see the result. It stops when you stop it, or when Launchpad closes.
        </p>
        @if (preview.error(); as err) {
          <div class="alert alert-danger py-2 d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
            <span>{{ err }}</span>
            @if (preview.errorCode() === 'not-installed') {
              <button type="button" class="btn btn-sm btn-primary" (click)="installPackages()">Install the packages</button>
            }
          </div>
        }
        @if (status().message) {
          <div class="alert py-2" [class]="status().state === 'running' ? 'alert alert-warning py-2' : 'alert alert-danger py-2'" role="status">{{ status().message }}</div>
        }
        <div class="d-flex flex-wrap align-items-end gap-2">
          <div>
            <label class="form-label small mb-1" for="preview-env">Settings to run with</label>
            <select id="preview-env" class="form-select form-select-sm" [(ngModel)]="env" [disabled]="status().state === 'starting' || status().state === 'running'">
              <option value="">The project's default</option>
              <option value="development">Development</option>
              <option value="uat">UAT</option>
              <option value="production">Production</option>
            </select>
          </div>
          @if (status().state === 'running') {
            <button type="button" class="btn btn-primary" (click)="open()">Open preview ↗</button>
            <button type="button" class="btn btn-outline-secondary" [disabled]="preview.busy()" (click)="preview.stop()">Stop</button>
          } @else if (status().state === 'starting') {
            <button type="button" class="btn btn-primary" disabled>
              <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> Starting…
            </button>
            <button type="button" class="btn btn-outline-secondary" [disabled]="preview.busy()" (click)="preview.stop()">Cancel</button>
          } @else {
            <button type="button" class="btn btn-primary" [disabled]="preview.busy()" (click)="start()">▶ Start preview</button>
          }
        </div>
        @if (status().url; as url) {
          <div class="small mt-2">Running at <a [href]="url" target="_blank" rel="noopener">{{ url }}</a>{{ status().configuration ? ' · ' + status().configuration + ' settings' : '' }}</div>
        }
        @if (status().log.length) {
          <details class="mt-3" [open]="status().state === 'failed'">
            <summary class="small text-secondary">What the dev server said</summary>
            <pre class="small bg-body-secondary p-2 rounded mt-2 mb-0 lp-preview-log">{{ status().log.join('\n') }}</pre>
          </details>
        }
        @if (status().state === 'failed') {
          <div class="mt-3">
            <button type="button" class="btn btn-sm btn-outline-primary" (click)="askToFix()">Ask the assistant to fix it</button>
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    .lp-preview-log {
      max-block-size: 14rem;
      overflow: auto;
      white-space: pre-wrap;
    }
  `,
})
export class PreviewCard {
  protected readonly preview = inject(PreviewService);
  private readonly ws = inject(Workspace);
  protected env: '' | EnvName = '';
  protected readonly status = this.preview.status;
  private readonly starting = signal(false);

  protected readonly stateText = computed(() => ({ stopped: 'Not running', starting: 'Starting', running: 'Running', failed: 'Did not start' })[this.status().state]);
  protected readonly badgeClass = computed(() => ({ stopped: 'badge text-bg-secondary', starting: 'badge text-bg-warning', running: 'badge text-bg-success', failed: 'badge text-bg-danger' })[this.status().state]);

  protected async start(): Promise<void> {
    this.starting.set(true);
    await this.preview.start(this.env || undefined);
    this.starting.set(false);
  }

  protected installPackages(): void {
    this.preview.error.set('');
    this.preview.errorCode.set(null);
    this.ws.projectAction.set('install');
  }

  protected open(): void {
    void this.preview.open('/', this.env || undefined);
  }

  /** The dev server's own output is handed to the assistant, like a failed first build. */
  protected askToFix(): void {
    const log = this.status().log.join('\n').trim();
    this.ws.initialLabel.set('Please fix the error that stops the preview.');
    this.ws.initialPrompt.set(
      'The preview (ng serve) would not start or stopped with an error. Find the cause and fix it with the smallest change. ' +
        'Do not ask me questions about it, just read the files you need and propose the fix.\n\nWhat ng serve said:\n```\n' +
        log +
        '\n```',
    );
    this.ws.go('build');
  }
}
