import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiService } from './core/api.service';
import type { SetupEvent } from './core/models';
import { Store } from './store';

type State = 'missing' | 'signed-out' | 'unknown' | 'ready';

/**
 * Shown when Launchpad opens and Claude Code is not ready, so a developer who has just been given the project is
 * walked through it: is Claude Code installed, is it signed in. The sign-in is Claude Code's own (a browser window opens);
 * Launchpad never sees or stores it.
 */
@Component({
  selector: 'lp-welcome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .scrim {
      position: fixed;
      inset: 0;
      z-index: 60;
      display: grid;
      place-items: center;
      padding: 20px;
      overflow: auto;
      background: color-mix(in srgb, var(--bg) 82%, transparent);
      backdrop-filter: blur(6px);
    }
    .card2 {
      width: min(560px, 100%);
      padding: 28px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: var(--panel);
      box-shadow: var(--shadow);
    }
    .hero {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 6px;
    }
    .hero img {
      width: 40px;
      height: 40px;
      border-radius: 10px;
    }
    h1 {
      font-size: 22px;
      letter-spacing: -0.02em;
    }
    .lead {
      margin: 6px 0 20px;
      color: var(--muted);
    }
    .step {
      display: flex;
      gap: 12px;
      padding: 12px 14px;
      border: 1px solid var(--line);
      border-radius: 12px;
      margin-bottom: 10px;
    }
    .step.now {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .dot {
      display: grid;
      flex: none;
      place-items: center;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: var(--soft);
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
    }
    .step.ok .dot {
      background: var(--ok);
      color: #fff;
    }
    .step.now .dot {
      background: var(--accent);
      color: var(--accent-ink);
    }
    .body {
      min-width: 0;
      flex: 1;
    }
    .body b {
      display: block;
    }
    .cmd {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
      padding: 6px 8px 6px 12px;
      border-radius: 8px;
      background: var(--soft);
    }
    .cmd code {
      flex: 1;
      min-width: 0;
      overflow-x: auto;
      white-space: nowrap;
    }
    pre.log {
      max-height: 9rem;
      margin: 10px 0 0;
      padding: 8px 10px;
      overflow: auto;
      border-radius: 8px;
      background: var(--soft);
      font-size: 12px;
      white-space: pre-wrap;
    }
    .foot {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 18px;
    }
  `,
  template: `
    <div class="scrim" role="dialog" aria-modal="true" aria-labelledby="w-title">
      <div class="card2">
        <div class="hero">
          <img src="launchpad-mark.svg" alt="" />
          <h1 id="w-title">Welcome to Launchpad</h1>
        </div>
        <p class="lead">Launchpad builds your pages with the assistant, and the assistant runs on <b>your own Claude account</b>. Nothing is stored here. Let's get that connected.</p>

        <div class="step" [class.ok]="state() !== 'missing' && state() !== 'unknown'" [class.now]="state() === 'missing'">
          <span class="dot">@if (state() !== 'missing' && state() !== 'unknown') { ✓ } @else { 1 }</span>
          <div class="body">
            <b>Claude Code is installed</b>
            @if (state() === 'missing') {
              <span class="muted">Launchpad could not find it on this computer. Install it with either of these, then press <b>Check again</b>.</span>
              <div class="cmd"><code>npm install -g &#64;anthropic-ai/claude-code</code><button type="button" class="btn sm" (click)="copy('npm install -g @anthropic-ai/claude-code')">{{ copied() ? 'Copied' : 'Copy' }}</button></div>
              <div class="muted" style="margin-top: 8px">Or install the <b>Claude Code</b> extension in VS Code. Claude Code's own guide: <a href="https://docs.claude.com/en/docs/claude-code/setup" target="_blank" rel="noopener">docs.claude.com/en/docs/claude-code/setup</a></div>
            } @else if (claude(); as c) {
              <span class="muted">{{ c.version ? 'Version ' + c.version : 'Found' }}</span>
            }
          </div>
        </div>

        <div class="step" [class.ok]="state() === 'ready'" [class.now]="state() === 'signed-out' || state() === 'unknown'">
          <span class="dot">@if (state() === 'ready') { ✓ } @else { 2 }</span>
          <div class="body">
            <b>You are signed in to Claude</b>
            @if (state() === 'ready') {
              <span class="muted">{{ claude()?.message }}</span>
            } @else if (state() === 'signed-out' || state() === 'unknown') {
              <span class="muted">{{ state() === 'unknown' ? 'Launchpad could not tell whether you are signed in.' : 'Not signed in yet.' }} Press the button. A browser window opens, you sign in with your Claude account, and you come back here.</span>
              <div style="margin-top: 10px; display: flex; gap: 8px; align-items: center">
                <button type="button" class="btn pri" [disabled]="running()" (click)="signIn()">
                  @if (running()) { <span class="spin"></span> Waiting for you to sign in… } @else { Sign in to Claude }
                </button>
                @if (running()) { <button type="button" class="btn sm ghost" (click)="cancel()">Cancel</button> }
              </div>
              @if (log().length) { <pre class="log" aria-label="What Claude Code said">{{ log().join('\\n') }}</pre> }
              @if (failure(); as f) {
                <div class="notice bad" role="alert" style="margin-top: 10px; display: block">
                  <b>{{ f.title }}</b>
                  <div>{{ f.message }}</div>
                  <div class="muted" style="margin-top: 2px">{{ f.fix }}</div>
                </div>
              }
            } @else {
              <span class="muted">Install Claude Code first.</span>
            }
          </div>
        </div>

        <div class="foot">
          @if (state() === 'ready') {
            <button type="button" class="btn pri" (click)="close()">Continue</button>
            <span class="muted">You are all set.</span>
          } @else {
            <button type="button" class="btn" [disabled]="checking() || running()" (click)="check()">{{ checking() ? 'Checking…' : 'Check again' }}</button>
            <span class="sp"></span>
            <button type="button" class="btn ghost" (click)="close()">Not now</button>
          }
        </div>
        @if (state() !== 'ready') {
          <p class="muted" style="margin: 12px 0 0; font-size: 12px">Without Claude you can still open projects and create one with the quick start. Everything that uses the assistant needs it.</p>
        }
      </div>
    </div>
  `,
})
export class Welcome {
  private readonly store = inject(Store);
  private readonly api = inject(ApiService);

  protected readonly claude = computed(() => this.store.settings()?.claude ?? null);
  protected readonly state = computed<State>(() => {
    if (this.store.ready() && this.claude()?.signedIn !== false) return 'ready';
    const c = this.claude();
    if (!c || !c.found) return 'missing';
    if (c.signedIn === false) return 'signed-out';
    return c.signedIn === true ? 'ready' : 'unknown';
  });
  protected readonly running = signal(false);
  protected readonly checking = signal(false);
  protected readonly copied = signal(false);
  protected readonly log = signal<string[]>([]);
  protected readonly failure = signal<{ title: string; message: string; fix: string } | null>(null);
  private abort: AbortController | null = null;

  protected async check(): Promise<void> {
    this.checking.set(true);
    try {
      await this.store.refreshSettings(true);
    } finally {
      this.checking.set(false);
    }
  }

  protected async signIn(): Promise<void> {
    this.running.set(true);
    this.failure.set(null);
    this.log.set([]);
    this.abort = new AbortController();
    try {
      for await (const e of this.api.stream<SetupEvent>('/api/claude/login', {}, this.abort.signal)) {
        if (e.type === 'log') this.log.update((l) => [...l, e.text].slice(-60));
        else if (e.type === 'failed') this.failure.set({ title: e.title, message: e.message, fix: e.fix });
      }
    } catch (e) {
      if (!this.abort?.signal.aborted) this.failure.set({ title: 'The sign-in could not start', message: e instanceof Error ? e.message : 'Something went wrong.', fix: 'Check that Launchpad is still running, then try again.' });
    } finally {
      this.running.set(false);
      this.abort = null;
      await this.check();
    }
  }

  protected cancel(): void {
    this.abort?.abort();
  }

  protected async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch {
      /* the command is shown, so it can be selected by hand */
    }
  }

  protected close(): void {
    this.abort?.abort();
    this.store.welcomeOpen.set(false);
  }
}
