# ck-password

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-password/ck-password.component.ts` (+ `.html`, `.scss`)

## A. Overview

| | |
|---|---|
| **Selector** | `ck-password` |
| **Class** | `CkPasswordComponent` |
| **Forms** | `ControlValueAccessor` — value is a `string` |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |
| **Type export** | `CkPasswordMode = 'new' \| 'confirm' \| 'current'` |

### Purpose

Password field with show/hide eye button, optional live **rules checklist** or **strength meter**, confirm-password matching (live "Passwords match / do not match") and length/complexity validation.

### When to use

- Sign-in (`mode="current"`), sign-up / change password (`mode="new"`), confirm password (`confirmFor`).

### When not to use

| Need | Use instead |
|---|---|
| PIN / SMS code | [`ck-otp`](./ck-otp.md) |
| Any non-password text | [`ck-input`](./ck-input.md) (its `type="password"` renders nothing) |

### Not supported

Custom eye-icon templates (`meterTemplate`, `suggestionTemplate`, `customClass`, `showSuggestions`, `reminder`, `compareDefaultValue` are **deprecated no-ops**), password generation, breached-password checks.

---

## B. Installation and setup

```ts
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({ imports: [ReactiveFormsModule, CkControlsModule] })   // `.forRoot(...)` once in the root module
export class AuthModule {}
```

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

Optional: provide `provideCkValidationConfig({ constraints: { password: { minLength: 12, maxLength: 128 } } })` (see [ck-input](./ck-input.md#validation-config)).

---

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | Parent `ControlContainer`; else host `NgControl` |
| `mode` | `'new' \| 'confirm' \| 'current'` | `undefined` | Preset (see below). Explicit inputs still override |
| `confirmFor` | `AbstractControl \| string \| null` | `undefined` | Makes this a confirm field. A string is the **name of a sibling control** in the same group |
| `compareControl` | `AbstractControl` | `undefined` | Legacy: control to compare with |
| `mustMatch` | `boolean` | `false` | Legacy: with `compareControl`, require equality (`false` = require *different* from it) |
| `customErrorText` | `string` | `undefined` | Message for a mismatch (defaults to "Password and Confirm Password must be same") |
| `label` | `string` | `undefined` | |
| `placeholder` | `any` | `label` | |
| `hint` | `string` | `undefined` | |
| `tooltip` | `string` | `undefined` | |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `required` | `boolean \| string` | **`false`** | Optional unless set |
| `disabled` | `boolean \| string \| null` | `false` | |
| `focus` | `boolean` | `false` | Focuses the input after init |
| `autocomplete` | `string` | `'true'` | Native `autocomplete` value. For browsers use `'current-password'` / `'new-password'` |
| `minlength` | `number` | config `password.minLength`, else `8` | Note lower-case `l` |
| `maxlength` | `number` | config `password.maxLength`, else none | Typing is cut at this length |
| `pattern` | `RegExp` | `/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9]).{8,}$/` | Applied (except for confirm/current/compared fields) |
| `pattern-error-text` | `string` | "Password must contain at least 8 characters, one uppercase letter, one lowercase letter, one number, and one special character." | Tooltip on the info icon next to a pattern error (only when the rules checklist is off) |
| `showRules` | `boolean` | `true` for `mode="new"`, else `false` | Live checklist (length, uppercase, lowercase, number, special). Never on confirm / `current` |
| `showRulesAlways` | `boolean` | `false` | Show the panel before typing |
| `hideRulesWhenMet` | `boolean` | `false` | Hide checklist/meter once strength is *strong* (all five rules) |
| `showMeter` | `boolean` (setter) | `false` | Strength bar (weak/medium/strong). **Replaces** the checklist when on |
| `eyeShowUrl` / `eyeHideUrl` | `string` | `undefined` | Custom image for the show/hide icon (rendered via `appConvertToSvg`) |
| `showCkLabel` | `boolean` | `true` | |
| `hasMargin` | `boolean` | `true` | |
| `max`, `min` | `number` | `undefined` | Declared; no validator uses them |
| `class`, `name`, `id`, `id-field`, `text-field`, `error-text`, `value` | various | | Declared for compatibility; `value` sets the initial text and runs the rule checks. The rest have no effect in the template |

### Modes

| `mode` | Behaviour |
|---|---|
| `new` | Rules checklist shown while typing; min length + pattern validators |
| `confirm` | Treated as confirm field: match validator, live match status, no rules, no min/pattern |
| `current` | Sign-in: required only (plus max length); no rules, no meter, no length/pattern |

---

## D. Outputs

**None.** Use `control.valueChanges` / `(ngModelChange)`.

---

## E. Validation and patterns

`AddValidator()` applies (through `CkManagedValidators`, `onlySelf: true`):

| Validator | When |
|---|---|
| `required` | `required` is true |
| `minLength(n)` | not confirm / `current` / compared; `n` from `minlength` → config → `8` |
| `maxLength(n)` | when a max is set (also applied on confirm/current fields) |
| `pattern(_pattern)` | not confirm / `current` / compared |
| match validator | `matchTarget` exists (`compareControl` / `confirmFor`) |

Match validator behaviour:

- Confirm field is empty but the target has a value → error `mustMatch` with message "Please re-enter your password".
- Values differ → `mustMatch: { value: false, message: customErrorText || 'Password and Confirm Password must be same' }`.
- The confirm control is revalidated whenever the target's `valueChanges` fires.
- With legacy `compareControl` and `mustMatch=false`, validation passes only when the values **differ**.

Error display (`shouldShowDefaultErrors`): after touch; hidden while the live match status already explains a mismatch; with the checklist on only `required`, `mustMatch`, `maxlength`, `confirmedValidator`, `email` are shown (rules explain the rest).

Default rule strength: `strong` requires all five (length, upper, lower, digit, special). Meter levels: 20 / 40 / 60 / 80 / 100 % → `weak` (≥ 20), `medium` (≥ 60), `strong` (100).

---

## F. Examples

### 1. Sign-up with confirm

```ts
form = this.fb.group({
  password: ['', Validators.required],
  confirmPassword: [''],
});
```

```html
<form [formGroup]="form">
  <ck-password formControlName="password" label="Password" mode="new" [required]="true"
               autocomplete="new-password"></ck-password>
  <ck-password formControlName="confirmPassword" label="Confirm password"
               confirmFor="password" [required]="true"></ck-password>
</form>
```

### 2. Sign-in

```html
<ck-password formControlName="current" label="Password" mode="current" [required]="true"
             autocomplete="current-password"></ck-password>
```

### 3. Strength meter instead of the checklist

```html
<ck-password formControlName="password" label="Password" mode="new" [showMeter]="true" [required]="true"></ck-password>
```

### 4. Custom length and pattern

```html
<ck-password formControlName="pin" label="Password" [minlength]="12" [maxlength]="64"
             [pattern]="strongPattern" [showRules]="true" [required]="true"></ck-password>
```

```ts
strongPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9]).{12,}$/;
```

### 5. Legacy compare

```html
<ck-password formControlName="repeat" label="Repeat" [compareControl]="form.controls.password" [mustMatch]="true"></ck-password>
```

### 6. Custom eye icons / template-driven

```html
<ck-password name="pwd" [(ngModel)]="pwd" label="Password" eyeShowUrl="/assets/eye.svg" eyeHideUrl="/assets/eye-off.svg"></ck-password>
```

---

## G. Styling

| Variable | Default |
|---|---|
| `--password-meter-bg` | `#edf1f5` |
| `--password-meter-height` | `8px` |
| `--password-weak-color` | `#ff6b6b` |
| `--password-medium-color` | `#f7b731` |
| `--password-strong-color` | `#20bf6b` |
| `--password-strength-font-size` / `-font-weight` | `13px` / `700` |
| `--password-rule-font-size` | `13px` |
| `--password-rule-met-color` | `#198754` |
| `--password-rule-unmet-color` | `#6c757d` |

The field itself uses the shared `--ck-control-*` / `--input-*` tokens and the `ck-field-icon` mixin (`--ck-control-field-icon-*`) for the eye button.

Accessibility: eye button has `role="button"`, `aria-label` ("Show password"/"Hide password"), `aria-pressed`, Enter/Space; the input has `aria-required`, `aria-invalid`, `aria-describedby`; match status and rules are `aria-live="polite"`.

---

## H. Technical behaviour

- Eye toggle only changes the native `type` (`password` ↔ `text`); the value is never stored elsewhere.
- Confirm resolution: `compareControl` → string name resolved from `control.parent` / `controlContainer.control` → control object.
- Input is cut at `maxlength` as the user types; blur resets `show`.
- Initial `_type`/placeholder are set in a `setTimeout`.
- Security: no value logging; the rule patterns are client-side only — always validate on the server.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| Confirm field has no match status | Target not found | Check the sibling name in `confirmFor` or pass the control object |
| Complex-password pattern blocks sign-in | Default pattern applies unless `mode="current"` | Use `mode="current"` |
| Both meter and rules expected | They are mutually exclusive; the meter wins | Choose one |
| `maxlength` ignored | Lower-case attribute is `maxlength` / `minlength` | Fix casing |
| Optional field shows no `*` | `required` defaults to `false` | `[required]="true"` |

### Suggested tests

1. `mode="new"` shows the five rules; typing a compliant value turns them green.
2. Confirm field becomes invalid when the first password changes.
3. `mode="current"` is valid with a short password.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
