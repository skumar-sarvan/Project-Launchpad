import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Workspace } from './workspace';

@Component({
  selector: 'app-settings-dialog',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="modal-backdrop fade show"></div>
    <div class="modal d-block" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="settings-title" (keydown.escape)="close()" (click)="onBackdrop($event)">
      <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
        <form class="modal-content" (ngSubmit)="save()" #form="ngForm">
          <div class="modal-header">
            <h2 class="modal-title fs-5" id="settings-title">Settings</h2>
            <button type="button" class="btn-close" aria-label="Close" (click)="close()"></button>
          </div>

          <div class="modal-body vstack gap-3">
            <section aria-labelledby="assistant-title">
              <h3 id="assistant-title" class="h6 mb-2">The assistant</h3>
              @if (ws.settings()?.claude; as c) {
                <div class="card card-body py-2">
                  <div class="d-flex align-items-start gap-2">
                    <span class="lp-dot mt-2" [class]="'lp-dot ' + (c.found && c.signedIn !== false ? 'is-ok' : c.found ? 'is-warn' : 'is-fail')" aria-hidden="true"></span>
                    <div class="flex-grow-1">
                      <div class="fw-semibold">Claude Code</div>
                      <div class="small" [class.text-success-emphasis]="c.found && c.signedIn !== false" [class.text-danger-emphasis]="!c.found">{{ c.message }}</div>
                      @if (c.path) {
                        <div class="small text-secondary text-break">{{ c.path }}</div>
                      }
                    </div>
                    <button type="button" class="btn btn-sm btn-outline-secondary text-nowrap" [disabled]="checking()" (click)="check()">{{ checking() ? 'Checking…' : 'Check again' }}</button>
                  </div>
                </div>
              }
              <p class="form-text mb-0 mt-2">
                Launchpad uses the Claude Code on this computer, with your own sign-in (for example the one from the VS Code extension). No API key is needed, and Launchpad never sees your sign-in. What it uses counts against your Claude plan.
              </p>
              @if (ws.settings()?.assistant; as a) {
                <div class="small mt-2" [class.text-success-emphasis]="a.ready" [class.text-danger-emphasis]="!a.ready" role="status">{{ a.ready ? '✓' : '✗' }} {{ a.message }}</div>
              }
            </section>

            <div>
              <label class="form-label fw-semibold" for="ccModel">Model for Claude Code</label>
              <select id="ccModel" name="ccModel" class="form-select" [(ngModel)]="ccModel">
                @for (m of ws.settings()?.ccModels ?? []; track m.id) {
                  <option [value]="m.id">{{ m.label }}</option>
                }
              </select>
              <div class="form-text">If you are running low on your plan, Sonnet uses less of it.</div>
            </div>

            <div class="form-check">
              <input class="form-check-input" type="checkbox" id="autoLearn" name="autoLearn" [(ngModel)]="autoLearn" />
              <label class="form-check-label" for="autoLearn">Learn how a project is written when it is opened</label>
              <div class="form-text">Launchpad reads the project's folders, habits and a few pages (no Claude, no usage) and keeps a style guide so the assistant follows the project. Files that can hold secrets are never read.</div>
            </div>

            <details class="border rounded p-2" [open]="ws.settings()?.hasKey || ws.settings()?.provider === 'api'">
              <summary class="small fw-semibold">Advanced: use a Claude API key instead</summary>
              <div class="mt-3 vstack gap-3">
                <div>
                  <label class="form-label" for="apiKey">Claude API key</label>
                  <input id="apiKey" name="apiKey" class="form-control" type="password" autocomplete="off" spellcheck="false" [placeholder]="keyPlaceholder()" [(ngModel)]="apiKey" />
                  <div class="form-text">
                    Only if you do not want to use Claude Code. API usage is billed separately from your plan, by prepaid credit at console.anthropic.com. Kept on this computer in your user folder.
                    @if (ws.settings()?.keySource === 'env') {
                      A key from the ANTHROPIC_API_KEY setting is in use.
                    }
                  </div>
                  @if (ws.settings()?.hasKey && ws.settings()?.keySource === 'file') {
                    <button type="button" class="btn btn-link btn-sm px-0 text-danger" (click)="removeKey()">Remove the saved key</button>
                  }
                </div>
                <div class="form-check">
                  <input class="form-check-input" type="checkbox" id="preferKey" name="preferKey" [(ngModel)]="preferKey" />
                  <label class="form-check-label" for="preferKey">Use the API key even when Claude Code is available</label>
                </div>
                <div>
                  <label class="form-label" for="model">API model</label>
                  <select id="model" name="model" class="form-select" [(ngModel)]="model">
                    @for (m of models(); track m.id) {
                      <option [value]="m.id">{{ m.label }}</option>
                    }
                  </select>
                </div>
              </div>
            </details>

            @if (error()) {
              <div class="alert alert-danger mb-0" role="alert">{{ error() }}</div>
            }
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-outline-secondary" (click)="close()">Cancel</button>
            <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ saving() ? 'Saving' : 'Save' }}</button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class SettingsDialog {
  protected readonly ws = inject(Workspace);

  protected apiKey = '';
  protected model = this.ws.settings()?.model ?? '';
  protected ccModel = this.ws.settings()?.ccModel ?? '';
  protected preferKey = this.ws.settings()?.provider === 'api';
  protected autoLearn = this.ws.settings()?.autoLearn ?? true;
  protected readonly saving = signal(false);
  protected readonly checking = signal(false);
  protected readonly error = signal('');

  protected readonly models = computed(() => {
    const s = this.ws.settings();
    if (!s) return [];
    // A model typed into the settings file by hand still shows up.
    return s.models.some((m) => m.id === s.model) ? s.models : [{ id: s.model, label: s.model }, ...s.models];
  });

  protected readonly keyPlaceholder = computed(() => {
    const s = this.ws.settings();
    return s?.hasKey ? `Saved key ending ${s.keyHint}. Paste a new one to replace it.` : 'Paste your key (starts with sk-ant-)';
  });

  protected close(): void {
    this.ws.settingsOpen.set(false);
  }

  protected onBackdrop(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal')) this.close();
  }

  /** Asks Claude Code again whether it is installed and signed in (for example after signing in). */
  protected async check(): Promise<void> {
    this.checking.set(true);
    try {
      await this.ws.refreshSettings(true);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not check Claude Code.');
    } finally {
      this.checking.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      const update: { apiKey?: string; model?: string; provider?: 'auto' | 'api'; ccModel?: string; autoLearn?: boolean } = { model: this.model, ccModel: this.ccModel, provider: this.preferKey ? 'api' : 'auto', autoLearn: this.autoLearn };
      if (this.apiKey.trim()) update.apiKey = this.apiKey;
      await this.ws.saveSettings(update);
      this.close();
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not save the settings.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async removeKey(): Promise<void> {
    try {
      await this.ws.saveSettings({ apiKey: '' });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not remove the key.');
    }
  }
}
