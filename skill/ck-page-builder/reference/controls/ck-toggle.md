# ck-toggle

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-toggle/ck-toggle.component.ts` (+ `.html`, `.scss`)

## A. Overview

| | |
|---|---|
| **Selector** | `ck-toggle` |
| **Class** | `CkToggleComponent` |
| **Forms** | `ControlValueAccessor` — `boolean`, or the `on`/`off` label strings when `emitLabelValue` is true |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |

### Purpose

A switch with optional side labels (default "No" / "Yes"), an optional text label, tooltip, hint, border and error line.

### When to use

- Binary on/off settings, "Active / Inactive", "Yes / No" fields where the stored value can be boolean or a label.

### When not to use

| Need | Use instead |
|---|---|
| Consent with a link inside the label | [`ck-checkbox`](./ck-checkbox.md) |
| More than two options | [`app-ck-radio`](./app-ck-radio.md) |
| Read-only state | **Not supported** (there is no `readOnly` input; use `disabled`) |

---

## B. Installation and setup

```ts
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({ imports: [ReactiveFormsModule, CkControlsModule] })   // `.forRoot(...)` once in the root module
export class FeatureModule {}
```

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

---

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | Parent `ControlContainer` lookup; else host `NgControl` |
| `label` | `string` | `''` | Rendered with `[innerHTML]` (Angular sanitises it). Also the `aria-label` source via `errorLabel` |
| `topLabel` | `string` | `''` | Title above the switch (moves required mark + tooltip there) |
| `on` | `string` | `'Yes'` | Text for the on state (ignored if empty) |
| `off` | `string` | `'No'` | Text for the off state (ignored if empty) |
| `emitLabelValue` | `boolean` | `false` | `true` → model holds `on`/`off` strings instead of `true`/`false` |
| `showSideLabels` | `boolean` | `true` | Shows the clickable off/on words beside the switch |
| `required` | `boolean \| string \| null` | `false` | **Optional by default.** `true` requires the *on* value (`true`, or `on` text with `emitLabelValue`) |
| `disabled` | `boolean \| string \| null` | `false` | Ignored if `null`/`undefined` |
| `hasBorder` | `boolean` | `false` | Adds a bordered frame (`.borders`) |
| `hasMargin` | `boolean` | `true` | `false` → `fg-no-margin` |
| `class` | `string` | `''` | Extra classes on the `.form-group` wrapper |
| `hint` | `string` | `undefined` | |
| `tooltip` | `string` | `undefined` | |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `error-text` | `string` | `''` | Fallback error label (`topLabel \|\| label \|\| errorText \|\| 'This field'`) |

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `onToggleChange` | `boolean \| string` | User toggles (click, side label, Enter/Space). Same value as written to the form |

Not fired for programmatic `setValue`.

---

## E. Validation and patterns

- `required=true` adds a custom validator: valid only when the control value is `true` (or equals `on` when `emitLabelValue`); error key `required`.
- Validator is re-applied when `required`, `on`, `off` change; it is removed again when `required` becomes false.
- Errors appear after the control is touched.
- Min/max/pattern — **Not supported**.

---

## F. Examples

### 1. Boolean toggle

```ts
form = this.fb.group({ isActive: [true] });
```

```html
<form [formGroup]="form">
  <ck-toggle formControlName="isActive" label="Active" tooltip="Inactive users cannot sign in"></ck-toggle>
</form>
```

### 2. Custom labels, string model

```html
<ck-toggle formControlName="status" on="Enabled" off="Disabled" [emitLabelValue]="true"></ck-toggle>
```

```ts
status: ['Disabled']    // control value is 'Enabled' | 'Disabled'
```

### 3. Required acceptance

```html
<ck-toggle formControlName="accept" topLabel="Terms" label="I accept" [required]="true" [showSideLabels]="false"></ck-toggle>
```

### 4. Template-driven

```html
<ck-toggle name="notify" [(ngModel)]="notify" label="Notify me"></ck-toggle>
```

### 5. Disabled

```html
<ck-toggle formControlName="flag" label="Locked flag" [disabled]="true" [hasBorder]="true"></ck-toggle>
```

---

## G. Styling

| Variable | Default |
|---|---|
| `--ck-toggle-width` | `44px` |
| `--ck-toggle-height` | `24px` |
| `--ck-toggle-bg-color` | `#d1d5db` (off) |
| `--ck-toggle-bg-color-active` | `#4ade80` (on) |
| `--ck-toggle-circle` | `#fff` (thumb) |
| `--focus-visible-border-color` | `#6366f1` |
| `--input-bg-color`, `--input-border-color`, `--input-border-width`, `--input-radius`, `--input-height`, `--input-font-size`, `--input-text-color`, `--input-label-color`, `--ckLabel-font-size`, `--globalTextColor` | shared theme tokens used by `.borders` frame, labels and text |

Accessibility: the visible control is a `label role="switch"` with `aria-checked`, `aria-disabled`, `aria-label` and `tabindex="0"`; Enter/Space toggle. The native checkbox is `aria-hidden` and `tabindex="-1"`.

---

## H. Technical behaviour

- Value mapping: `getCheckedState` = `value === true` or, with `emitLabelValue`, `value === on`. Any other initial value (`'true'`, `1`, `null`) is **off**.
- Changing `on` after `emitLabelValue` form values were written does not remap the stored value.
- `markAsTouched()` is called on every toggle.
- `id` is `ck-toggle-<n>` assigned in `ngOnInit`.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| Toggle looks off though model is `'true'` | Strict `=== true` | Bind a real boolean |
| `required` always invalid when off | Required means "must be on" | Remove `required` |
| Label HTML missing | Angular sanitised it | Use plain text/safe markup |
| Side labels show unwanted text | `on`/`off` defaults are `Yes`/`No` | `[showSideLabels]="false"` or set `on`/`off` |

### Suggested tests

1. Click flips `control.value` boolean; `onToggleChange` emits the same.
2. `emitLabelValue` writes `on`/`off` strings.
3. `disabled` ignores clicks and keyboard.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
