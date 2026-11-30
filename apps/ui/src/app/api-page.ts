import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from './api.service';
import { ENV_LABELS, ENV_ORDER, apiProblems, copyEnv, envIsEmpty, signInPrompt } from './api-form';
import type { ApiConfig, EndpointResult, EnvName, PlannedFile } from './models';
import { Workspace } from './workspace';

type UrlField = 'authUrl' | 'commandUrl' | 'queryUrl';

/**
 * The project's API settings: for each environment (development, UAT, production) the sign-in, command (writes) and
 * query (reads) addresses, any other named APIs, the API key and tenant, and how the app signs in.
 * Saving writes the environment files, in the shape the CoreKit auth package (ck-auth) expects, and sets up the
 * UAT and production builds in angular.json so the preview and the build can run with any of them.
 */
@Component({
  selector: 'app-api-page',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="lp-page" aria-labelledby="api-title">
      <h1 id="api-title" class="h3 mb-1">API and sign-in</h1>
      <p class="text-secondary mb-3">
        The addresses and keys this project's pages call, for each environment. Saving writes them into the project's environment files, so the assistant, the preview and your build all use the same settings.
      </p>

      @if (loading()) {
        <div class="d-flex align-items-center gap-2 text-secondary" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Loading…</div>
      } @else if (cfg) {
        @if (error()) {
          <div class="alert alert-danger" role="alert">{{ error() }}</div>
        }
        @if (savedNote(); as note) {
          <div class="alert alert-success" role="status">
            <div class="fw-semibold">Saved to the project</div>
            <ul class="mb-1 ps-3">
              @for (f of note.files; track f.path) {
                <li><code>{{ f.path }}</code> <span class="text-secondary">({{ f.action === 'create' ? 'new' : f.action === 'update' ? 'changed' : 'no change' }})</span></li>
              }
            </ul>
            <div class="small">{{ note.wiring }}</div>
            @if (nextPrompt(); as p) {
              <div class="mt-2 d-flex flex-wrap gap-2">
                <button type="button" class="btn btn-sm btn-primary" [disabled]="ws.needsKey()" (click)="buildSignIn()">Build the sign-in pages with the assistant</button>
                <button type="button" class="btn btn-sm btn-outline-secondary" (click)="ws.go('project')">Preview the project</button>
              </div>
            }
          </div>
        }

        <div class="alert alert-secondary py-2 small" role="note">
          These values go into a browser app, so anyone who can use the app can see them. They identify the app, they are not secrets. Never put a server secret here.
        </div>

        <div class="card mb-3">
          <div class="card-header fw-semibold">Environment</div>
          <div class="card-body">
            <div class="btn-group mb-3" role="tablist" aria-label="Environment">
              @for (e of envs; track e) {
                <button type="button" class="btn btn-outline-primary" [class.active]="env() === e" role="tab" [attr.aria-selected]="env() === e" (click)="env.set(e)">
                  {{ labels[e] }}
                  @if (isEmpty(e)) {
                    <span class="badge text-bg-light border ms-1">empty</span>
                  }
                </button>
              }
            </div>

            @if (env() !== 'development') {
              <div class="mb-3">
                <button type="button" class="btn btn-sm btn-outline-secondary me-2" (click)="copyFrom('development', false)">Start from Development (keep key and tenant, clear addresses)</button>
                <button type="button" class="btn btn-sm btn-outline-secondary" (click)="copyFrom('development', true)">Copy everything from Development</button>
              </div>
            }

            @for (f of urlFields; track f.key) {
              <div class="mb-3">
                <label class="form-label fw-semibold" [for]="'url-' + f.key">{{ f.label }}</label>
                <div class="input-group">
                  <input [id]="'url-' + f.key" class="form-control" type="text" spellcheck="false" autocomplete="off" [placeholder]="f.example" [(ngModel)]="cfg.envs[env()][f.key]" (ngModelChange)="touch()" [class.is-invalid]="!!problem(cfg.envs[env()][f.key])" />
                  <button type="button" class="btn btn-outline-secondary" [disabled]="!cfg.envs[env()][f.key].trim() || testing() === f.key" (click)="test(f.key, cfg.envs[env()][f.key])">{{ testing() === f.key ? 'Checking…' : 'Test' }}</button>
                </div>
                <div class="form-text">{{ f.help }}</div>
                @if (problem(cfg.envs[env()][f.key]); as p) {
                  <div class="invalid-feedback d-block">{{ p }}</div>
                }
                @if (results()[f.key]; as r) {
                  <div class="small mt-1" [class.text-success]="r.ok" [class.text-danger]="!r.ok" role="status">{{ r.ok ? '✓' : '✗' }} {{ r.message }}{{ r.ms ? ' (' + r.ms + ' ms)' : '' }}</div>
                }
              </div>
            }

            <div class="mb-3">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="fw-semibold">Other APIs (aliases)</span>
                <button type="button" class="btn btn-sm btn-outline-primary" (click)="addAlias()">Add an API</button>
              </div>
              <div class="form-text mb-2">Give each extra API a short name, for example <code>payments</code> or <code>payments</code>. Pages use it as <code>environment.aliases['payments']</code>.</div>
              @for (a of cfg.envs[env()].aliases; track $index; let i = $index) {
                <div class="row g-2 mb-2 align-items-start">
                  <div class="col-sm-3"><input class="form-control" type="text" aria-label="Alias name" placeholder="payments" spellcheck="false" [(ngModel)]="a.name" (ngModelChange)="touch()" /></div>
                  <div class="col-sm-7">
                    <input class="form-control" type="text" aria-label="Alias address" placeholder="https://…/api/v1/" spellcheck="false" [(ngModel)]="a.url" (ngModelChange)="touch()" [class.is-invalid]="!!problem(a.url)" />
                    @if (results()['alias:' + i]; as r) {
                      <div class="small mt-1" [class.text-success]="r.ok" [class.text-danger]="!r.ok">{{ r.ok ? '✓' : '✗' }} {{ r.message }}</div>
                    }
                  </div>
                  <div class="col-sm-2 d-flex gap-1">
                    <button type="button" class="btn btn-outline-secondary" [disabled]="!a.url.trim()" (click)="test('alias:' + i, a.url)">Test</button>
                    <button type="button" class="btn btn-outline-danger" [attr.aria-label]="'Remove ' + (a.name || 'this API')" (click)="removeAlias(i)">✕</button>
                  </div>
                </div>
              } @empty {
                <div class="text-secondary small">None. Add one if the project calls more than the three main APIs.</div>
              }
            </div>

            <div class="row g-3">
              <div class="col-md-6">
                <label class="form-label fw-semibold" for="api-key">API key</label>
                <input id="api-key" class="form-control" type="text" spellcheck="false" autocomplete="off" [(ngModel)]="cfg.envs[env()].apiKey" (ngModelChange)="touch()" />
                <div class="form-text">Sent in the <code>{{ cfg.apiKeyHeader }}</code> header on every call.</div>
              </div>
              <div class="col-md-6">
                <label class="form-label fw-semibold" for="tenant-id">Tenant id</label>
                <input id="tenant-id" class="form-control" type="text" spellcheck="false" autocomplete="off" [(ngModel)]="cfg.envs[env()].tenantId" (ngModelChange)="touch()" />
                <div class="form-text">Sent in the <code>{{ cfg.tenantHeader }}</code> header, and used when signing in.</div>
              </div>
              <div class="col-12">
                <label class="form-label fw-semibold" for="app-url">Where the app is served</label>
                <input id="app-url" class="form-control" type="text" spellcheck="false" autocomplete="off" placeholder="http://localhost:4200" [(ngModel)]="cfg.envs[env()].applicationUrl" (ngModelChange)="touch()" [class.is-invalid]="!!problem(cfg.envs[env()].applicationUrl)" />
                <div class="form-text">The app's own address in this environment. Sign-in with Microsoft uses it as the redirect address. Optional otherwise.</div>
              </div>
            </div>
          </div>
        </div>

        <div class="card mb-3">
          <div class="card-header fw-semibold">Sign-in and headers (the same in every environment)</div>
          <div class="card-body">
            <div class="mb-3">
              <div class="fw-semibold mb-1">How the app signs in</div>
              <div class="vstack gap-2" role="radiogroup" aria-label="Sign-in method">
                @for (m of methods; track m.id) {
                  <label class="card card-body flex-row align-items-start gap-3 py-2" [class.border-primary]="cfg.authMethod === m.id">
                    <input class="form-check-input mt-1" type="radio" name="auth-method" [checked]="cfg.authMethod === m.id" (change)="cfg.authMethod = m.id; touch()" />
                    <span>
                      <span class="fw-semibold">{{ m.label }}</span>
                      @if (m.id === 'ck-auth') {
                        <span class="badge text-bg-primary ms-1">Recommended</span>
                      }
                      <span class="d-block small text-secondary">{{ m.note }}</span>
                    </span>
                  </label>
                }
              </div>
            </div>
            <div class="row g-3">
              <div class="col-md-3"><label class="form-label" for="login-route">Login address</label><input id="login-route" class="form-control" type="text" [(ngModel)]="cfg.loginRoute" (ngModelChange)="touch()" /></div>
              <div class="col-md-3"><label class="form-label" for="home-route">After sign-in go to</label><input id="home-route" class="form-control" type="text" [(ngModel)]="cfg.homeRoute" (ngModelChange)="touch()" /></div>
              <div class="col-md-2"><label class="form-label" for="portal">Portal type</label><input id="portal" class="form-control" type="number" min="0" max="999" [(ngModel)]="cfg.portalTypeId" (ngModelChange)="touch()" /></div>
              <div class="col-md-2"><label class="form-label" for="key-header">API key header</label><input id="key-header" class="form-control" type="text" spellcheck="false" [(ngModel)]="cfg.apiKeyHeader" (ngModelChange)="touch()" /></div>
              <div class="col-md-2"><label class="form-label" for="tenant-header">Tenant header</label><input id="tenant-header" class="form-control" type="text" spellcheck="false" [(ngModel)]="cfg.tenantHeader" (ngModelChange)="touch()" /></div>
            </div>
          </div>
        </div>

        @if (problems().length) {
          <div class="alert alert-warning" role="alert">
            <div class="fw-semibold">Fix these before saving</div>
            <ul class="mb-0 ps-3">
              @for (p of problems(); track p) {
                <li>{{ p }}</li>
              }
            </ul>
          </div>
        }

        @if (plan(); as files) {
          <div class="card mb-3">
            <div class="card-header fw-semibold">What saving will do</div>
            <ul class="list-group list-group-flush">
              @for (f of files; track f.path) {
                <li class="list-group-item d-flex justify-content-between"><code>{{ f.path }}</code><span class="badge" [class]="f.action === 'create' ? 'badge text-bg-success' : f.action === 'update' ? 'badge text-bg-warning' : 'badge text-bg-light border'">{{ f.action === 'create' ? 'new' : f.action === 'update' ? 'changed' : 'no change' }}</span></li>
              }
              <li class="list-group-item small text-secondary">angular.json also gets "uat" and "production" setups that swap in the matching environment file (nothing is removed).</li>
            </ul>
          </div>
        }

        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <button type="button" class="btn btn-outline-secondary" [disabled]="!!problems().length || busy()" (click)="review()">Review what will change</button>
          <button type="button" class="btn btn-primary btn-lg" [disabled]="!!problems().length || busy() || !dirty()" (click)="save()">{{ busy() ? 'Saving…' : saved() && !dirty() ? 'Saved' : 'Save to the project' }}</button>
        </div>
      }
    </section>
  `,
})
export class ApiPage implements OnInit {
  protected readonly ws = inject(Workspace);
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
  /** The settings being edited. A plain object, bound to the form. */
  protected cfg: ApiConfig | null = null;
  /** What was last saved or loaded, to tell whether anything changed. */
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
    const root = this.ws.project()?.root;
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
    const root = this.ws.project()?.root;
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
    const root = this.ws.project()?.root;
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
    if (!prompt) return;
    this.ws.initialLabel.set('Build the sign-in pages');
    this.ws.initialPrompt.set(prompt);
    this.ws.go('build');
  }
}
