import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, input, output, signal } from '@angular/core';
import { ApiService } from './core/api.service';
import type { SetupEvent } from './core/models';
import { type Job, type SetupState, applySetupEvent, startSetup } from './core/setup-state';
import { Store } from './store';

/**
 * Runs one of Launchpad's own set-up jobs (install the packages, repair, add the CK controls, check the build) and shows
 * its steps as they happen. On a failure it says what went wrong and what to do, and offers Try again (and CoreKit sign-in
 * when that is what is missing). The commands are fixed on the server. Only a project folder goes in.
 */
@Component({
  selector: 'lp-job',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .st {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 0;
      color: var(--muted);
    }
    .st.done,
    .st.running {
      color: var(--ink);
    }
    .st .d {
      width: 16px;
      text-align: center;
    }
    pre.log {
      max-height: 14rem;
      margin: 10px 0 0;
      padding: 10px 12px;
      overflow: auto;
      border-radius: 8px;
      background: var(--soft);
      white-space: pre-wrap;
    }
  `,
  template: `
    <div class="card" style="padding: 18px">
      @for (s of state().steps; track s.id) {
        <div class="st" [class.done]="s.state === 'done'" [class.running]="s.state === 'running'">
          <span class="d">@if (s.state === 'running') { <span class="spin"></span> } @else if (s.state === 'done') { ✓ } @else if (s.state === 'failed') { ✕ } @else { · }</span>
          {{ s.label }}
        </div>
      }

      @if (state().failure; as f) {
        <div class="notice bad" role="alert" style="margin-top: 14px; display: block">
          <strong>{{ f.title }}</strong>
          <p style="margin: 4px 0">{{ f.message }}</p>
          <p style="margin: 0 0 8px"><strong>What to do:</strong> {{ f.fix }}</p>
          <div style="display: flex; gap: 8px; flex-wrap: wrap">
            @if (f.needsLogin) { <button type="button" class="btn pri" [disabled]="running()" (click)="signIn()">Sign in to CoreKit</button> }
            @if (f.canRetry) { <button type="button" class="btn" [disabled]="running()" (click)="run()">Try again</button> }
            @if (f.root && f.log && store.ready()) { <button type="button" class="btn" (click)="askAssistant(f.root, f.log)">Ask the assistant to fix it</button> }
            <button type="button" class="btn ghost" (click)="back.emit()">{{ backLabel() }}</button>
          </div>
        </div>
        @if (f.log) { <details style="margin-top: 10px"><summary class="muted">Show details</summary><pre class="log">{{ f.log }}</pre></details> }
      } @else if (state().done; as d) {
        <div class="notice" style="margin-top: 14px; display: block">
          <strong>✓ Done.</strong>
          @for (n of d.notes; track n) { <p class="muted" style="margin: 4px 0 0">{{ n }}</p> }
          @for (w of d.warnings; track w) { <p style="margin: 4px 0 0; color: var(--warn)">{{ w }}</p> }
          <button type="button" class="btn pri" style="margin-top: 12px" (click)="finished.emit()">{{ doneLabel() }}</button>
        </div>
      } @else {
        <div style="display: flex; align-items: center; gap: 10px; margin-top: 10px">
          @if (running()) { <button type="button" class="btn sm ghost" (click)="cancel()">Cancel</button> }
        </div>
        @if (state().log.length) { <details style="margin-top: 10px"><summary class="muted">Show details</summary><pre class="log">{{ state().log.join('\\n') }}</pre></details> }
      }
    </div>
  `,
})
export class JobRunner implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly store = inject(Store);

  readonly job = input.required<Job>();
  readonly url = input.required<string>();
  readonly body = input<unknown>({});
  readonly usesCoreKit = input(true);
  readonly doneLabel = input('Done');
  readonly backLabel = input('Back');
  readonly finished = output<void>();
  readonly back = output<void>();

  protected readonly state = signal<SetupState>(startSetup('build'));
  protected readonly running = signal(false);
  private abort: AbortController | null = null;

  ngOnInit(): void {
    void this.run();
  }

  ngOnDestroy(): void {
    this.abort?.abort();
  }

  protected askAssistant(root: string, log: string): void {
    void this.store.fixBuildWithAssistant(root, log);
  }

  protected cancel(): void {
    this.abort?.abort();
  }

  protected async run(): Promise<SetupState> {
    return this.stream(this.job(), this.url(), this.body(), startSetup(this.job(), this.usesCoreKit()));
  }

  private async stream(job: Job, url: string, body: unknown, from: SetupState): Promise<SetupState> {
    this.running.set(true);
    let state = from;
    this.state.set(state);
    this.abort = new AbortController();
    try {
      for await (const event of this.api.stream<SetupEvent>(url, body, this.abort.signal)) {
        state = applySetupEvent(state, event);
        this.state.set(state);
      }
    } catch (e) {
      state = {
        ...state,
        failure: { type: 'failed', step: 'create', title: 'The connection to Launchpad was lost', message: e instanceof Error ? e.message : 'Something went wrong.', fix: 'Check that Launchpad is still running in the terminal, then try again.', canRetry: false, root: null, log: '' },
      };
      this.state.set(state);
    } finally {
      this.running.set(false);
      this.abort = null;
    }
    void job;
    return state;
  }

  /** Signs in (Microsoft's own window opens), then carries on with what the missing sign-in stopped. */
  protected async signIn(): Promise<void> {
    const failure = this.state().failure;
    const root = failure?.root ?? (this.body() as { path?: string }).path;
    if (!root) return;
    const result = await this.stream('login', '/api/projects/ck-login', { path: root }, startSetup('login'));
    if (result.done) await this.run();
  }
}
