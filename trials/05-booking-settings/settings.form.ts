import { AbstractControl, FormArray, FormControl, FormGroup, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

export interface Blackout {
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD
  reason: string | null;
}

export interface BookingSettings {
  version: string; // row version, sent back on save to detect another person's change
  openDays: number[]; // ck-dayPicker default ids: 0 = Mon to 6 = Sun
  openTime: string; // HH:mm
  closeTime: string; // HH:mm
  slotMinutes: number;
  serviceIds: string[];
  autoConfirm: boolean;
  allowSameDay: boolean;
  sameDayCutoffHours: number | null; // only used when same-day booking is allowed
  cancellationHours: number;
  blackouts: Blackout[];
  notifyEmail: string;
}

export const SLOT_OPTIONS = [15, 30, 45, 60].map((m) => ({ id: m, name: `${m} minutes` }));

/** Closing time must be after opening time. The error carries its own `message`, which ck-error shows. */
export const closeAfterOpen: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const open = group.get('openTime')?.value as string;
  const close = group.get('closeTime')?.value as string;
  if (!open || !close) {
    return null; // "required" is reported by the fields themselves
  }
  return close > open ? null : { timeOrder: { message: 'Closing time must be after opening time.' } }; // HH:mm sorts as text
};

/** Blackout periods must not overlap. Compares the dates as text (YYYY-MM-DD sorts correctly). */
export const noOverlap: ValidatorFn = (array: AbstractControl): ValidationErrors | null => {
  const periods = (array as FormArray).controls
    .map((g) => g.get('period')?.value as [string, string] | null)
    .filter((p): p is [string, string] => !!p && !!p[0] && !!p[1])
    .sort((a, b) => a[0].localeCompare(b[0]));
  for (let i = 1; i < periods.length; i++) {
    if (periods[i][0] <= periods[i - 1][1]) {
      return { overlap: { message: 'Blackout periods cannot overlap.' } };
    }
  }
  return null;
};

export function createBlackoutGroup(b?: Blackout) {
  return new FormGroup({
    period: new FormControl<[string, string] | null>(b ? [b.start, b.end] : null, { validators: [Validators.required] }),
    reason: new FormControl(b?.reason ?? '', { nonNullable: true, validators: [Validators.maxLength(100)] }),
  });
}

/** Pure form builder, testable without Angular's TestBed. */
export function createSettingsForm() {
  const form = new FormGroup({
    openDays: new FormControl<number[]>([], { nonNullable: true, validators: [Validators.required] }),
    hours: new FormGroup(
      {
        openTime: new FormControl('09:00', { nonNullable: true, validators: [Validators.required] }),
        closeTime: new FormControl('17:00', { nonNullable: true, validators: [Validators.required] }),
      },
      { validators: [closeAfterOpen] },
    ),
    slotMinutes: new FormControl<number>(30, { nonNullable: true, validators: [Validators.required] }),
    serviceIds: new FormControl<string[]>([], { nonNullable: true, validators: [Validators.required] }),
    autoConfirm: new FormControl(false, { nonNullable: true }),
    allowSameDay: new FormControl(false, { nonNullable: true }),
    sameDayCutoffHours: new FormControl<number | null>({ value: null, disabled: true }, [Validators.min(0), Validators.max(24)]),
    cancellationHours: new FormControl<number>(24, { nonNullable: true, validators: [Validators.required, Validators.min(0), Validators.max(168)] }),
    blackouts: new FormArray<ReturnType<typeof createBlackoutGroup>>([], { validators: [noOverlap] }),
    notifyEmail: new FormControl('', { nonNullable: true, validators: [Validators.required] }), // format check from <ck-input type="email">
  });
  return form;
}

export type SettingsForm = ReturnType<typeof createSettingsForm>;

/** The cutoff only applies, and is only editable, when same-day booking is allowed. */
export function syncSameDay(form: SettingsForm): void {
  const cutoff = form.controls.sameDayCutoffHours;
  if (form.controls.allowSameDay.value) {
    cutoff.enable({ emitEvent: false });
    cutoff.addValidators(Validators.required);
  } else {
    cutoff.removeValidators(Validators.required);
    cutoff.setValue(null, { emitEvent: false });
    cutoff.disable({ emitEvent: false });
  }
  cutoff.updateValueAndValidity({ emitEvent: false });
}

/** Loads saved settings into the form (including the right number of blackout rows) and clears the dirty state. */
export function applySettings(form: SettingsForm, s: BookingSettings): void {
  form.controls.blackouts.clear({ emitEvent: false });
  s.blackouts.forEach((b) => form.controls.blackouts.push(createBlackoutGroup(b), { emitEvent: false }));
  form.reset(
    {
      openDays: s.openDays,
      hours: { openTime: s.openTime, closeTime: s.closeTime },
      slotMinutes: s.slotMinutes,
      serviceIds: s.serviceIds,
      autoConfirm: s.autoConfirm,
      allowSameDay: s.allowSameDay,
      sameDayCutoffHours: s.sameDayCutoffHours,
      cancellationHours: s.cancellationHours,
      blackouts: s.blackouts.map((b) => ({ period: [b.start, b.end] as [string, string], reason: b.reason ?? '' })),
      notifyEmail: s.notifyEmail,
    },
    { emitEvent: false },
  );
  syncSameDay(form);
  form.markAsPristine();
}

/** The API takes the same shape it returns, with the version sent back. */
export type UpdateSettingsRequest = BookingSettings;

export function toSettingsRequest(form: SettingsForm, version: string): UpdateSettingsRequest {
  const v = form.getRawValue();
  return {
    version,
    openDays: [...v.openDays].sort(),
    openTime: v.hours.openTime,
    closeTime: v.hours.closeTime,
    slotMinutes: v.slotMinutes,
    serviceIds: v.serviceIds,
    autoConfirm: v.autoConfirm,
    allowSameDay: v.allowSameDay,
    sameDayCutoffHours: v.allowSameDay ? v.sameDayCutoffHours : null,
    cancellationHours: v.cancellationHours,
    blackouts: v.blackouts
      .filter((b) => b.period)
      .map((b) => ({ start: b.period![0], end: b.period![1], reason: b.reason.trim() || null }))
      .sort((a, b) => a.start.localeCompare(b.start)),
    notifyEmail: v.notifyEmail.trim().toLowerCase(),
  };
}
