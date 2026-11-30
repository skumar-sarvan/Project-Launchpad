import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';

export const NOTES_MAX_LENGTH = 500;

/** Pure form builder, testable without Angular's TestBed. */
export function createCustomerForm() {
  const text = (validators: ValidatorFn[] = []) => new FormControl('', { nonNullable: true, validators });

  return new FormGroup({
    businessName: text([Validators.required, Validators.maxLength(120)]),
    tradingName: text([Validators.maxLength(120)]),
    abn: text([Validators.required]), // 11-digit check is added by <ck-input type="abn">
    email: text([Validators.required]), // format check is added by <ck-input type="email">
    phone: text(),
    street: text([Validators.maxLength(120)]),
    suburb: text([Validators.maxLength(60)]),
    state: new FormControl<string | null>(null, { validators: [Validators.required] }),
    postcode: text(), // format check is added by <ck-input type="postcode">
    logoPath: new FormControl<string | null>(null),
    notes: text([Validators.maxLength(NOTES_MAX_LENGTH)]),
  });
}
