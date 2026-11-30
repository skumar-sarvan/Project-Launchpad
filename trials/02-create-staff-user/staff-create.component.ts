import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CkControlsModule, ToastService } from '@ck-core/ck-controls';
import { HasUnsavedChanges } from '../_shared/core/unsaved-changes.guard';
import { Role, StaffApi, toCreateStaffRequest } from './staff.api';
import { createStaffForm } from './staff.form';

@Component({
  selector: 'app-staff-create-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, CkControlsModule],
  templateUrl: './staff-create.component.html',
  styleUrls: ['../_shared/page-layout.scss', './staff-create.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaffCreateComponent implements HasUnsavedChanges {
  private readonly api = inject(StaffApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly form = createStaffForm();
  protected readonly roles = signal<Role[]>([]);
  protected readonly rolesLoading = signal(true);
  protected readonly rolesFailed = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');
  private saved = false;

  constructor() {
    this.loadRoles();
    // A duplicate-email message is only true until the user changes the email.
    this.form.controls.email.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.formError.set(''));
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved;
  }

  protected loadRoles(): void {
    this.rolesLoading.set(true);
    this.rolesFailed.set(false);
    this.api.roles().subscribe({
      next: (roles) => {
        this.roles.set(roles);
        this.rolesLoading.set(false);
      },
      error: () => {
        this.rolesFailed.set(true);
        this.rolesLoading.set(false);
      },
    });
  }

  protected cancel(): void {
    void this.router.navigate(['/staff']); // the guard asks first if there are unsaved changes
  }

  protected submit(): void {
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

    this.api.create(toCreateStaffRequest(this.form.getRawValue())).subscribe({
      next: () => {
        this.saved = true; // so the unsaved-changes guard lets us leave
        this.toast.success('Staff member added');
        void this.router.navigate(['/staff']);
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (err.status === 409) {
          // ck-input cannot show a custom message on one field, so say it at the top and move focus there.
          this.formError.set('A staff member with this email already exists. Use a different email address.');
          this.host.nativeElement.querySelector<HTMLElement>('ck-input[formControlName="email"] input')?.focus();
        } else {
          this.formError.set(err.error?.message ?? 'We could not save this staff member. Please try again.');
        }
      },
    });
  }

  private focusFirstInvalid(): void {
    this.host.nativeElement
      .querySelector<HTMLElement>('.ng-invalid:not(form) input, .ng-invalid:not(form) textarea')
      ?.focus();
  }
}
