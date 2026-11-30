import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError } from './api.service';
import { JobPanel } from './job-panel';
import type { ProjectInfo } from './models';
import { folderName } from './recent';
import { Workspace } from './workspace';

type Phase = 'start' | 'picking' | 'checking' | 'needs-library' | 'adding';

/**
 * The first screen: three ways in. Open a project (Launchpad looks inside and decides what happens next),
 * start a new one with the planner, or teach Launchpad a new library.
 */
@Component({
  selector: 'app-home',
  imports: [FormsModule, JobPanel],
  templateUrl: './home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home implements OnDestroy {
  protected readonly ws = inject(Workspace);

  protected readonly phase = signal<Phase>('start');
  protected readonly found = signal<ProjectInfo | null>(null);
  protected readonly error = signal('');
  protected readonly showPaste = signal(false);
  protected pasted = '';
  private pickAbort: AbortController | null = null;

  protected readonly recents = computed(() => this.ws.recents().map((path) => ({ path, name: folderName(path) })));
  protected readonly addCkBody = computed(() => ({ path: this.found()?.root ?? '' }));

  ngOnDestroy(): void {
    this.pickAbort?.abort();
  }

  /** Opens the computer's own folder window. */
  protected async choose(): Promise<void> {
    this.error.set('');
    this.phase.set('picking');
    this.pickAbort = new AbortController();
    try {
      const path = await this.ws.chooseFolder(this.pickAbort.signal);
      if (!path) {
        this.phase.set('start'); // the window was closed without choosing
        return;
      }
      await this.check(path);
    } catch (e) {
      this.phase.set('start');
      if (e instanceof ApiError && e.message === 'Cancelled.') return;
      if (e instanceof ApiError && e.status === 501) this.showPaste.set(true); // no folder window on this computer
      this.error.set(e instanceof Error ? e.message : 'The folder window could not open.');
    } finally {
      this.pickAbort = null;
    }
  }

  protected cancelPick(): void {
    this.pickAbort?.abort();
  }

  protected async usePasted(): Promise<void> {
    if (this.pasted.trim()) await this.check(this.pasted);
  }

  /** Looks inside the folder and decides what happens next. */
  protected async check(path: string): Promise<void> {
    this.error.set('');
    this.phase.set('checking');
    try {
      const info = await this.ws.inspect(path);
      this.found.set(info);
      switch (info.kind) {
        case 'ready':
          await this.open(info.root); // nothing to ask: go straight to the prompt
          break;
        case 'needs-library': {
          // A project made here with "no UI library" is plain Angular on purpose, so do not ask again.
          const plan = await this.ws.storedPlan(info.root);
          if (plan?.library === 'none') await this.open(info.root);
          else this.phase.set('needs-library');
          break;
        }
        default:
          // An empty folder, or one with files that are not an Angular project: the new-project wizard takes over.
          this.ws.folderPreset.set({ folder: info.root, subfolder: !info.isEmpty, suggestedName: info.isEmpty ? info.suggestedName : 'my-app' });
          this.phase.set('start');
          this.ws.go('new');
      }
    } catch (e) {
      this.phase.set('start');
      this.error.set(e instanceof Error ? e.message : 'Could not look at that folder.');
    }
  }

  protected async open(path: string, goTo: 'build' | 'learn' | 'project' = 'build'): Promise<void> {
    try {
      await this.ws.openProject(path, goTo);
      this.phase.set('start');
    } catch (e) {
      this.phase.set('start');
      this.error.set(e instanceof Error ? e.message : 'Could not open that project.');
    }
  }

  protected newProject(): void {
    this.ws.folderPreset.set(null);
    this.ws.go('new');
  }

  protected reset(): void {
    this.found.set(null);
    this.error.set('');
    this.phase.set('start');
  }
}
