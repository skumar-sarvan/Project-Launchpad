import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Store } from './store';

/** Claude Code status and the model. Small on purpose: the assistant runs through the developer's own Claude Code. */
@Component({
  selector: 'lp-settings',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .scrim {
      position: fixed;
      inset: 0;
      z-index: 50;
      display: grid;
      place-items: center;
      padding: 20px;
      background: rgb(0 0 0 / 0.4);
    }
    .dlg {
      width: min(520px, 100%);
      max-height: 90vh;
      overflow: auto;
      padding: 22px;
      box-shadow: var(--shadow);
    }
    .dlg h2 {
      font-size: 18px;
      margin-bottom: 4px;
    }
    .block {
      margin-top: 18px;
    }
    .block > .t {
      margin-bottom: 6px;
      font-weight: 600;
    }
  `,
  template: `
    <div class="scrim" (click)="close()">
      <div class="card dlg" role="dialog" aria-modal="true" aria-labelledby="st-title" (click)="$event.stopPropagation()">
        <h2 id="st-title">Settings</h2>
        <p class="muted" style="margin: 0">The assistant runs through your own Claude Code sign-in. No key is stored here.</p>

        @if (store.settings(); as s) {
          <div class="block">
            <div class="t">Claude Code</div>
            <div class="notice" [class.warn]="!s.assistant.ready">
              <span>{{ s.assistant.message }}</span>
              <span class="sp"></span>
              <button type="button" class="btn sm" [disabled]="checking()" (click)="check()">{{ checking() ? 'Checking…' : 'Check again' }}</button>
            </div>
            @if (!s.assistant.ready) {
              <p class="muted" style="margin: 8px 0 0">Install Claude Code, then sign in by running <code>claude</code> once in a terminal. Come back and press Check again.</p>
            }
          </div>

          <div class="block">
            <label class="t" for="model" style="display: block">Model</label>
            <select id="model" class="input" [ngModel]="s.ccModel" (ngModelChange)="setModel($event)">
              @for (m of s.ccModels; track m.id) {
                <option [value]="m.id">{{ m.label }}</option>
              }
            </select>
            <p class="muted" style="margin: 6px 0 0">A lighter model is quicker for simple pages. The default is whatever Claude Code uses.</p>
          </div>

          <div class="block">
            <label style="display: flex; gap: 8px; align-items: flex-start">
              <input type="checkbox" [checked]="s.autoLearn" (change)="setAutoLearn($any($event.target).checked)" />
              <span><strong>Learn how a project is written when it is opened</strong><br /><span class="muted">Reads the code only (no AI, no usage) so the assistant follows its style.</span></span>
            </label>
          </div>
        }

        @if (error()) {
          <div class="notice bad" role="alert" style="margin-top: 14px">{{ error() }}</div>
        }

        <div style="margin-top: 22px; display: flex; justify-content: flex-end">
          <button type="button" class="btn pri" (click)="close()">Done</button>
        </div>
      </div>
    </div>
  `,
})
export class SettingsDialog {
  protected readonly store = inject(Store);
  protected readonly checking = signal(false);
  protected readonly error = signal('');

  protected close(): void {
    this.store.settingsOpen.set(false);
  }

  protected async check(): Promise<void> {
    this.checking.set(true);
    this.error.set('');
    try {
      await this.store.refreshSettings(true);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not check.');
    } finally {
      this.checking.set(false);
    }
  }

  protected async setModel(ccModel: string): Promise<void> {
    await this.save({ ccModel });
  }

  protected async setAutoLearn(autoLearn: boolean): Promise<void> {
    await this.save({ autoLearn });
  }

  private async save(update: { ccModel?: string; autoLearn?: boolean }): Promise<void> {
    this.error.set('');
    try {
      await this.store.saveSettings(update);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not save that.');
    }
  }
}
