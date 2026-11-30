import { describe, expect, it } from 'vitest';
import { StaffFormValue, toCreateStaffRequest } from './staff.api';
import { createStaffForm } from './staff.form';

const valid: StaffFormValue = {
  firstName: 'Sam',
  lastName: 'Taylor',
  email: ' Sam.Taylor@Example.com ',
  mobile: '',
  roleId: 'role-1',
  startDate: '2026-12-01T00:00:00',
  isActive: true,
  password: 'Str0ng!Pass',
  confirmPassword: 'Str0ng!Pass',
};

describe('staff form', () => {
  it('starts invalid and active', () => {
    const form = createStaffForm();
    expect(form.valid).toBe(false);
    expect(form.controls.isActive.value).toBe(true);
  });

  it.each(['firstName', 'lastName', 'email', 'password', 'confirmPassword'] as const)('requires %s', (name) => {
    const form = createStaffForm();
    form.setValue(valid);
    form.controls[name].setValue('');
    expect(form.controls[name].hasError('required')).toBe(true);
  });

  it('requires a role', () => {
    const form = createStaffForm();
    form.setValue({ ...valid, roleId: null });
    expect(form.controls.roleId.hasError('required')).toBe(true);
  });

  it('is valid with an empty mobile and no start date', () => {
    const form = createStaffForm();
    form.setValue({ ...valid, mobile: '', startDate: null });
    expect(form.valid).toBe(true);
  });
});

describe('toCreateStaffRequest', () => {
  it('lowercases and trims the email, keeps only the date part, and leaves out confirmPassword', () => {
    const request = toCreateStaffRequest(valid);
    expect(request.email).toBe('sam.taylor@example.com');
    expect(request.startDate).toBe('2026-12-01');
    expect('confirmPassword' in request).toBe(false);
  });

  it('leaves out an empty mobile and an empty start date', () => {
    const request = toCreateStaffRequest({ ...valid, mobile: '  ', startDate: '' });
    expect('mobile' in request).toBe(false);
    expect('startDate' in request).toBe(false);
  });
});
