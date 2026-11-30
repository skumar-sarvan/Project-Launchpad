import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule, CkDialogService, ToastService } from '@ck-core/ck-controls';
import { HasUnsavedChanges } from '../_shared/core/unsaved-changes.guard';
import { Service, SettingsApi } from './settings.api';
import {
  BookingSettings,
  SLOT_OPTIONS,
  applySettings,
  createBlackoutGroup,
  createSettingsForm,
  syncSameDay,
  toSettingsRequest,
} from './settings.form';

type LoadState = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-booking-settings-page',
  standalone: true,
  imports: [ReactiveFormsModule, CkControlsModule],
  templateUrl: './settings.component.html',
  styleUrls: ['../_shared/page-layout.scss', './settings.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent implements HasUnsavedChanges {
  private readonly api = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(CkDialogService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly slotOptions = SLOT_OPTIONS;
  protected readonly form = createSettingsForm();

  protected readonly loadState = signal<LoadState>('loading');
  protected readonly services = signal<Service[]>([]);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');
  protected readonly conflict = signal(false);
  protected readonly dirty = signal(false);
  private current: BookingSettings | null = null;

  constructor() {
    this.form.valueChanges.subscribe(() => this.dirty.set(this.form.dirty));
    this.form.controls.allowSameDay.valueChanges.subscribe(() => syncSameDay(this.form));
    this.load();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected load(): void {
    this.loadState.set('loading');
    this.conflict.set(false);
    this.formError.set('');
    this.api.load().subscribe({
      next: ({ settings, services }) => {
        this.services.set(services);
        this.apply(settings);
      },
      error: () => this.loadState.set('error'),
    });
  }

  protected addBlackout(): void {
    this.form.controls.blackouts.push(createBlackoutGroup());
    this.form.markAsDirty();
    this.dirty.set(true);
  }

  protected removeBlackout(index: number): void {
    this.form.controls.blackouts.removeAt(index);
    this.form.markAsDirty();
    this.dirty.set(true);
  }

  /** Puts the form back to what was last saved. Asks first, because it throws work away. */
  protected async revert(): Promise<void> {
    if (!this.current || !this.form.dirty) {
      return;
    }
    if (await this.dialogs.confirmAsync('Discard your changes and go back to the saved settings?', { buttonName: 'Discard', closeButtonName: 'Keep editing' })) {
      this.apply(this.current);
    }
  }

  protected save(): void {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }
    this.saving.set(true);
    this.formError.set('');
    this.api.save(toSettingsRequest(this.form, this.current!.version)).subscribe({
      next: (saved) => {
        this.apply(saved); // takes the new version and clears the dirty state
        this.saving.set(false);
        this.toast.success('Booking settings saved');
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (err.status === 409 || err.status === 412) {
          this.conflict.set(true);
        } else {
          this.formError.set(err.error?.message ?? 'We could not save the settings. Please try again.');
        }
      },
    });
  }

  private apply(settings: BookingSettings): void {
    this.current = settings;
    applySettings(this.form, settings);
    this.dirty.set(false);
    this.conflict.set(false);
    this.loadState.set('ready');
  }

  private focusFirstInvalid(): void {
    this.host.nativeElement
      .querySelector<HTMLElement>('.ng-invalid:not(form):not([formGroupName]):not([formArrayName]) input')
      ?.focus();
  }
}
