import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { ApiError, ApiService } from './api.service';
import type { EnvName, PreviewStatus } from './models';
import { Workspace } from './workspace';

const STOPPED: PreviewStatus = { state: 'stopped', url: null, port: null, configuration: null, message: null, buildOk: null, log: [] };

/** Joins the preview address and a page's route into one address. */
export function previewAddress(base: string, route?: string | null): string {
  const root = base.replace(/\/+$/, '');
  if (!route || route === '/') return `${root}/`;
  return `${root}/${route.replace(/^\/+/, '')}`;
}

/**
 * The open project's preview: its own dev server, started and stopped from Launchpad. One place keeps the state,
 * so the sidebar, the Project screen, the page list and the assistant's cards all show the same thing.
 */
@Injectable({ providedIn: 'root' })
export class PreviewService {
  private readonly api = inject(ApiService);
  private readonly ws = inject(Workspace);

  readonly status = signal<PreviewStatus>(STOPPED);
  readonly busy = signal(false);
  /** Why the last attempt did not work, in plain words. */
  readonly error = signal('');
  /** A short reason for the error, when the server gave one ("not-installed" lets the page offer to install). */
  readonly errorCode = signal<string | null>(null);
  private timer: ReturnType<typeof setInterval> | null = null;
  private watching = '';

  constructor() {
    // A different project means a different server to look at.
    effect(() => {
      const root = this.ws.project()?.root ?? '';
      untracked(() => {
        this.watching = root;
        this.error.set('');
        this.errorCode.set(null);
        this.status.set(STOPPED);
        if (root) void this.refresh();
        else this.stopTimer();
      });
    });
  }

  private async refresh(): Promise<void> {
    const root = this.watching;
    if (!root) return;
    try {
      const s = await this.api.request<PreviewStatus>('GET', `/api/preview?path=${encodeURIComponent(root)}`);
      if (root !== this.watching) return;
      this.status.set(s);
      if (s.state === 'starting' || s.state === 'running') this.startTimer();
      else this.stopTimer();
    } catch {
      /* the status stays as it was */
    }
  }

  private startTimer(): void {
    if (this.timer) return;
    // Quick while it is starting, slower once it runs (to notice if it stops by itself).
    this.timer = setInterval(() => void this.refresh(), 2000);
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Starts the dev server. Resolves when it has been asked to start (it may still be starting). */
  async start(configuration?: EnvName): Promise<PreviewStatus | null> {
    const root = this.ws.project()?.root;
    if (!root || this.busy()) return null;
    this.busy.set(true);
    this.error.set('');
    this.errorCode.set(null);
    try {
      const s = await this.api.request<PreviewStatus>('POST', '/api/preview/start', { path: root, ...(configuration ? { configuration } : {}) });
      this.status.set(s);
      this.startTimer();
      return s;
    } catch (e) {
      this.error.set(e instanceof ApiError || e instanceof Error ? e.message : 'The preview could not start.');
      this.errorCode.set(e instanceof ApiError ? e.code : null);
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  async stop(): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    this.busy.set(true);
    try {
      this.status.set(await this.api.request<PreviewStatus>('POST', '/api/preview/stop', { path: root }));
      this.stopTimer();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not stop the preview.');
    } finally {
      this.busy.set(false);
    }
  }

  /** Waits until the server is ready (or has failed). Returns the final status. */
  private async untilReady(timeoutMs = 120_000): Promise<PreviewStatus> {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      await this.refresh();
      const s = this.status();
      if (s.state === 'running' || s.state === 'failed' || s.state === 'stopped') return s;
      await new Promise((r) => setTimeout(r, 1000));
    }
    return this.status();
  }

  /**
   * Opens the project, or one page of it, in a new browser tab. If the server is not running it is started first, and the
   * tab shows a short message until the project has been compiled. The tab is opened at once, from the click, so the
   * browser does not block it as a pop-up.
   */
  async open(route?: string | null, configuration?: EnvName): Promise<void> {
    const current = this.status();
    if (current.state === 'running' && current.url && (!configuration || current.configuration === configuration || (!current.configuration && configuration === 'development'))) {
      window.open(previewAddress(current.url, route), '_blank', 'noopener');
      return;
    }
    const tab = window.open('', '_blank');
    if (tab) {
      try {
        tab.document.title = 'Starting the preview…';
        tab.document.body.style.cssText = 'font-family:system-ui,sans-serif;padding:2rem;color:#333';
        tab.document.body.textContent = 'Launchpad is starting the preview and compiling your project. This tab will show your page when it is ready (about half a minute).';
      } catch {
        /* a tab that cannot be written to still gets the address */
      }
    }
    if (current.state === 'running') await this.stop();
    const started = await this.start(configuration);
    if (!started) {
      tab?.close();
      return;
    }
    const s = await this.untilReady();
    if (s.state === 'running' && s.url) {
      const target = previewAddress(s.url, route);
      if (tab && !tab.closed) tab.location.href = target;
      else window.open(target, '_blank', 'noopener');
    } else {
      tab?.close();
      this.error.set(s.message ?? 'The preview did not start. See the log on the Project screen.');
    }
  }
}
