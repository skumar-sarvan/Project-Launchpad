import { FormControl, FormGroup, Validators } from '@angular/forms';

export const CONTACT_TOPICS = [
  { id: 'general', name: 'General question' },
  { id: 'quote', name: 'Request a quote' },
  { id: 'support', name: 'Support' },
  { id: 'other', name: 'Something else' },
];

export const MESSAGE_MAX_LENGTH = 1000;

/** Pure form builder, so the rules can be tested without Angular's TestBed. */
export function createContactForm() {
  const text = (validators = [Validators.required]) => new FormControl('', { nonNullable: true, validators });

  return new FormGroup({
    fullName: text([Validators.required, Validators.maxLength(100)]),
    email: text([Validators.required]), // format check is added by <ck-input type="email">
    phone: text([]), // optional
    topic: new FormControl(CONTACT_TOPICS[0].id, { nonNullable: true, validators: [Validators.required] }),
    message: text([Validators.required, Validators.maxLength(MESSAGE_MAX_LENGTH)]),
    consent: new FormControl(false, { nonNullable: true, validators: [Validators.requiredTrue] }),
  });
}
