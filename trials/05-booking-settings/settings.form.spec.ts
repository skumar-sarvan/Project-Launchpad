import { describe, expect, it } from 'vitest';
import { BookingSettings, applySettings, createBlackoutGroup, createSettingsForm, syncSameDay, toSettingsRequest } from './settings.form';

const saved: BookingSettings = {
  version: 'v3',
  openDays: [4, 0, 1],
  openTime: '09:00',
  closeTime: '17:00',
  slotMinutes: 30,
  serviceIds: ['s1'],
  autoConfirm: true,
  allowSameDay: true,
  sameDayCutoffHours: 2,
  cancellationHours: 24,
  blackouts: [
    { start: '2026-12-25', end: '2026-12-26', reason: 'Christmas' },
    { start: '2026-12-01', end: '2026-12-02', reason: null },
  ],
  notifyEmail: ' Bookings@Example.com ',
};

describe('opening hours rule', () => {
  it('rejects a closing time that is not after the opening time', () => {
    const form = createSettingsForm();
    form.controls.hours.setValue({ openTime: '17:00', closeTime: '09:00' });
    expect(form.controls.hours.errors?.['timeOrder'].message).toMatch(/after opening/);
    form.controls.hours.setValue({ openTime: '09:00', closeTime: '09:00' });
    expect(form.controls.hours.invalid).toBe(true);
  });

  it('accepts a closing time after the opening time', () => {
    const form = createSettingsForm();
    form.controls.hours.setValue({ openTime: '08:30', closeTime: '18:00' });
    expect(form.controls.hours.valid).toBe(true);
  });
});

describe('blackout periods', () => {
  it('rejects overlapping periods, including ones that share a day', () => {
    const form = createSettingsForm();
    form.controls.blackouts.push(createBlackoutGroup({ start: '2026-12-01', end: '2026-12-05', reason: null }));
    form.controls.blackouts.push(createBlackoutGroup({ start: '2026-12-05', end: '2026-12-08', reason: null }));
    expect(form.controls.blackouts.errors?.['overlap']).toBeTruthy();
  });

  it('accepts separate periods in any order', () => {
    const form = createSettingsForm();
    form.controls.blackouts.push(createBlackoutGroup({ start: '2026-12-20', end: '2026-12-22', reason: null }));
    form.controls.blackouts.push(createBlackoutGroup({ start: '2026-12-01', end: '2026-12-05', reason: null }));
    expect(form.controls.blackouts.errors).toBeNull();
  });

  it('needs dates on a row that has been added', () => {
    const form = createSettingsForm();
    form.controls.blackouts.push(createBlackoutGroup());
    expect(form.controls.blackouts.controls[0].controls.period.hasError('required')).toBe(true);
  });
});

describe('same-day cutoff', () => {
  it('is disabled and empty when same-day booking is off', () => {
    const form = createSettingsForm();
    form.controls.allowSameDay.setValue(true);
    syncSameDay(form);
    form.controls.sameDayCutoffHours.setValue(3);
    form.controls.allowSameDay.setValue(false);
    syncSameDay(form);
    expect(form.controls.sameDayCutoffHours.disabled).toBe(true);
    expect(form.controls.sameDayCutoffHours.value).toBeNull();
  });

  it('is required when same-day booking is on', () => {
    const form = createSettingsForm();
    form.controls.allowSameDay.setValue(true);
    syncSameDay(form);
    expect(form.controls.sameDayCutoffHours.hasError('required')).toBe(true);
  });
});

describe('loading and saving', () => {
  it('loads saved settings with the right number of blackout rows and no dirty state', () => {
    const form = createSettingsForm();
    applySettings(form, saved);
    expect(form.controls.blackouts.length).toBe(2);
    expect(form.dirty).toBe(false);
    expect(form.controls.sameDayCutoffHours.enabled).toBe(true);
    expect(form.valid).toBe(true);
  });

  it('loading twice does not stack up blackout rows', () => {
    const form = createSettingsForm();
    applySettings(form, saved);
    applySettings(form, { ...saved, blackouts: [] });
    expect(form.controls.blackouts.length).toBe(0);
  });

  it('sends the version, sorted days and periods, a clean email, and no cutoff when same-day is off', () => {
    const form = createSettingsForm();
    applySettings(form, saved);
    const request = toSettingsRequest(form, 'v3');
    expect(request.version).toBe('v3');
    expect(request.openDays).toEqual([0, 1, 4]);
    expect(request.blackouts.map((b) => b.start)).toEqual(['2026-12-01', '2026-12-25']);
    expect(request.blackouts[0].reason).toBeNull();
    expect(request.notifyEmail).toBe('bookings@example.com');

    form.controls.allowSameDay.setValue(false);
    syncSameDay(form);
    expect(toSettingsRequest(form, 'v3').sameDayCutoffHours).toBeNull();
  });
});
