import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal } from '@angular/core';
import type { SetupState } from './setup-state';

/** Shows a long job as a short list of steps, and says in plain words what to do if one fails. */
@Component({
  selector: 'app-setup-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card">
      <div class="card-body">
        <h2 class="h5 mb-3">{{ state().done ? 'All set' : state().failure ? 'Something needs your attention' : title() }}</h2>

        <ol class="list-unstyled vstack gap-2 mb-0" aria-live="polite">
          @for (s of state().steps; track s.id) {
            <li class="d-flex align-items-center gap-2" [class.text-secondary]="s.state === 'pending'">
              <span class="lp-mark" aria-hidden="true">
                @switch (s.state) {
                  @case ('running') {
                    <span class="spinner-border spinner-border-sm text-primary"></span>
                  }
                  @case ('done') {
                    <span class="text-success">✓</span>
                  }
                  @case ('failed') {
                    <span class="text-danger">✗</span>
                  }
                  @default {
                    <span>○</span>
                  }
                }
              </span>
              <span [class.fw-semibold]="s.state === 'running'">{{ s.label }}</span>
              @if (s.state === 'running') {
                <span class="small text-secondary">{{ seconds() }} s</span>
              }
              <span class="lp-sr-only">{{ s.state === 'done' ? ', done' : s.state === 'running' ? ', in progress' : s.state === 'failed' ? ', failed' : ', waiting' }}</span>
            </li>
          }
        </ol>

        @if (hint() && !state().failure && !state().done) {
          <p class="alert alert-info mt-3 mb-0 py-2" role="status">{{ hint() }}</p>
        }

        @if (state().failure; as f) {
          <div class="alert alert-danger mt-3 mb-0" role="alert">
            <div class="fw-semibold">{{ f.title }}</div>
            <p class="mb-2">{{ f.message }}</p>
            <p class="mb-0"><strong>What to do:</strong> {{ f.fix }}</p>
          </div>
        }

        @if (state().done; as d) {
          @if (d.notes.length) {
            <div class="mt-3">
              <div class="fw-semibold">What was set up</div>
              <ul class="mb-0 ps-3">
                @for (n of d.notes; track n) {
                  <li>{{ n }}</li>
                }
              </ul>
            </div>
          }
          @if (d.warnings.length) {
            <div class="alert alert-warning mt-3 mb-0" role="note">
              <div class="fw-semibold">Worth knowing</div>
              <ul class="mb-0 ps-3">
                @for (w of d.warnings; track w) {
                  <li>{{ w }}</li>
                }
              </ul>
            </div>
          }
        }

        @if (state().failure?.log; as tail) {
          <div class="mt-3">
            <div class="d-flex align-items-center justify-content-between">
              <span class="small fw-semibold">What the tool said just before it stopped</span>
              <button type="button" class="btn btn-sm btn-link" (click)="copyDetails(tail)">{{ copied() ? 'Copied' : 'Copy' }}</button>
            </div>
            <pre class="lp-log small mb-0">{{ tail }}</pre>
          </div>
        }
        @if (state().log.length) {
          <details class="mt-3">
            <summary class="small text-secondary">Show everything it did</summary>
            <pre class="lp-log small mt-2 mb-0">{{ logText() }}</pre>
          </details>
        }
      </div>

      @if (state().failure; as f) {
        <div class="card-footer d-flex flex-wrap justify-content-end gap-2">
          <button type="button" class="btn btn-outline-secondary" (click)="other.emit()">{{ otherLabel() }}</button>
          @if (f.root) {
            <button type="button" class="btn btn-outline-primary" (click)="openAnyway.emit()">Open the project anyway</button>
          }
          @if (f.step === 'verify' && f.root) {
            @if (repairTried()) {
              <button type="button" class="btn btn-primary" (click)="askAssistant.emit()">Ask the assistant to fix it</button>
            } @else {
              <button type="button" class="btn btn-primary" (click)="fix.emit()">Fix the project</button>
            }
          } @else if (f.needsLogin) {
            <button type="button" class="btn btn-primary" (click)="signIn.emit()">{{ f.step === 'login' || f.step === 'check' ? 'Sign in again' : 'Sign in to CoreKit' }}</button>
          } @else if (f.canRetry) {
            <button type="button" class="btn btn-primary" (click)="retry.emit()">Try again</button>
          }
        </div>
      } @else if (state().done) {
        <div class="card-footer d-flex justify-content-end">
          <button type="button" class="btn btn-primary btn-lg" (click)="start.emit()">{{ doneLabel() }}</button>
        </div>
      } @else {
        <div class="card-footer text-secondary small">Please keep this page open. Closing it stops the setup.</div>
      }
    </div>
  `,
  styles: `
    .lp-mark {
      display: inline-flex;
      justify-content: center;
      inline-size: 1.25rem;
    }
    .lp-log {
      max-block-size: 14rem;
      overflow: auto;
      padding: 0.5rem;
      background: var(--bs-secondary-bg);
      border-radius: var(--bs-border-radius);
      white-space: pre-wrap;
    }
    .lp-sr-only {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
  `,
})
export class SetupProgress {
  readonly state = input.required<SetupState>();
  readonly title = input('Setting up your project');
  /** A short note shown while the job runs, for example what to expect from a sign-in window. */
  readonly hint = input('');
  readonly signIn = output<void>();
  /** "Fix the project": Launchpad puts back what it sets up and builds again. */
  readonly fix = output<void>();
  /** True once "Fix the project" has been tried and the build still fails. */
  readonly repairTried = input(false);
  /** The words on the button when everything worked, and on the one that leaves a failed job. */
  readonly doneLabel = input('Start building pages');
  readonly otherLabel = input('Choose a different folder');
  /** Hand the build errors to the assistant. */
  readonly askAssistant = output<void>();
  readonly retry = output<void>();
  readonly openAnyway = output<void>();
  readonly start = output<void>();
  readonly other = output<void>();

  // A running clock on the step in progress, so a slow step (a sign-in window, a big install) never looks stuck.
  private readonly now = signal(Date.now());
  private readonly startedAt = signal(Date.now());
  private lastRunning = '';
  protected readonly seconds = computed(() => Math.max(0, Math.floor((this.now() - this.startedAt()) / 1000)));
  protected readonly copied = signal(false);

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    effect(() => {
      const running = this.state().steps.find((s) => s.state === 'running')?.id ?? '';
      if (running !== this.lastRunning) {
        this.lastRunning = running;
        this.startedAt.set(Date.now());
        this.now.set(Date.now());
      }
    });
  }

  protected logText(): string {
    return this.state().log.join('\n');
  }

  protected async copyDetails(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      /* the text is on screen to copy by hand */
    }
  }
}
