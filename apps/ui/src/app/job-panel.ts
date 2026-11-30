import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { ApiService } from './api.service';
import type { SetupEvent } from './models';
import { SetupProgress } from './setup-progress';
import { applySetupEvent, retryState, startSetup, type Job, type SetupState } from './setup-state';
import { Workspace } from './workspace';

const TITLES: Record<Job, string> = {
  create: 'Creating your project',
  ck: 'Adding the CK controls',
  login: 'Signing in to CoreKit',
  repair: 'Fixing the project',
  build: 'Checking the project builds',
  install: 'Installing the packages',
};

/**
 * Runs one setup job (create a project, add CoreKit, fix, build check) and shows its steps.
 * It also handles what usually goes wrong: a missing CoreKit sign-in, a build that fails, a step that can be retried.
 * It starts as soon as it appears. The screen that uses it decides what happens when it finishes.
 */
@Component({
  selector: 'app-job-panel',
  imports: [SetupProgress],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state(); as s) {
      <app-setup-progress
        [state]="shown()"
        [title]="title()"
        [hint]="hint()"
        [repairTried]="repairTried()"
        [doneLabel]="doneLabel()"
        [otherLabel]="otherLabel()"
        (signIn)="signIn()"
        (fix)="fix()"
        (askAssistant)="askAssistant()"
        (retry)="retry()"
        (openAnyway)="openAnyway()"
        (start)="finished.emit(s.done!.root)"
        (other)="back.emit()"
      />
    }
  `,
})
export class JobPanel implements OnInit, OnDestroy {
  readonly job = input.required<Job>();
  readonly url = input.required<string>();
  readonly body = input.required<unknown>();
  /** False for a project that does not use CoreKit: no sign-in step, nothing to wire in. */
  readonly usesCoreKit = input(true);
  readonly doneLabel = input('Start building pages');
  readonly otherLabel = input('Choose a different folder');
  readonly finished = output<string>();
  readonly back = output<void>();
  /** Set after a run, so the screen can show its own thing when a job succeeds. */
  readonly ended = output<SetupState>();

  private readonly api = inject(ApiService);
  private readonly ws = inject(Workspace);
  protected readonly state = signal<SetupState | null>(null);
  protected readonly running = signal<Job>('create');
  protected readonly repairTried = signal(false);
  private lastRun: { job: Job; url: string; body: unknown } | null = null;
  private abort: AbortController | null = null;

  protected readonly title = computed(() => TITLES[this.running()]);

  /** A step that cannot be repeated safely (installing into a project that is not using CoreKit) offers no "Try again". */
  protected readonly shown = computed<SetupState>(() => {
    const s = this.state()!;
    if (!s.failure || this.usesCoreKit() || s.failure.step !== 'install') return s;
    return { ...s, failure: { ...s.failure, canRetry: false } };
  });

  protected readonly hint = computed(() => {
    switch (this.running()) {
      case 'login':
        return 'Getting the Microsoft sign-in ready. The window can take up to half a minute to appear. Sign in with your work account. If you cannot see it, look behind this window. Launchpad carries on by itself afterwards.';
      case 'create':
        return 'A new project takes a few minutes. Installing is the slow part. You can leave this page open and come back.';
      case 'repair':
        return 'Putting back anything Launchpad sets up, then building the project again. This takes about a minute.';
      case 'build':
        return 'Building the project without changing anything. This takes about a minute.';
      case 'install':
        return 'Installing everything the project needs (npm install). This takes a few minutes the first time. You can leave this page open.';
      default:
        return '';
    }
  });

  ngOnInit(): void {
    void this.run(this.job(), this.url(), this.body());
  }

  ngOnDestroy(): void {
    this.abort?.abort();
  }

  protected retry(): void {
    const failure = this.state()?.failure;
    if (!failure) return;
    // Before anything was created, the same job simply runs again. After, only the rest is done.
    if ((failure.step === 'access' || this.lastRun?.job === 'install') && this.lastRun) {
      void this.run(this.lastRun.job, this.lastRun.url, this.lastRun.body);
      return;
    }
    if (failure.root) void this.run('ck', '/api/projects/setup-ck', { path: failure.root }, retryState(this.state()!));
  }

  /** Signs in (Microsoft's own window opens), then carries straight on with what the missing sign-in stopped. */
  protected async signIn(): Promise<void> {
    const failure = this.state()?.failure;
    const root = failure?.root ?? (this.body() as { path?: string }).path;
    if (!root) return;
    const interrupted = this.lastRun;
    const signedIn = await this.run('login', '/api/projects/ck-login', { path: root });
    if (!signedIn.done) return;
    if (interrupted) await this.run(interrupted.job, interrupted.url, interrupted.body);
    else await this.run('ck', '/api/projects/setup-ck', { path: root });
  }

  protected async fix(): Promise<void> {
    const root = this.state()?.failure?.root;
    if (!root) return;
    await this.run('repair', '/api/projects/repair', { path: root });
    this.repairTried.set(true);
  }

  /** The repair did not solve it, so the assistant gets the build output and is asked to fix the cause. */
  protected async askAssistant(): Promise<void> {
    const failure = this.state()?.failure;
    if (!failure?.root) return;
    this.ws.initialLabel.set('Please fix the build error in this project.');
    this.ws.initialPrompt.set(
      'The first build of this project failed (npm run build). Please find the cause and fix it with the smallest change. ' +
        'Do not ask me questions about it, just read the files you need and propose the fix.\n\nBuild output:\n```\n' +
        failure.log.trim() +
        '\n```',
    );
    await this.ws.openProject(failure.root);
  }

  protected async openAnyway(): Promise<void> {
    const root = this.state()?.failure?.root;
    if (root) await this.ws.openProject(root);
  }

  /** Runs a job and shows its progress. Returns how it ended, so one job can lead into the next. */
  private async run(job: Job, url: string, body: unknown, from?: SetupState): Promise<SetupState> {
    this.running.set(job);
    if (job === 'create' || job === 'ck' || job === 'build' || job === 'install') {
      this.lastRun = { job, url, body };
      this.repairTried.set(false);
    }
    let state = from ?? startSetup(job, this.usesCoreKit());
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
        failure: {
          type: 'failed',
          step: 'create',
          title: 'The connection to Launchpad was lost',
          message: e instanceof Error ? e.message : 'Something went wrong.',
          fix: 'Check that Launchpad is still running in the terminal, then try again.',
          canRetry: false,
          root: null,
          log: '',
        },
      };
      this.state.set(state);
    } finally {
      this.abort = null;
    }
    this.ended.emit(state);
    return state;
  }
}
