# app-ck-radio

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-radio/ck-radio.component.ts` (+ `.html`, `.scss`, shared `../ck-controls.scss`)

## A. Overview

| | |
|---|---|
| **Selector** | `app-ck-radio` (note the `app-` prefix — there is **no** `ck-radio` selector) |
| **Class** | `CkRadioComponent` |
| **Forms** | `ControlValueAccessor`; the written value is a **string** (the option's id field, trimmed) |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |

### Purpose

A group of radio buttons rendered from an array of option objects (`data`), with label, required mark, tooltip, hint and error line.

### When to use

- Choose exactly one of a small, fixed set of options (2–6) that should all be visible.

### When not to use

| Need | Use instead |
|---|---|
| Many options | [`ck-multi-select-2`](./ck-multi-select-2.md) (single mode) |
| Yes/No | [`ck-toggle`](./ck-toggle.md) or [`ck-checkbox`](./ck-checkbox.md) |
| Array of plain strings | Wrap them as objects, or use the legacy `ck-input type="radio"` ([ck-input](./ck-input.md)) |
| Preserving number/boolean values | **Not supported** — values are always written as trimmed strings |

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
| `data` | `Array<any>` (setter) | `[]` | Options. Ignored when falsy |
| `id-field` | `string` | `'id'` | Property used as the option value (`String(item[idField] ?? '').trim()`) |
| `text-field` | `string` | `'name'` | Property rendered as the option text |
| `label` | `string` | `undefined` | Group label; also the `aria-labelledby` target |
| `showCkLabel` | `boolean` | `true` | Hide the visible label |
| `required` | `boolean \| string \| null` | marker `true` | See [validation](#e-validation-and-patterns): the `*` mark shows by default, but the **validator is only added when you set `required` explicitly** |
| `disabled` | `any` | `false` | `true`, `'true'` or empty attribute; also honours form disable |
| `value` | `any` (setter) | `undefined` | Initial value; ignored for `undefined`/`null`/`''` |
| `hint` | `string` | `undefined` | |
| `tooltip` | `string` | `undefined` | |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `focus` | `boolean` | `false` | After init (`setTimeout`) focuses the `#i` radio (`@ViewChild` resolves to the first option's input) |
| `class`, `name`, `id`, `placeholder`, `pattern`, `min`, `max`, `minlength`, `maxlength`, `error-text` | various | `undefined` | Declared for compatibility; **no effect** in the template or validators |

---

## D. Outputs

**None.** Subscribe to `control.valueChanges` or `(ngModelChange)`.

---

## E. Validation and patterns

| Case | Behaviour |
|---|---|
| `required` not bound | Marker `*` shown (`_required = true`), **no** `Validators.required` added |
| `[required]="true"` (or `required` attribute) | Adds `Validators.required` (via `CkManagedValidators`, `emitEvent: false`) |
| `[required]="false"` | Removes the marker **and** the CoreKit validator |

- Error text uses the standard `required` template ("{label} is required").
- `ck-error` is always in the template; it shows only after the control is touched (select an option, blur, or `markAllAsTouched()`).
- Min/max/pattern — **Not supported**.

---

## F. Examples

### 1. Reactive form

```ts
export class PreferencesComponent {
  readonly delivery = [
    { id: 'pickup', name: 'Pickup' },
    { id: 'courier', name: 'Courier' },
    { id: 'post', name: 'Post' },
  ];
  form = this.fb.group({ delivery: ['pickup'] });
  constructor(private fb: FormBuilder) {}
}
```

```html
<form [formGroup]="form">
  <app-ck-radio formControlName="delivery" label="Delivery method"
                [data]="delivery" id-field="id" text-field="name"
                [required]="true" hint="Courier adds 1–2 days"></app-ck-radio>
</form>
```

### 2. Custom field names (API objects)

```html
<app-ck-radio formControlName="plan" label="Plan" [data]="plans" id-field="code" text-field="title"></app-ck-radio>
```

### 3. Template-driven

```html
<app-ck-radio name="size" [(ngModel)]="size" label="Size" [data]="sizes"></app-ck-radio>
```

### 4. Required but unselected

```ts
this.form = this.fb.group({ delivery: [''] });
// submit: this.form.markAllAsTouched() shows "Delivery method is required"
```

### 5. Disabled

```html
<app-ck-radio formControlName="delivery" label="Delivery" [data]="delivery" [disabled]="true"></app-ck-radio>
```

### 6. Load options from an API

```ts
plans: { id: string; name: string }[] = [];
ngOnInit() { this.api.plans().subscribe(p => (this.plans = p)); }
```

`data` is applied when set; an empty list renders no radios (no loading UI — **Not supported**).

---

## G. Styling

Radio visuals come from the shared `ck-controls.scss` partial:

| Variable | Default |
|---|---|
| `--input-radio-width` | `20px` |
| `--input-rBg-color` | `#fff` |
| `--input-rBorder-color` | `#000` |
| `--input-rBorder-width` | `1px` |
| `--input-rRadius` | `50%` |
| `--radio-checked-color` | `#000` |
| `--radio-checkedBorder-color` | `#000` |
| `--inputLabelMargin`, `--input-margin-bottom`, `--input-text-color` | label/spacing/text tokens |

Structural classes: `.dflex.radiobtn` (the `<ul role="radiogroup">`), `.form-group` (each `<li>`).

Accessibility: `role="radiogroup"` + `aria-labelledby` (when a visible label exists) + `aria-required`; native radios share a unique `name` (`ck-radio-<n>`) so arrow keys move between options.

---

## H. Technical behaviour

- Option identity is `optionValue(item)` = trimmed string of `item[idField]`; `isSelected` compares with `String(value).trim()`. A model value of `1` matches id `'1'`, but is written back as `'1'`.
- Selecting an option calls `onChange` and `onTouched`; a disabled group ignores `select()`.
- `groupName` is unique per instance, so multiple groups on a page never share `name`.
- `onChange($event)` is deprecated (kept for compatibility).

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| `'ck-radio' is not a known element` | Wrong selector | Use `app-ck-radio` |
| Required not enforced | `required` never bound | Add `[required]="true"` |
| Model is `'1'`, expected number | Values are strings | Convert in your handler |
| No option text | `text-field` mismatch | Match the property name |
| Nothing selected after `patchValue` | Model value not equal to any `id-field` (after trim/string) | Use the option ids |

### Suggested tests

1. Clicking an option writes the id string and marks the control touched.
2. `required` marks an empty control invalid after `markAllAsTouched()`.
3. `disabled` prevents selection.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
