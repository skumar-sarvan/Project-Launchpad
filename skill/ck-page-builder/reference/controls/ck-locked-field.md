# ck-locked-field

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-locked-field/ck-locked-field.component.ts` (+ `.html`, `.scss`)

## A. Overview

| | |
|---|---|
| **Selector** | `ck-locked-field` |
| **Class** | `CkLockedFieldComponent` |
| **Forms** | **Not a form control** — no `ControlValueAccessor`, no `formControlName`, no `ngModel`. Bind `[value]` |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |

### Purpose

A read-only value styled like a `ck-input`, with an optional lock icon — for values users can see but cannot change here (managed by an integration, or no edit permission).

### When to use

- Showing a system-managed value next to editable fields while keeping the same look.

### When not to use

| Need | Use instead |
|---|---|
| A value that stays in the form model | [`ck-input`](./ck-input.md) with `[readonly]="true"` (still a form control) |
| Disabled editable input | `[disabled]` on the control itself |

### Not supported

Form binding, validation (the `*` is cosmetic only), copy button, editing, multi-line display (text is truncated with a title tooltip).

---

## B. Installation and setup

```ts
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({ imports: [CkControlsModule] })   // `.forRoot(...)` once in the root module
export class FeatureModule {}
```

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

---

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `label` | `string` | `''` | Hidden when empty (e.g. when the page renders its own label) |
| `required` | `boolean` | `false` | Shows `*` after the label; display only |
| `value` | `string \| number \| null \| undefined` | `''` | Text to show (trimmed) |
| `placeholder` | `string` | `'—'` | Shown (dimmed) when the value is empty |
| `valueTitle` | `string` | `undefined` | Hover text; defaults to the value (empty value → none) |
| `showLock` | `boolean` | `true` | Show the lock icon |
| `lockTitle` | `string` | `'Read only'` | Hover text for the icon, e.g. "Managed in the accounting system" |
| `hint` | `string` | `undefined` | Help text below |
| `tooltip` | `string` | `undefined` | Info icon next to the label |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `hasMargin` | `boolean` | `true` | `false` adds `fg-no-margin` |

---

## D. Outputs

**None.**

---

## E. Validation and patterns

Not applicable — the control neither reads nor writes a `FormControl`. `required` only draws the `*`. Server/form validation must be done on the real editable field or in your own code.

---

## F. Examples

### 1. Integration-managed SKU

```html
<ck-locked-field label="Item No" [required]="true" [value]="item.sku" lockTitle="Managed in the accounting system"></ck-locked-field>
```

### 2. Numeric value, no lock

```html
<ck-locked-field label="Balance" [value]="account.balance" [showLock]="false" hint="Updated nightly"></ck-locked-field>
```

### 3. Next to editable fields

```html
<form [formGroup]="form">
  <ck-input formControlName="name" label="Name"></ck-input>
  <ck-locked-field label="Customer ID" [value]="customerId"></ck-locked-field>
</form>
```

### 4. Empty value

```html
<ck-locked-field label="Reference" [value]="null" placeholder="Not assigned"></ck-locked-field>
```

---

## G. Styling

| Variable | Default / use |
|---|---|
| `--ck-locked-bg` | `#f7fafc` background |
| `--ck-locked-color` | muted text colour token |
| `--ck-locked-icon-color` | hint colour token |
| `--ck-control-padding-x` | `0.75rem` |
| `--ck-control-padding-y` | `0.375rem` |
| `--input-font-size` | font size token |

Classes: `.ck-locked`, `.ck-locked__value` (`--empty`), `.ck-locked__icon`.

Accessibility: the box is `role="textbox"` with `aria-readonly="true"`, `tabindex="0"`, `aria-labelledby` (label) and `aria-describedby` (hint); the icon is `aria-hidden`.

---

## H. Technical behaviour

- Pure presentational; display text = trimmed `String(value)` or `placeholder`.
- `isEmpty` is true for `null`/`undefined`/whitespace; numbers such as `0` display `0`.
- Value is plain text (`{{ }}` interpolation); no HTML is rendered.
- No browser-only APIs; SSR-safe by construction.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| `Can't bind to 'formControlName'` | Not a form control | Bind `[value]` instead |
| Value not in submitted form | Not part of the form | Add it to the payload yourself |
| Long text clipped | Single-line ellipsis | Hover for the title, or set `valueTitle` |
| `*` but no validation | Cosmetic only | Validate elsewhere |

### Suggested tests

1. Renders the value and the lock icon; `showLock=false` hides it.
2. Empty/`null` value shows the placeholder.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
