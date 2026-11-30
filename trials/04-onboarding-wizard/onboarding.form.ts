import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';

export type CustomerType = 'company' | 'individual';
export type StepId = 'about' | 'business' | 'contact' | 'preferences' | 'review';

export interface StepDef {
  id: StepId;
  title: string;
}

export const ALL_STEPS: StepDef[] = [
  { id: 'about', title: 'About you' },
  { id: 'business', title: 'Business' },
  { id: 'contact', title: 'Contact' },
  { id: 'preferences', title: 'Preferences' },
  { id: 'review', title: 'Review' },
];

export const CUSTOMER_TYPES = [
  { id: 'company', name: 'A business' },
  { id: 'individual', name: 'An individual' },
];
export const BUSINESS_TYPES = ['Sole trader', 'Partnership', 'Company', 'Trust'].map((n) => ({ id: n, name: n }));
export const AU_STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'].map((s) => ({ id: s, name: s }));
export const CONTACT_WINDOWS = [
  { id: 'morning', name: 'Morning' },
  { id: 'afternoon', name: 'Afternoon' },
  { id: 'evening', name: 'Evening' },
];

/** The business step only applies to businesses. */
export function activeSteps(type: CustomerType | null): StepDef[] {
  return ALL_STEPS.filter((s) => s.id !== 'business' || type === 'company');
}

/** Pure form builder, testable without Angular's TestBed. */
export function createOnboardingForm() {
  const text = (validators: ValidatorFn[] = [Validators.required]) =>
    new FormControl('', { nonNullable: true, validators });
  const choice = () => new FormControl<string | null>(null, { validators: [Validators.required] });

  const form = new FormGroup({
    about: new FormGroup({
      type: new FormControl<CustomerType | null>(null, { validators: [Validators.required] }),
      firstName: text([Validators.required, Validators.maxLength(50)]),
      lastName: text([Validators.required, Validators.maxLength(50)]),
    }),
    business: new FormGroup({
      businessName: text([Validators.required, Validators.maxLength(120)]),
      abn: text(), // 11-digit check is added by <ck-input type="abn">
      businessType: choice(),
    }),
    contact: new FormGroup({
      email: text(), // format check is added by <ck-input type="email">
      phone: text([]),
      street: text([Validators.required, Validators.maxLength(120)]),
      suburb: text([Validators.required, Validators.maxLength(60)]),
      state: choice(),
      postcode: text(), // format check is added by <ck-input type="postcode">
    }),
    preferences: new FormGroup({
      contactDays: new FormControl<number[]>([], { nonNullable: true, validators: [Validators.required] }),
      contactWindow: new FormControl<string>('morning', { nonNullable: true }),
      marketing: new FormControl(false, { nonNullable: true }),
      documents: new FormControl<string[] | null>(null),
    }),
  });

  syncBusinessStep(form);
  return form;
}

/**
 * Turns the business group on or off to match the customer type.
 * A disabled group is skipped by validation and left out of `form.value`,
 * so an individual is never blocked by, or sends, business fields.
 */
export function syncBusinessStep(form: ReturnType<typeof createOnboardingForm>): void {
  const business = form.controls.business;
  if (form.controls.about.controls.type.value === 'company') {
    business.enable({ emitEvent: false });
  } else {
    business.disable({ emitEvent: false });
  }
}

/** The step after `current`, or the same step if it is the last. */
export function stepAfter(steps: StepDef[], current: StepId): StepId {
  const i = steps.findIndex((s) => s.id === current);
  return steps[Math.min(i + 1, steps.length - 1)].id;
}

/** The step before `current`, or the same step if it is the first. */
export function stepBefore(steps: StepDef[], current: StepId): StepId {
  const i = steps.findIndex((s) => s.id === current);
  return steps[Math.max(i - 1, 0)].id;
}

export interface ReviewRow {
  label: string;
  value: string;
}
export interface ReviewSection {
  stepId: StepId;
  title: string;
  rows: ReviewRow[];
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']; // ck-dayPicker default ids 0 to 6

/** What the review step shows. Plain text, built from the form value, never from the controls. */
export function buildReview(form: ReturnType<typeof createOnboardingForm>): ReviewSection[] {
  const v = form.getRawValue();
  const type = v.about.type;
  const dash = (s: string | null | undefined) => (s && s.trim() ? s.trim() : 'Not provided');
  const windowName = CONTACT_WINDOWS.find((w) => w.id === v.preferences.contactWindow)?.name ?? '';
  const days = [...v.preferences.contactDays].sort().map((d) => DAY_NAMES[d] ?? String(d)).join(', ');
  const docCount = v.preferences.documents?.length ?? 0;

  const sections: ReviewSection[] = [
    {
      stepId: 'about',
      title: 'About you',
      rows: [
        { label: 'Signing up as', value: CUSTOMER_TYPES.find((t) => t.id === type)?.name ?? 'Not chosen' },
        { label: 'Name', value: `${v.about.firstName} ${v.about.lastName}`.trim() },
      ],
    },
  ];
  if (type === 'company') {
    sections.push({
      stepId: 'business',
      title: 'Business',
      rows: [
        { label: 'Business name', value: dash(v.business.businessName) },
        { label: 'ABN', value: dash(v.business.abn) },
        { label: 'Business type', value: dash(v.business.businessType) },
      ],
    });
  }
  sections.push(
    {
      stepId: 'contact',
      title: 'Contact',
      rows: [
        { label: 'Email', value: dash(v.contact.email) },
        { label: 'Phone', value: dash(v.contact.phone) },
        {
          label: 'Address',
          value: [v.contact.street, v.contact.suburb, v.contact.state, v.contact.postcode].filter(Boolean).join(', '),
        },
      ],
    },
    {
      stepId: 'preferences',
      title: 'Preferences',
      rows: [
        { label: 'Best days to contact', value: dash(days) },
        { label: 'Best time', value: dash(windowName) },
        { label: 'Marketing emails', value: v.preferences.marketing ? 'Yes' : 'No' },
        { label: 'Documents', value: docCount === 0 ? 'None added' : `${docCount} added` },
      ],
    },
  );
  return sections;
}
