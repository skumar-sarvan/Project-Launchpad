import { describe, expect, it } from 'vitest';
import { Customer, toFormValue, toUpdateRequest } from './customer.api';
import { NOTES_MAX_LENGTH, createCustomerForm } from './customer.form';

const customer: Customer = {
  id: '1',
  code: 'C-0001',
  version: 'v7',
  businessName: 'Acme Pty Ltd',
  tradingName: null,
  abn: '51 824 753 556',
  email: 'accounts@acme.example',
  phone: null,
  street: null,
  suburb: null,
  state: 'NSW',
  postcode: null,
  logoPath: null,
  notes: null,
};

describe('customer form', () => {
  it('is valid with only the required fields', () => {
    const form = createCustomerForm();
    form.reset(toFormValue(customer));
    expect(form.valid).toBe(true);
  });

  it.each(['businessName', 'abn', 'email', 'state'] as const)('requires %s', (name) => {
    const form = createCustomerForm();
    form.reset(toFormValue(customer));
    form.controls[name].setValue(name === 'state' ? null : '');
    expect(form.controls[name].hasError('required')).toBe(true);
  });

  it('limits the notes length', () => {
    const form = createCustomerForm();
    form.reset(toFormValue(customer));
    form.controls.notes.setValue('x'.repeat(NOTES_MAX_LENGTH + 1));
    expect(form.controls.notes.hasError('maxlength')).toBe(true);
  });
});

describe('mappers', () => {
  it('turns missing optional values into empty text for the form', () => {
    const value = toFormValue(customer);
    expect(value.tradingName).toBe('');
    expect(value.phone).toBe('');
  });

  it('sends the row version, strips ABN spaces and turns empty optional text into null', () => {
    const request = toUpdateRequest({ ...toFormValue(customer), phone: '  ', notes: ' hello ' }, 'v7');
    expect(request.version).toBe('v7');
    expect(request.abn).toBe('51824753556');
    expect(request.phone).toBeNull();
    expect(request.notes).toBe('hello');
  });

  it('does not send the customer code or id', () => {
    const request = toUpdateRequest(toFormValue(customer), 'v7') as Record<string, unknown>;
    expect('code' in request).toBe(false);
    expect('id' in request).toBe(false);
  });
});
