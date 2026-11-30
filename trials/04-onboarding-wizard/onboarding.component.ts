import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule } from '@ck-core/ck-controls';
import { HasUnsavedChanges } from '../_shared/core/unsaved-changes.guard';
import { OnboardingApi, toOnboardingRequest } from './onboarding.api';
import {
  AU_STATES,
  BUSINESS_TYPES,
  CONTACT_WINDOWS,
  CUSTOMER_TYPES,
  CustomerType,
  StepId,
  activeSteps,
  buildReview,
  createOnboardingForm,
  stepAfter,
  stepBefore,
  syncBusinessStep,
} from './onboarding.form';

@Component({
  selector: 'app-onboarding-page',
  standalone: true,
  imports: [ReactiveFormsModule, CkControlsModule],
  templateUrl: './onboarding.component.html',
  styleUrls: ['../_shared/page-layout.scss', './onboarding.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingComponent implements HasUnsavedChanges {
  private readonly api = inject(OnboardingApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly customerTypes = CUSTOMER_TYPES;
  protected readonly businessTypes = BUSINESS_TYPES;
  protected readonly states = AU_STATES;
  protected readonly contactWindows = CONTACT_WINDOWS;
  protected readonly form = createOnboardingForm();

  protected readonly type = signal<CustomerType | null>(null);
  protected readonly steps = computed(() => activeSteps(this.type()));
  protected readonly current = signal<StepId>('about');
  protected readonly index = computed(() => this.steps().findIndex((s) => s.id === this.current()));
  protected readonly isFirst = computed(() => this.index() === 0);
  protected readonly isReview = computed(() => this.current() === 'review');
  protected readonly review = signal(buildReview(this.form));
  /** True after "Edit" on the review step, so Next goes straight back to the review. */
  protected readonly returning = signal(false);

  protected readonly submitting = signal(false);
  protected readonly reference = signal<string | null>(null);
  protected readonly formError = signal('');

  constructor() {
    // Changing the type adds or removes the business step.
    this.form.controls.about.controls.type.valueChanges.pipe(takeUntilDestroyed()).subscribe((t) => {
      this.type.set(t);
      syncBusinessStep(this.form);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty && this.reference() === null;
  }

  protected next(): void {
    const group = this.form.controls[this.current() as 'about' | 'business' | 'contact' | 'preferences'];
    if (group.invalid) {
      group.markAllAsTouched(); // show every message in this step only
      this.focusFirstInvalid();
      return;
    }
    this.formError.set('');
    if (this.returning()) {
      this.returning.set(false);
      this.goTo('review');
      return;
    }
    this.goTo(stepAfter(this.steps(), this.current()));
  }

  protected back(): void {
    this.goTo(stepBefore(this.steps(), this.current()));
  }

  protected goTo(step: StepId): void {
    if (step === 'review') {
      this.review.set(buildReview(this.form));
    } else if (this.current() === 'review') {
      this.returning.set(true);
    }
    this.current.set(step);
    // Move focus to the new step's heading so keyboard and screen reader users start at the top.
    queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('[data-step-heading]')?.focus());
  }

  protected submit(): void {
    if (this.submitting()) {
      return;
    }
    // Every active step must be valid, not just the one on screen.
    const firstBad = this.steps().find(
      (s) => s.id !== 'review' && this.form.controls[s.id as 'about' | 'business' | 'contact' | 'preferences'].invalid,
    );
    if (firstBad) {
      this.form.markAllAsTouched();
      this.formError.set(`Please complete the "${firstBad.title}" step before sending.`);
      this.goTo(firstBad.id);
      return;
    }

    this.submitting.set(true);
    this.formError.set('');
    this.api.submit(toOnboardingRequest(this.form)).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.reference.set(res.reference);
      },
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        if (err.status === 409) {
          // The email is the likely cause. Take the user to the step that fixes it. Their data is kept.
          this.goTo('contact');
          this.formError.set('An account with this email already exists. Use a different email address.');
        } else {
          this.formError.set(err.error?.message ?? 'We could not send your application. Please try again.');
        }
      },
    });
  }

  private focusFirstInvalid(): void {
    this.host.nativeElement
      .querySelector<HTMLElement>(
        '.ng-invalid:not(form):not([formGroupName]) input, .ng-invalid:not(form):not([formGroupName]) textarea',
      )
      ?.focus();
  }
}
