# ck-checkbox

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-checkbox/ck-checkbox.component.ts` (+ `.html`, `.scss`, shared `../ck-controls.scss`)

## A. Overview

| | |
|---|---|
| **Selector** | `ck-checkbox` |
| **Class** | `CkCheckboxComponent` |
| **Forms** | `ControlValueAccessor` — value is a `boolean` |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |

### Purpose

Single custom-styled checkbox with label, optional top label, tooltip, hint, `requiredTrue` validation and an optional clickable inline text (for "I agree to the **Terms**").

### When to use

- Consent / agree / flag fields, one boolean per control.

### When not to use

| Need | Use instead |
|---|---|
| On/Off switch with labels | [`ck-toggle`](./ck-toggle.md) |
| Pick one of many | [`app-ck-radio`](./app-ck-radio.md) |
| Checkbox **group** bound to an array | **Not supported** — use several `ck-checkbox` controls or [`ck-multi-select-2`](./ck-multi-select-2.md) |
| Indeterminate state | **Not supported** |

---

## B. Installation and setup

```ts
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({ imports: [ReactiveFormsModule, CkControlsModule] })   // CkControlsModule.forRoot(...) once in the root module
export class FeatureModule {}
```

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

---

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `string \| number \| null` | `null` | Resolved through the parent `ControlContainer`; else host `NgControl` |
| `label` | `string` | `''` | Text beside the box. Without it, only `clickText` is shown |
| `topLabel` | `string` | `''` | Non-clickable title above the checkbox. When set, the required mark and tooltip move to it |
| `clickText` | `string` | `''` | Highlighted inline text; clicking it emits `ckClick` and does **not** toggle |
| `isChecked` | `boolean` (setter) | `false` | Initial/external checked state when not using forms |
| `required` | `boolean \| string` | `false` | **Optional by default.** `true` → `Validators.requiredTrue` (box must be checked) |
| `disabled` | `boolean \| string \| null` | `false` | Ignored if `null`/`undefined` |
| `readOnly` | `boolean \| string \| null` | `false` | Blocks changes but keeps normal colours; `aria-readonly` is set |
| `hint` | `string` | `undefined` | Help text under the field |
| `tooltip` | `string` | `undefined` | Info icon |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `focus` | `boolean` | `false` | Sets the native `autofocus` attribute (browser-dependent) |
| `hasMargin` | `boolean` | `true` | `false` → `fg-no-margin` |
| `error-text` | `string` | `'Please check this box'` | Used as the error label when `label` and `topLabel` are empty |

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `checkedChange` | `boolean` | User toggles the box (click or Enter/Space) |
| `ckClick` | `MouseEvent` | User clicks `clickText` (default action and propagation are stopped) |

`checkedChange` does not fire for programmatic `setValue` / `writeValue`.

---

## E. Validation and patterns

- `required` → `Validators.requiredTrue` is added; `required=false` removes it (via `removeValidators` / `addValidators`, then `updateValueAndValidity({ emitEvent: false })`).
- Error message uses `required` template ("{label} is required") — label is `topLabel || label || errorText`.
- The error is shown only when the control has errors **and** is touched.
- Min/max/pattern — **Not supported**.

---

## F. Examples

### 1. Terms acceptance

```ts
form = this.fb.group({ agree: [false] });
```

```html
<form [formGroup]="form">
  <ck-checkbox
    formControlName="agree"
    label="I agree to the"
    clickText="Terms and Conditions"
    [required]="true"
    (ckClick)="openTerms()"
  ></ck-checkbox>
</form>
```

### 2. Top label + hint

```html
<ck-checkbox formControlName="newsletter" topLabel="Communication" label="Email me product updates"
             hint="You can unsubscribe at any time" tooltip="We send at most one email a month"></ck-checkbox>
```

### 3. Template-driven

```html
<ck-checkbox name="active" label="Active" [(ngModel)]="isActive"></ck-checkbox>
```

### 4. Without forms

```html
<ck-checkbox label="Remember me" [isChecked]="remember" (checkedChange)="remember = $event"></ck-checkbox>
```

### 5. Disabled / read-only

```html
<ck-checkbox formControlName="locked" label="Locked" [readOnly]="true"></ck-checkbox>
<ck-checkbox formControlName="off" label="Disabled" [disabled]="true"></ck-checkbox>
```

---

## G. Styling

| Variable | Default | Used for |
|---|---|---|
| `--CkCheckboxWidth` | `18px` | Box size |
| `--CKCheckboxBg` | `#fff` | Unchecked background |
| `--CKCheckboxActiveBg` | `#000` | Checked background |
| `--CKCheckbox-border-color` | `#000` | Border |
| `--CKCheckbox-border-width` | `1px` | Border width |
| `--CKCheckbox-Radius` | `4px` | Radius |
| `--CKCheckboxStrokeColor` | `#fff` | Tick colour |
| `--CKCheckboxStrokeWidth` | `2px` | Tick stroke |
| `--CKCheckbox-focus-color` | `rgba(0,0,0,.45)` | Focus ring |
| `--CKCheckbox-disabled-border-color` | `#ced4da` | Disabled border |
| `--CKCheckbox-link-color` | `#0d6efd` | `clickText` colour |
| `--input-disable-color`, `--input-disable-opacity` | `#f2f2f2`/`#6c757d`, `0.6` | Disabled look |

Accessibility: native `<input type="checkbox">` with `aria-checked`, `aria-disabled`, `aria-readonly`; Enter and Space toggle; label linked via `for`.

---

## H. Technical behaviour

- The value reaches the form only through the CVA `onChange` callback (so `updateOn` is respected); `control.setValue` is not called in addition.
- `idFor` is `ck-checkbox-<n>` (module-level counter) assigned in `ngOnInit`.
- `readOnly` and `disabled` both block toggling; only `disabled` sets the native `disabled` attribute.
- Truthiness: `writeValue` stores `!!value` — `'false'` (string) would be treated as checked.
- No browser-only APIs; SSR support is **Unverified**.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| Control invalid until ticked | `[required]="true"` → `requiredTrue` | Remove `required` or tick |
| `ckClick` fires but nothing toggles | By design | Handle in your handler |
| Value is a string `'true'` | Not CVA bound / `[isChecked]` used with string | Bind a boolean |
| Error never shown | Control untouched | `markAllAsTouched()` |
| Using `change` event | Not an output | Use `checkedChange` or `valueChanges` |

### Suggested tests

1. Click toggles `control.value` between `true`/`false`.
2. `required` marks the control invalid when unchecked.
3. `readOnly` ignores clicks; `ckClick` emits on `clickText` click.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
