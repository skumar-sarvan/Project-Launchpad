import { describe, expect, it } from 'vitest';
import { toContactRequest } from './contact.api';
import { CONTACT_TOPICS, MESSAGE_MAX_LENGTH, createContactForm } from './contact.form';

const valid = {
  fullName: 'Priya Nair',
  email: 'priya@example.com',
  phone: '',
  topic: 'quote',
  message: 'Hello',
  consent: true,
};

describe('contact form', () => {
  it('starts invalid with the first topic selected', () => {
    const form = createContactForm();
    expect(form.valid).toBe(false);
    expect(form.controls.topic.value).toBe(CONTACT_TOPICS[0].id);
  });

  it.each(['fullName', 'email', 'message'] as const)('requires %s', (name) => {
    const form = createContactForm();
    form.setValue(valid);
    form.controls[name].setValue('');
    expect(form.controls[name].hasError('required')).toBe(true);
  });

  it('allows an empty phone', () => {
    const form = createContactForm();
    form.setValue(valid);
    expect(form.valid).toBe(true);
  });

  it('requires consent to be ticked', () => {
    const form = createContactForm();
    form.setValue({ ...valid, consent: false });
    expect(form.controls.consent.invalid).toBe(true);
  });

  it('limits the message length', () => {
    const form = createContactForm();
    form.setValue({ ...valid, message: 'x'.repeat(MESSAGE_MAX_LENGTH + 1) });
    expect(form.controls.message.hasError('maxlength')).toBe(true);
  });
});

describe('toContactRequest', () => {
  it('trims text and leaves out an empty phone', () => {
    const request = toContactRequest({ ...valid, fullName: '  Priya Nair ', message: ' Hello ' });
    expect(request).toEqual({ fullName: 'Priya Nair', email: 'priya@example.com', topic: 'quote', message: 'Hello' });
  });

  it('keeps a phone number when given', () => {
    expect(toContactRequest({ ...valid, phone: ' 0400 000 000 ' }).phone).toBe('0400 000 000');
  });
});
