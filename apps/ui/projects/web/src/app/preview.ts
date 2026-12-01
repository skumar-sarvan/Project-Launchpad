import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { ApiError, ApiService } from './core/api.service';
import type { PreviewStatus } from './core/models';
import { Store } from './store';

const STOPPED: PreviewStatus = { state: 'stopped', url: null, port: null, configuration: null, message: null, buildOk: null, log: [] };

/** Joins the preview address and a page's route into one address. */
export function previewAddress(base: string, route?: string | null): string {
  const root = base.replace(/\/+$/, '');
  if (!route || route === '/') return `${root}/`;
  return `${root}/${route.replace(/^\/+/, '')}`;
}

/** The open project's preview: its own dev server, started and stopped from Launchpad. */
@Injectable({ providedIn: 'root' })
export class Preview {
  private readonly api = inject(ApiService);
  private readonly store = inject(Store);

  readonly status = signal<PreviewStatus>(STOPPED);
  readonly busy = signal(false);
  readonly error = signal('');
  private timer: ReturnType<typeof setInterval> | null = null;
  private watching = '';

  constructor() {
    effect(() => {
      const root = this.store.project()?.root ?? '';
      untracked(() => {
        this.watching = root;
        this.error.set('');
        this.status.set(STOPPED);
        if (root) void this.refresh();
        else this.stopTimer();
      });
    });
  }

  async refresh(): Promise<void> {
    const root = this.watching;
    if (!root) return;
    try {
      const s = await this.api.request<PreviewStatus>('GET', `/api/preview?path=${encodeURIComponent(root)}`);
      if (root !== this.watching) return;
      // Only publish a change, so nothing that watches the status wakes up every two seconds for no reason.
      const now = this.status();
      const same = now.state === s.state && now.url === s.url && now.message === s.message && now.buildOk === s.buildOk && now.log.length === s.log.length;
      if (!same) this.status.set(s);
      if (s.state === 'starting' || s.state === 'running') this.startTimer();
      else this.stopTimer();
    } catch {
      /* the status stays as it was */
    }
  }

  private startTimer(): void {
    if (!this.timer) this.timer = setInterval(() => void this.refresh(), 4000);
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async start(): Promise<void> {
    const root = this.store.project()?.root;
    if (!root || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.status.set(await this.api.request<PreviewStatus>('POST', '/api/preview/start', { path: root }));
      this.startTimer();
    } catch (e) {
      this.error.set(e instanceof ApiError || e instanceof Error ? e.message : 'The preview could not start.');
    } finally {
      this.busy.set(false);
    }
  }

  async stop(): Promise<void> {
    const root = this.store.project()?.root;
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

  /** Opens the running app in a new browser tab (starting it first is done with the Start button). */
  openTab(route?: string | null): void {
    const s = this.status();
    if (s.state === 'running' && s.url) window.open(previewAddress(s.url, route), '_blank', 'noopener');
  }
}
