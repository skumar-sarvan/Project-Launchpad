import { FormControl, FormGroup, Validators } from '@angular/forms';

/** Pure form builder, testable without Angular's TestBed. */
export function createStaffForm() {
  const text = (validators = [Validators.required]) => new FormControl('', { nonNullable: true, validators });

  return new FormGroup({
    firstName: text([Validators.required, Validators.maxLength(50)]),
    lastName: text([Validators.required, Validators.maxLength(50)]),
    email: text([Validators.required]), // format check is added by <ck-input type="email">
    mobile: text([]), // optional
    roleId: new FormControl<string | null>(null, { validators: [Validators.required] }),
    startDate: new FormControl<string | null>(null),
    isActive: new FormControl(true, { nonNullable: true }),
    // Rules, strength checklist and the match check come from <ck-password mode="new" | mode="confirm">.
    password: text([Validators.required]),
    confirmPassword: text([Validators.required]),
  });
}
