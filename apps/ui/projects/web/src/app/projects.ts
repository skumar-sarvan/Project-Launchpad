import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Icon } from './icon';
import { Store } from './store';

/** The first screen: open a project, or pick a recent one. */
@Component({
  selector: 'lp-projects',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    @media (max-width: 760px) {
      .grid {
        grid-template-columns: 1fr !important;
      }
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .big {
      padding: 22px;
      text-align: start;
      transition: border-color 0.12s, box-shadow 0.12s;
    }
    .big:hover:not(:disabled) {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-soft);
    }
    .big h3 {
      margin: 8px 0 2px;
      font-size: 16px;
    }
    .big p {
      margin: 0;
      color: var(--muted);
    }
    .ic {
      display: inline-grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: var(--accent-soft);
      color: var(--accent);
    }
    .path {
      color: var(--muted);
    }
    .recent {
      width: 100%;
      border: 0;
      background: none;
      text-align: start;
    }
    .recent .name {
      font-weight: 600;
    }
    .ready {
      margin-top: 28px;
      text-align: center;
      color: var(--muted);
      font-size: 12px;
    }
  `,
  template: `
    <div class="page">
      <h1 class="h1">Projects</h1>
      <p class="lead">Open an Angular project. Launchpad reads how it is written, so the AI follows its style.</p>

      @if (error()) {
        <div class="notice bad" role="alert" style="margin-bottom: 16px">{{ error() }}</div>
      }

      <div class="grid">
        <div class="card big">
          <div class="ic"><lp-icon name="folder" [size]="24" /></div>
          <h3>Open a project</h3>
          <p>Choose the project's folder.</p>
          <div style="margin-top: 14px; display: flex; gap: 8px; align-items: center">
            @if (picking()) {
              <span class="spin"></span>
              <span class="muted">A folder window has opened. If you cannot see it, look behind this window.</span>
              <button type="button" class="btn sm" (click)="cancel()">Cancel</button>
            } @else {
              <button type="button" class="btn pri" [disabled]="opening()" (click)="choose()">Choose folder…</button>
            }
          </div>
          <details style="margin-top: 14px">
            <summary class="muted" style="cursor: pointer">Or paste a folder path</summary>
            <form class="field" style="margin-top: 8px" (ngSubmit)="usePasted()">
              <input name="pasted" aria-label="Folder path" autocomplete="off" spellcheck="false" placeholder="D:\\Projects\\my-app" [ngModel]="pasted()" (ngModelChange)="pasted.set($event)" />
              <button type="submit" class="btn" [disabled]="!pasted().trim() || opening()">Open</button>
            </form>
          </details>
        </div>

        <div class="card big">
          <div class="ic"><lp-icon name="sparkles" [size]="24" /></div>
          <h3>Start a new project</h3>
          <p>Describe it, answer a few questions, and Launchpad plans the pages and creates the project.</p>
          <div style="margin-top: 14px">
            <button type="button" class="btn pri" (click)="store.go('new')">Start a new project</button>
          </div>
        </div>
      </div>

      @if (store.recentList().length) {
        <div class="label">Recent</div>
        <div class="card">
          @for (r of store.recentList(); track r.path) {
            <div class="row hover">
              <button type="button" class="recent" [disabled]="opening()" (click)="open(r.path)">
                <div class="name">{{ r.name }}</div>
                <div class="path"><code>{{ r.path }}</code></div>
              </button>
              @if (opening() === r.path) { <span class="spin"></span> }
            </div>
          }
        </div>
      }

      @if (store.settings(); as s) {
        <p class="ready">
          @if (s.assistant.ready) {
            <span class="pill"><span style="color: var(--ok)">●</span> {{ s.assistant.message }}</span>
          } @else {
            <span class="pill"><span style="color: var(--warn)">●</span> The assistant is not connected yet.</span>
            <button type="button" class="btn sm ghost" (click)="store.settingsOpen.set(true)">Set up Claude Code</button>
          }
        </p>
      }
    </div>
  `,
})
export class Projects {
  protected readonly store = inject(Store);
  protected readonly picking = signal(false);
  protected readonly opening = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly pasted = signal('');
  private abort: AbortController | null = null;

  protected async choose(): Promise<void> {
    this.error.set('');
    this.picking.set(true);
    this.abort = new AbortController();
    try {
      const path = await this.store.chooseFolder(this.abort.signal);
      if (path) await this.open(path);
    } catch (e) {
      if (!this.abort.signal.aborted) this.error.set(e instanceof Error ? e.message : 'Could not open the folder window.');
    } finally {
      this.picking.set(false);
    }
  }

  protected cancel(): void {
    this.abort?.abort();
    this.picking.set(false);
  }

  protected usePasted(): Promise<void> {
    return this.open(this.pasted().trim().replace(/^"|"$/g, ''));
  }

  protected async open(path: string): Promise<void> {
    if (!path) return;
    this.error.set('');
    this.opening.set(path);
    try {
      await this.store.openProject(path);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not open that folder.');
    } finally {
      this.opening.set(null);
    }
  }
}
