import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CkControlsModule, CkDialogService, ToastService } from '@ck-core/ck-controls';
import { HasUnsavedChanges } from '../_shared/core/unsaved-changes.guard';
import { AU_STATES, Customer, CustomerApi, toFormValue, toUpdateRequest } from './customer.api';
import { NOTES_MAX_LENGTH, createCustomerForm } from './customer.form';

type LoadState = 'loading' | 'ready' | 'error' | 'notFound';

@Component({
  selector: 'app-customer-edit-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, CkControlsModule],
  templateUrl: './customer-edit.component.html',
  styleUrls: ['../_shared/page-layout.scss', './customer-edit.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerEditComponent implements HasUnsavedChanges {
  private readonly api = inject(CustomerApi);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(CkDialogService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly states = AU_STATES;
  protected readonly notesMax = NOTES_MAX_LENGTH;
  protected readonly form = createCustomerForm();

  protected readonly loadState = signal<LoadState>('loading');
  protected readonly customer = signal<Customer | null>(null);
  protected readonly saving = signal(false);
  protected readonly deleting = signal(false);
  protected readonly formError = signal('');
  protected readonly conflict = signal(false);
  /** Tracks form.dirty as a signal so the template can react to it. */
  protected readonly dirty = signal(false);
  protected readonly busy = computed(() => this.saving() || this.deleting());

  constructor() {
    this.form.valueChanges.subscribe(() => this.dirty.set(this.form.dirty));
    this.load();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.deleting();
  }

  protected load(): void {
    this.loadState.set('loading');
    this.conflict.set(false);
    this.formError.set('');
    this.api.get(this.id).subscribe({
      next: (customer) => this.apply(customer),
      error: (err: HttpErrorResponse) => this.loadState.set(err.status === 404 ? 'notFound' : 'error'),
    });
  }

  protected save(): void {
    if (this.busy()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }

    this.saving.set(true);
    this.formError.set('');
    this.api.update(this.id, toUpdateRequest(this.form.getRawValue(), this.customer()!.version)).subscribe({
      next: (customer) => {
        this.apply(customer); // takes the new version and clears the dirty state
        this.saving.set(false);
        this.toast.success('Customer saved');
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (err.status === 409 || err.status === 412) {
          this.conflict.set(true); // someone else saved first
        } else {
          this.formError.set(err.error?.message ?? 'We could not save your changes. Please try again.');
        }
      },
    });
  }

  protected async remove(): Promise<void> {
    const name = this.customer()?.businessName ?? 'this customer';
    const confirmed = await this.dialogs.deleteAsync(`Delete ${name}? This cannot be undone.`, { title: 'Delete customer' });
    if (!confirmed) {
      return;
    }
    this.deleting.set(true);
    this.api.remove(this.id).subscribe({
      next: () => {
        this.toast.success('Customer deleted');
        void this.router.navigate(['/customers']);
      },
      error: (err: HttpErrorResponse) => {
        this.deleting.set(false);
        this.formError.set(err.error?.message ?? 'We could not delete this customer. Please try again.');
      },
    });
  }

  private apply(customer: Customer): void {
    this.customer.set(customer);
    this.form.reset(toFormValue(customer));
    this.form.markAsPristine();
    this.dirty.set(false);
    this.conflict.set(false);
    this.loadState.set('ready');
  }

  private focusFirstInvalid(): void {
    this.host.nativeElement
      .querySelector<HTMLElement>('.ng-invalid:not(form) input, .ng-invalid:not(form) textarea')
      ?.focus();
  }
}
