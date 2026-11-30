# ck-otp

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-otp/ck-otp.component.ts` (+ `.html`, `.scss`, `Config.ts`)

## A. Overview

| | |
|---|---|
| **Selector** | `ck-otp` |
| **Class** | `CkOtpComponent` |
| **Forms** | `ControlValueAccessor` — value is a `string` (concatenated boxes) |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |
| **Config type** | `config` class in `controls/ck-otp/Config.ts` (lower-case name). It is **not** exported from `public-api.ts`; pass an object literal |

### Purpose

A row of single-character boxes for one-time codes: auto-advance, backspace-back, arrow navigation, paste distribution, and SMS autofill on the first box (`autocomplete="one-time-code"`).

### When to use

- SMS/email verification codes, PINs, MFA codes.

### When not to use

| Need | Use instead |
|---|---|
| Password | [`ck-password`](./ck-password.md) |
| Free-length text | [`ck-input`](./ck-input.md) |

### Not supported

Resend timers, auto-submit, a `complete` event (use `onInputChange` and compare the length), grouping/dash separators.

---

## B. Installation and setup

```ts
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({ imports: [ReactiveFormsModule, CkControlsModule] })   // `.forRoot(...)` once in the root module
export class VerifyModule {}
```

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

---

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `string \| number \| null` | `null` | Parent `ControlContainer`; else host `NgControl` |
| `config` | `config` | `{ length: 4, allowNumbersOnly: true }` | See table below |
| `length` | `number` (setter) | `4` | Box count (>0). **Overridden by `config.length` in `ngOnInit`** — because `config` defaults to length 4, `[length]="6"` alone ends up as 4 |
| `label` | `string` | `''` | Visible label; group `aria-label` falls back to "One-time code" |
| `hint` | `string` | `undefined` | |
| `tooltip` | `string` | `undefined` | |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `required` | `boolean \| string` | `false` | Optional by default. `true` → `required` + `minLength(length)` |
| `disabled` | `boolean \| string \| null` | `false` | |
| `disableAutoFocus` | `boolean` | `false` | Skip focusing the first box after view init |
| `showCkLabel` | `boolean` | `true` | |
| `hasMargin` | `boolean` | `true` | |

### `config` fields

| Field | Type | Default | Notes |
|---|---|---|---|
| `length` | `number` | required in the type | Box count; read at init |
| `allowNumbersOnly` | `boolean` | treated as `true` unless `false` | Digits only (`\D` stripped, non-digit keys blocked); input `type="tel"`, `inputmode="numeric"`. `false` → `type="text"` |
| `isPasswordInput` | `boolean` | `undefined` | Mask characters (`type="password"`) |
| `disableAutoFocus` | `boolean` | `undefined` | Same as the input |
| `placeholder` | `string` | `''` | Placeholder in every box |
| `letterCase` | `'Upper' \| 'Lower'` | `undefined` | Applies to typed/pasted characters |
| `inputStyles` | `{ [k: string]: any }` | `null` | `ngStyle` for each box |
| `containerStyles` | `{ [k: string]: any }` | `null` | `ngStyle` for the wrapper |
| `inputClass` / `containerClass` | `string` | `''` | Extra classes |
| `allowKeyCodes` | `string[]` | — | **Deprecated**, ignored |

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `onInputChange` | `string` | After any edit that changes the combined value (type, backspace, paste) |
| `blur` | `true` | Any box blurs |

---

## E. Validation and patterns

- `required=true`: `Validators.required` and `Validators.minLength(length)` (so a partially filled code is `minlength`-invalid), applied via `CkManagedValidators` (`emitEvent: false`).
- Messages: `required` / `minlength` from `ck-error`, label is `label || 'OTP'`; shown after the control is touched.
- The value carries no pattern validator — digits-only is enforced by input filtering, not validation.
- An OTP **checksum or expiry** check — **Not supported** (server-side).

---

## F. Examples

### 1. 6-digit code

```ts
form = this.fb.group({ code: [''] });
```

```html
<form [formGroup]="form">
  <ck-otp formControlName="code" label="Verification code"
          [config]="{ length: 6, allowNumbersOnly: true }" [required]="true"
          hint="Sent to your phone" (onInputChange)="onCode($event)"></ck-otp>
</form>
```

```ts
onCode(value: string) {
  if (value.length === 6) { this.verify(value); }
}
```

### 2. Alphanumeric, upper case, masked

```html
<ck-otp formControlName="token" [config]="{ length: 8, allowNumbersOnly: false, letterCase: 'Upper', isPasswordInput: true }"></ck-otp>
```

### 3. Styling through config

```html
<ck-otp formControlName="code" [config]="{ length: 4, inputClass: 'big', containerStyles: { justifyContent: 'center' } }"></ck-otp>
```

### 4. Template-driven

```html
<ck-otp name="code" [(ngModel)]="code" [config]="{ length: 6 }"></ck-otp>
```

### 5. Disabled / no autofocus

```html
<ck-otp formControlName="code" [disabled]="true" [disableAutoFocus]="true" [config]="{ length: 6 }"></ck-otp>
```

### 6. Reset

```ts
this.form.controls.code.reset('');   // boxes are cleared on the next tick
```

---

## G. Styling

| Variable | Default |
|---|---|
| `--ck-otp-size` | `42px` |
| `--ck-otp-gap` | `8px` |
| `--ck-otp-radius` | `8px` |
| `--ck-otp-bg` | `#fff` |
| `--ck-otp-border-color` | `#ced4da` |
| `--ck-otp-border-width` | `1px` |
| `--ck-otp-focus-border-color` | `#0d6efd` |
| `--ck-otp-focus-ring` | `rgba(13,110,253,.2)` |
| `--ck-otp-font-size` | `18px` |
| `--ck-otp-font-weight` | `600` |
| `--ck-otp-text-color` | `#212529` |
| `--input-disable-color`, `--input-disable-opacity` | `#f2f2f2`, `0.65` |

Each box also carries `ng-valid` / `ng-invalid` classes when `required` and touched.

Accessibility: wrapper `role="group"`; boxes are labelled "Digit n of N" (or "Character n of N"); the first box has `autocomplete="one-time-code"`; `aria-invalid` is set after touch.

---

## H. Technical behaviour

- The first box has `maxlength = length` so autofill/paste can insert the whole code; other boxes are single-character. Pasted text is sanitised and spread by `distributeChars` from the focused index.
- Backspace on an empty box clears the previous one and moves focus back; Left/Right arrows move between boxes; Delete behaves natively.
- Digits-only mode blocks non-digit keys (except with Ctrl/⌘) and strips non-digits from pasted text.
- `writeValue` is deferred with `setTimeout(0)` until the boxes exist; timers are cleared in `ngOnDestroy`.
- The value is a plain string; any model value longer than `length` is truncated in the boxes.
- Uses `window.clipboardData` fallback for paste; SSR support is **Unverified**.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| 6 requested but 4 boxes | `config.length` default (4) overrides `[length]` | `[config]="{ length: 6 }"` |
| Letters rejected | `allowNumbersOnly` defaults to digits | `[config]="{ length: 6, allowNumbersOnly: false }"` |
| No SMS autofill | Browser/OS dependent | First box carries `autocomplete="one-time-code"`; HTTPS required by most browsers |
| Autofocus steals focus | Default behaviour | `[disableAutoFocus]="true"` |
| `config` type not importable | `Config.ts` is not exported in `public-api.ts` | Use an object literal |

### Suggested tests

1. Typing 4 digits yields `control.value` of length 4 and focus moves forward.
2. Paste "123456" into the first box fills 6 boxes.
3. `required` leaves the control invalid until all boxes are filled.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
