import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from './core/api.service';
import { ENV_LABELS, ENV_ORDER, apiProblems, copyEnv, envIsEmpty, signInPrompt } from './core/api-form';
import type { ApiConfig, EndpointResult, EnvName, PlannedFile } from './core/models';
import { Store } from './store';

type UrlField = 'authUrl' | 'commandUrl' | 'queryUrl';

/**
 * The project's API settings: for each environment (development, UAT, production) the sign-in, command (writes) and
 * query (reads) addresses, any other named APIs, the API key and tenant, and how the app signs in. Saving writes the
 * environment files in the shape the CoreKit auth package expects, and sets up the UAT and production builds so the
 * preview and the build can run with any of them.
 */
@Component({
  selector: 'lp-api-settings',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .seg {
      display: inline-flex;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 8px;
    }
    .seg button {
      padding: 6px 14px;
      border: 0;
      border-right: 1px solid var(--line);
      background: var(--panel);
      color: var(--muted);
    }
    .seg button:last-child {
      border-right: 0;
    }
    .seg button.on {
      background: var(--accent-soft);
      color: var(--accent);
      font-weight: 600;
    }
    .box {
      padding: 18px;
    }
    .fl {
      display: block;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .help {
      margin-top: 4px;
      color: var(--muted);
      font-size: 12px;
    }
    .err {
      margin-top: 4px;
      color: var(--bad);
      font-size: 12px;
    }
    .okr {
      margin-top: 4px;
      font-size: 12px;
    }
    .field2 {
      margin-bottom: 16px;
    }
    .inline {
      display: flex;
      gap: 8px;
    }
    .g {
      display: grid;
      gap: 12px;
    }
    .g2 {
      grid-template-columns: 1fr 1fr;
    }
    .g5 {
      grid-template-columns: repeat(5, 1fr);
    }
    .alias {
      display: grid;
      grid-template-columns: 1fr 3fr auto;
      gap: 8px;
      margin-bottom: 8px;
      align-items: start;
    }
    .opt {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--panel);
      text-align: start;
      margin-bottom: 8px;
      width: 100%;
    }
    .opt.on {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .opt .mark {
      flex: none;
      width: 16px;
      height: 16px;
      margin-top: 3px;
      border: 1.5px solid var(--line);
      border-radius: 50%;
    }
    .opt.on .mark {
      border: 5px solid var(--accent);
    }
    .save {
      position: sticky;
      bottom: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin: 24px -20px -96px;
      padding: 14px 20px;
      border-top: 1px solid var(--line);
      background: var(--panel);
    }
    @media (max-width: 760px) {
      .g2,
      .g5,
      .alias {
        grid-template-columns: 1fr;
      }
    }
  `,
  template: `
    <div class="page">
      <h1 class="h1">API and sign-in</h1>
      <p class="lead">The addresses and keys this project's pages call, for each environment. Saving writes them into the project's environment files, so the assistant, the preview and your build all use the same settings.</p>

      @if (loading()) {
        <div class="muted" role="status"><span class="spin"></span> Loading…</div>
      } @else if (cfg) {
        @if (error()) { <div class="notice bad" role="alert" style="margin-bottom: 14px">{{ error() }}</div> }

        @if (savedNote(); as note) {
          <div class="notice" style="background: var(--ok-soft); margin-bottom: 14px; display: block">
            <strong>✓ Saved to the project</strong>
            <ul style="margin: 6px 0; padding-left: 18px">
              @for (f of note.files; track f.path) { <li><code>{{ f.path }}</code> <span class="muted">({{ f.action === 'create' ? 'new' : f.action === 'update' ? 'changed' : 'no change' }})</span></li> }
            </ul>
            <div class="muted">{{ note.wiring }}</div>
            @if (nextPrompt()) {
              <div style="margin-top: 10px; display: flex; gap: 8px; flex-wrap: wrap">
                <button type="button" class="btn pri sm" [disabled]="!store.ready()" (click)="buildSignIn()">Build the sign-in pages with the assistant</button>
                <button type="button" class="btn sm" (click)="store.go('pages')">Back to the pages</button>
              </div>
            }
          </div>
        }

        <div class="notice" style="margin-bottom: 14px">These values go into a browser app, so anyone who can use the app can see them. They identify the app, they are not secrets. Never put a server secret here.</div>

        <!-- Environment -->
        <div class="label" style="margin-top: 0">Environment</div>
        <div class="card box">
          <div class="seg" role="tablist" aria-label="Environment" style="margin-bottom: 16px">
            @for (e of envs; track e) {
              <button type="button" role="tab" [class.on]="env() === e" [attr.aria-selected]="env() === e" (click)="env.set(e)">{{ labels[e] }} @if (isEmpty(e)) { <span class="tag" style="margin-left: 4px">empty</span> }</button>
            }
          </div>

          @if (env() !== 'development') {
            <div style="margin-bottom: 16px; display: flex; gap: 8px; flex-wrap: wrap">
              <button type="button" class="btn sm" (click)="copyFrom('development', false)">Start from Development (keep key and tenant, clear addresses)</button>
              <button type="button" class="btn sm" (click)="copyFrom('development', true)">Copy everything from Development</button>
            </div>
          }

          @for (f of urlFields; track f.key) {
            <div class="field2">
              <label class="fl" [for]="'url-' + f.key">{{ f.label }}</label>
              <div class="inline">
                <input [id]="'url-' + f.key" class="input" type="text" spellcheck="false" autocomplete="off" [placeholder]="f.example" [(ngModel)]="cfg.envs[env()][f.key]" (ngModelChange)="touch()" />
                <button type="button" class="btn" [disabled]="!cfg.envs[env()][f.key].trim() || testing() === f.key" (click)="test(f.key, cfg.envs[env()][f.key])">{{ testing() === f.key ? 'Checking…' : 'Test' }}</button>
              </div>
              <div class="help">{{ f.help }}</div>
              @if (problem(cfg.envs[env()][f.key]); as p) { <div class="err">{{ p }}</div> }
              @if (results()[f.key]; as r) { <div class="okr" [style.color]="r.ok ? 'var(--ok)' : 'var(--bad)'" role="status">{{ r.ok ? '✓' : '✗' }} {{ r.message }}{{ r.ms ? ' (' + r.ms + ' ms)' : '' }}</div> }
            </div>
          }

          <div class="field2">
            <div style="display: flex; align-items: center; margin-bottom: 4px"><span class="fl" style="margin: 0">Other APIs (aliases)</span><span class="sp"></span><button type="button" class="btn sm" (click)="addAlias()">Add an API</button></div>
            <div class="help" style="margin-bottom: 8px">Give each extra API a short name, for example <code>payments</code>. Pages use it as <code>environment.aliases['payments']</code>.</div>
            @for (a of cfg.envs[env()].aliases; track $index; let i = $index) {
              <div class="alias">
                <input class="input" type="text" aria-label="Alias name" placeholder="payments" spellcheck="false" [(ngModel)]="a.name" (ngModelChange)="touch()" />
                <div>
                  <input class="input" type="text" aria-label="Alias address" placeholder="https://…/api/v1/" spellcheck="false" [(ngModel)]="a.url" (ngModelChange)="touch()" />
                  @if (results()['alias:' + i]; as r) { <div class="okr" [style.color]="r.ok ? 'var(--ok)' : 'var(--bad)'">{{ r.ok ? '✓' : '✗' }} {{ r.message }}</div> }
                </div>
                <span class="inline">
                  <button type="button" class="btn" [disabled]="!a.url.trim()" (click)="test('alias:' + i, a.url)">Test</button>
                  <button type="button" class="btn danger" [attr.aria-label]="'Remove ' + (a.name || 'this API')" (click)="removeAlias(i)">✕</button>
                </span>
              </div>
            } @empty {
              <div class="help">None. Add one if the project calls more than the three main APIs.</div>
            }
          </div>

          <div class="g g2">
            <div>
              <label class="fl" for="api-key">API key</label>
              <input id="api-key" class="input" type="text" spellcheck="false" autocomplete="off" [(ngModel)]="cfg.envs[env()].apiKey" (ngModelChange)="touch()" />
              <div class="help">Sent in the <code>{{ cfg.apiKeyHeader }}</code> header on every call.</div>
            </div>
            <div>
              <label class="fl" for="tenant-id">Tenant id</label>
              <input id="tenant-id" class="input" type="text" spellcheck="false" autocomplete="off" [(ngModel)]="cfg.envs[env()].tenantId" (ngModelChange)="touch()" />
              <div class="help">Sent in the <code>{{ cfg.tenantHeader }}</code> header, and used when signing in.</div>
            </div>
          </div>
          <div style="margin-top: 12px">
            <label class="fl" for="app-url">Where the app is served</label>
            <input id="app-url" class="input" type="text" spellcheck="false" autocomplete="off" placeholder="http://localhost:4200" [(ngModel)]="cfg.envs[env()].applicationUrl" (ngModelChange)="touch()" />
            <div class="help">The app's own address in this environment. Sign-in with Microsoft uses it as the redirect address. Optional otherwise.</div>
          </div>
        </div>

        <!-- Sign-in -->
        <div class="label">Sign-in and headers (the same in every environment)</div>
        <div class="card box">
          <div class="fl">How the app signs in</div>
          <div role="radiogroup" aria-label="Sign-in method" style="margin-bottom: 16px">
            @for (m of methods; track m.id) {
              <button type="button" class="opt" [class.on]="cfg.authMethod === m.id" role="radio" [attr.aria-checked]="cfg.authMethod === m.id" (click)="cfg.authMethod = m.id; touch()">
                <span class="mark"></span>
                <span><strong>{{ m.label }}</strong> @if (m.id === 'ck-auth') { <span class="tag a">Recommended</span> }<br /><span class="muted">{{ m.note }}</span></span>
              </button>
            }
          </div>
          <div class="g g5">
            <div><label class="fl" for="login-route">Login address</label><input id="login-route" class="input" type="text" [(ngModel)]="cfg.loginRoute" (ngModelChange)="touch()" /></div>
            <div><label class="fl" for="home-route">After sign-in</label><input id="home-route" class="input" type="text" [(ngModel)]="cfg.homeRoute" (ngModelChange)="touch()" /></div>
            <div><label class="fl" for="portal">Portal type</label><input id="portal" class="input" type="number" min="0" max="999" [(ngModel)]="cfg.portalTypeId" (ngModelChange)="touch()" /></div>
            <div><label class="fl" for="key-header">API key header</label><input id="key-header" class="input" type="text" spellcheck="false" [(ngModel)]="cfg.apiKeyHeader" (ngModelChange)="touch()" /></div>
            <div><label class="fl" for="tenant-header">Tenant header</label><input id="tenant-header" class="input" type="text" spellcheck="false" [(ngModel)]="cfg.tenantHeader" (ngModelChange)="touch()" /></div>
          </div>
        </div>

        @if (problems().length) {
          <div class="notice warn" role="alert" style="margin-top: 14px; display: block">
            <strong>Fix these before saving</strong>
            <ul style="margin: 6px 0 0; padding-left: 18px">@for (p of problems(); track p) { <li>{{ p }}</li> }</ul>
          </div>
        }

        @if (plan(); as files) {
          <div class="label">What saving will do</div>
          <div class="card">
            @for (f of files; track f.path) {
              <div class="row"><code>{{ f.path }}</code><span class="sp"></span><span class="tag" [class.g]="f.action === 'create'" [class.w]="f.action === 'update'">{{ f.action === 'create' ? 'new' : f.action === 'update' ? 'changed' : 'no change' }}</span></div>
            }
            <div class="row muted" style="font-size: 12px">angular.json also gets "uat" and "production" setups that swap in the matching environment file. Nothing is removed.</div>
          </div>
        }

        <div class="save">
          <button type="button" class="btn" [disabled]="!!problems().length || busy()" (click)="review()">Review what will change</button>
          <span class="sp"></span>
          @if (dirty()) { <span class="muted">Unsaved changes</span> }
          <button type="button" class="btn pri" [disabled]="!!problems().length || busy() || !dirty()" (click)="save()">{{ busy() ? 'Saving…' : saved() && !dirty() ? 'Saved' : 'Save to the project' }}</button>
        </div>
      }
    </div>
  `,
})
export class ApiSettings implements OnInit {
  protected readonly store = inject(Store);
  private readonly api = inject(ApiService);

  protected readonly envs = ENV_ORDER;
  protected readonly labels = ENV_LABELS;
  protected readonly env = signal<EnvName>('development');
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly saved = signal(false);
  protected readonly plan = signal<PlannedFile[] | null>(null);
  protected readonly savedNote = signal<{ files: PlannedFile[]; wiring: string } | null>(null);
  protected readonly results = signal<Record<string, EndpointResult>>({});
  protected readonly testing = signal<string | null>(null);
  /** The settings being edited. A plain object bound to the form. */
  protected cfg: ApiConfig | null = null;
  private snapshot = '';
  /** Bumped on every edit so the checks below are worked out again. */
  private readonly version = signal(0);

  protected readonly urlFields: { key: UrlField; label: string; example: string; help: string }[] = [
    { key: 'authUrl', label: 'Sign-in API', example: 'https://auth-api.example.com/api/v1/', help: 'Login, refresh token and password flows. Called apiAuthUrl in the environment.' },
    { key: 'commandUrl', label: 'Command API (writes)', example: 'https://command-api.example.com/api/v1/', help: 'Creates, changes and deletes.' },
    { key: 'queryUrl', label: 'Query API (reads)', example: 'https://query-api.example.com/api/v1/', help: 'Lists and lookups.' },
  ];
  protected readonly methods: { id: ApiConfig['authMethod']; label: string; note: string }[] = [
    { id: 'ck-auth', label: 'CoreKit auth (ck-auth)', note: 'The standard for CoreKit projects. The login pages, session and route guards come from the package.' },
    { id: 'bearer', label: 'Bearer token, written by the assistant', note: 'For an API that is not the CoreKit one. The assistant writes a login page, a token service and an interceptor.' },
    { id: 'none', label: 'No sign-in', note: 'The pages are public.' },
  ];

  protected readonly problems = computed(() => {
    this.version();
    return this.cfg ? apiProblems(this.cfg) : [];
  });
  protected readonly dirty = computed(() => {
    this.version();
    return !!this.cfg && JSON.stringify(this.cfg) !== this.snapshot;
  });
  protected readonly nextPrompt = computed(() => (this.cfg ? signInPrompt(this.cfg) : null));

  async ngOnInit(): Promise<void> {
    const root = this.store.project()?.root;
    if (!root) return;
    try {
      const res = await this.api.request<{ config: ApiConfig; saved: boolean }>('GET', `/api/projects/api-config?path=${encodeURIComponent(root)}`);
      this.cfg = res.config;
      this.snapshot = JSON.stringify(res.config);
      this.saved.set(res.saved);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not read the settings.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Closing the tab with settings that were not saved would lose them, so the browser asks first. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.dirty()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  protected touch(): void {
    this.version.update((v) => v + 1);
    this.plan.set(null);
    this.savedNote.set(null);
  }

  protected problem(url: string): string | null {
    return url.trim() && !/^https?:\/\/[^\s'"`\\]+$/i.test(url.trim()) ? 'Use a full address that starts with http:// or https://.' : null;
  }

  protected isEmpty(env: EnvName): boolean {
    this.version();
    return !!this.cfg && envIsEmpty(this.cfg.envs[env]);
  }

  protected copyFrom(from: EnvName, keepAddresses: boolean): void {
    if (!this.cfg) return;
    this.cfg.envs[this.env()] = copyEnv(this.cfg.envs[from], { keepAddresses });
    this.touch();
  }

  protected addAlias(): void {
    this.cfg?.envs[this.env()].aliases.push({ name: '', url: '' });
    this.touch();
  }

  protected removeAlias(index: number): void {
    this.cfg?.envs[this.env()].aliases.splice(index, 1);
    this.results.update((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('alias:'))));
    this.touch();
  }

  /** Calls the address from this computer, with the key and tenant a real call would send. */
  protected async test(key: string, url: string): Promise<void> {
    if (!this.cfg) return;
    this.testing.set(key);
    const e = this.cfg.envs[this.env()];
    try {
      const r = await this.api.request<EndpointResult>('POST', '/api/projects/api-config/test', { url: url.trim(), apiKeyHeader: this.cfg.apiKeyHeader, apiKey: e.apiKey, tenantHeader: this.cfg.tenantHeader, tenantId: e.tenantId });
      this.results.update((all) => ({ ...all, [key]: r }));
    } catch (err) {
      this.results.update((all) => ({ ...all, [key]: { url, ok: false, status: null, ms: null, message: err instanceof Error ? err.message : 'Could not check that address.' } }));
    } finally {
      this.testing.set(null);
    }
  }

  protected async review(): Promise<void> {
    const root = this.store.project()?.root;
    if (!root || !this.cfg) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.plan.set((await this.api.request<{ files: PlannedFile[] }>('POST', '/api/projects/api-config/plan', { path: root, config: this.cfg })).files);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not work out the changes.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async save(): Promise<void> {
    const root = this.store.project()?.root;
    if (!root || !this.cfg) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const res = await this.api.request<{ files: PlannedFile[]; wiring: string }>('PUT', '/api/projects/api-config', { path: root, config: this.cfg });
      this.snapshot = JSON.stringify(this.cfg);
      this.saved.set(true);
      this.plan.set(null);
      this.savedNote.set(res);
      this.version.update((v) => v + 1);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not save the settings.');
    } finally {
      this.busy.set(false);
    }
  }

  protected buildSignIn(): void {
    const prompt = this.nextPrompt();
    if (prompt) this.store.askAssistant(prompt, 'Build the sign-in pages');
  }
}
