import { describe, expect, it } from 'vitest';
import { toOnboardingRequest } from './onboarding.api';
import { activeSteps, buildReview, createOnboardingForm, stepAfter, stepBefore, syncBusinessStep } from './onboarding.form';

function fillCommon(form: ReturnType<typeof createOnboardingForm>) {
  form.controls.about.patchValue({ firstName: 'Ana', lastName: 'Lopez' });
  form.controls.contact.patchValue({
    email: ' Ana@Example.com ',
    street: '1 Test St',
    suburb: 'Sydney',
    state: 'NSW',
    postcode: '2000',
  });
  form.controls.preferences.patchValue({ contactDays: [2, 0] });
}

function setType(form: ReturnType<typeof createOnboardingForm>, type: 'company' | 'individual') {
  form.controls.about.controls.type.setValue(type);
  syncBusinessStep(form);
}

describe('steps', () => {
  it('skips the business step for individuals and before a type is chosen', () => {
    expect(activeSteps('individual').map((s) => s.id)).toEqual(['about', 'contact', 'preferences', 'review']);
    expect(activeSteps(null).map((s) => s.id)).not.toContain('business');
  });

  it('includes the business step for businesses', () => {
    expect(activeSteps('company').map((s) => s.id)).toEqual(['about', 'business', 'contact', 'preferences', 'review']);
  });

  it('moves forward and back, and stops at the ends', () => {
    const steps = activeSteps('individual');
    expect(stepAfter(steps, 'about')).toBe('contact');
    expect(stepAfter(steps, 'review')).toBe('review');
    expect(stepBefore(steps, 'contact')).toBe('about');
    expect(stepBefore(steps, 'about')).toBe('about');
  });
});

describe('business group', () => {
  it('does not block an individual', () => {
    const form = createOnboardingForm();
    setType(form, 'individual');
    fillCommon(form);
    expect(form.controls.business.disabled).toBe(true);
    expect(form.valid).toBe(true);
  });

  it('blocks a business until the business details are filled in', () => {
    const form = createOnboardingForm();
    setType(form, 'company');
    fillCommon(form);
    expect(form.valid).toBe(false);
    form.controls.business.patchValue({ businessName: 'Acme', abn: '51 824 753 556', businessType: 'Company' });
    expect(form.valid).toBe(true);
  });

  it('switching from business to individual stops business fields being sent', () => {
    const form = createOnboardingForm();
    setType(form, 'company');
    fillCommon(form);
    form.controls.business.patchValue({ businessName: 'Acme', abn: '51824753556', businessType: 'Company' });
    setType(form, 'individual');
    expect(toOnboardingRequest(form).business).toBeUndefined();
  });
});

describe('step validation', () => {
  it('about step needs a type and both names', () => {
    const form = createOnboardingForm();
    expect(form.controls.about.invalid).toBe(true);
    setType(form, 'individual');
    form.controls.about.patchValue({ firstName: 'Ana', lastName: 'Lopez' });
    expect(form.controls.about.valid).toBe(true);
  });

  it('preferences needs at least one contact day', () => {
    const form = createOnboardingForm();
    expect(form.controls.preferences.invalid).toBe(true);
    form.controls.preferences.patchValue({ contactDays: [1] });
    expect(form.controls.preferences.valid).toBe(true);
  });
});

describe('request and review', () => {
  it('cleans the values it sends', () => {
    const form = createOnboardingForm();
    setType(form, 'company');
    fillCommon(form);
    form.controls.business.patchValue({ businessName: ' Acme ', abn: '51 824 753 556', businessType: 'Company' });
    const request = toOnboardingRequest(form);
    expect(request.contact.email).toBe('ana@example.com');
    expect(request.business?.abn).toBe('51824753556');
    expect(request.preferences.contactDays).toEqual([0, 2]);
    expect('phone' in request.contact).toBe(false);
  });

  it('review shows day names, hides the business section for individuals and says "Not provided"', () => {
    const form = createOnboardingForm();
    setType(form, 'individual');
    fillCommon(form);
    const review = buildReview(form);
    expect(review.map((s) => s.stepId)).toEqual(['about', 'contact', 'preferences']);
    const prefs = review.find((s) => s.stepId === 'preferences')!;
    expect(prefs.rows.find((r) => r.label === 'Best days to contact')!.value).toBe('Mon, Wed');
    expect(review.find((s) => s.stepId === 'contact')!.rows.find((r) => r.label === 'Phone')!.value).toBe('Not provided');
  });
});
