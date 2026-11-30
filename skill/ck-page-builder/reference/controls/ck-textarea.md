# ck-textarea

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-textarea/ck-textarea.component.ts` (+ `.html`, `.scss`)

## A. Overview

| | |
|---|---|
| **Selector** | `ck-textarea` |
| **Class** | `CkTextareaComponent` |
| **Forms** | `ControlValueAccessor` — `formControlName`, `[formControl]`, `[(ngModel)]` |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` (Angular 22 name for the non-OnPush strategy) |

### Purpose

Multi-line text field with CoreKit label, required mark, tooltip, hint, error line, optional character counter, optional text-case transform and `CK_VALIDATION_CONFIG` length limits.

### When to use

- Notes, descriptions, comments, address blocks, free text.

### When not to use

| Need | Use instead |
|---|---|
| Single line | [`ck-input`](./ck-input.md) |
| Rich text / HTML editor | **Not supported** by CoreKit |
| Auto-growing height | **Not supported** (only the `rows` input; the user can resize if CSS allows) |

### Not supported

`resize` option, `cols`, `autocomplete`, `placeholder` translation, `change`/`valueChange` outputs, `pattern`, `min`/`max`.

---

## B. Installation and setup

```ts
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({
  imports: [
    ReactiveFormsModule,
    CkControlsModule.forRoot({
      apiUrl: environment.apiUrl,
      defaultImage: { profile: '', default: '' },
      projectName: 'My App',
      apiAuthentication: { header: 'Authorization', key: '' },
    }),   // use plain `CkControlsModule` in feature modules
  ],
})
export class AppModule {}
```

```scss
// global styles
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

Also load Bootstrap CSS (the control uses `.form-group` / `.input-group` helpers).

---

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | Resolved through the parent `ControlContainer`; otherwise the host `NgControl` is used |
| `label` | `string` | `undefined` | Visible label + `aria-label`; becomes placeholder when `placeholder` is empty (set in a `setTimeout`) |
| `placeholder` | `string` | `label` | |
| `name` | `string` | `undefined` | Native name (`name \|\| id \|\| 'id'+uid`) |
| `id` | `string` | `undefined` | Native id (`id \|\| 'id'+uid`) |
| `hint` | `string` | `undefined` | Help text (`ck-hint`) |
| `tooltip` | `string` | `undefined` | Info icon next to the label |
| `tooltip-placement` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | |
| `rows` | `number` | `4` | |
| `required` | `boolean` (setter) | **`true`** | On by default. Ignored if `null`/`undefined`. Adds `Validators.required` and the `*` mark |
| `disabled` | `any` (setter) | `false` | `true`, `'true'` or empty attribute. Also calls `control.disable()` / `enable()` on the bound control |
| `readonly` | `boolean` | `false` | Native `readonly` |
| `minLength` | `number` (setter) | `undefined` | Explicit limit; wins over config |
| `maxLength` | `number` (setter) | `undefined` | Explicit limit; typing is cut at this length |
| `capitalize` | `'none' \| 'capitalize' \| 'uppercase' \| 'lowercase'` | `'none'` | Transforms the **model value** while typing (title-case on spaces for `capitalize`) |
| `showCharCount` | `boolean` | `false` | `n / max` (needs a max length; turns red above the limit) |
| `showRemainingCount` | `boolean` | `false` | `N characters remaining` (needs a max length) |
| `showCkLabel` | `boolean` | `true` | Hide the visible label |
| `limitLabelLength` | `boolean` | `true` | Passed to `ck-error` (labels of 20+ chars → "This field") |
| `hasMargin` | `boolean` | `true` | `false` adds `fg-no-margin` |
| `error-text` | `string` | `undefined` | Declared; **not read** by the template |

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `blur` | `true` | Native blur (after trimming). Declared `private` in TypeScript but is still an `@Output()` |

No `change` output — use `control.valueChanges` / `(ngModelChange)`.

---

## E. Validation and patterns

Validators are applied through `CkManagedValidators` (only CoreKit's own are replaced; your validators on the control are kept):

| Validator | Condition |
|---|---|
| `Validators.required` | `required` is true (default) |
| `Validators.minLength` | explicit `minLength` or `constraints.textarea.minLength` |
| `Validators.maxLength` | explicit `maxLength` or `constraints.textarea.maxLength` |

Defaults: **no limits** with the built-in legacy config. Opt in to `textarea: { maxLength: 2000 }` via:

```ts
import { CK_RECOMMENDED_FIELD_CONSTRAINTS, provideCkValidationConfig } from '@ck-core/ck-controls';

providers: [provideCkValidationConfig({ constraints: CK_RECOMMENDED_FIELD_CONSTRAINTS })];
// or only for textarea
providers: [provideCkValidationConfig({ constraints: { textarea: { maxLength: 500 } } })];
```

Error keys → default messages: `required` ("{label} is required"), `minlength`, `maxlength` (with `{length}`/`{actual}`). Messages show after the control is touched (`showErrorsOnSubmit` extends this to submit).

Behaviour on typing: a first character that is a space is discarded; input longer than the max is truncated; on blur the value is trimmed and the control updated.

Patterns (email, URL, ABN, TFN, slug) — **Not supported** directly; add `Validators.pattern(...)` to the `FormControl` yourself.

---

## F. Examples

### 1. Reactive form with counter

```ts
form = this.fb.group({
  notes: ['', [Validators.required]],
});
```

```html
<form [formGroup]="form">
  <ck-textarea
    formControlName="notes"
    label="Notes"
    [rows]="5"
    [maxLength]="500"
    [minLength]="10"
    [showCharCount]="true"
    hint="Visible to the whole team"
    tooltip="Internal use only"
  ></ck-textarea>
</form>
```

### 2. Optional, with remaining count

```html
<ck-textarea formControlName="comment" label="Comment" [required]="false"
             [maxLength]="200" [showRemainingCount]="true"></ck-textarea>
```

### 3. Template-driven

```html
<ck-textarea name="bio" label="Bio" [(ngModel)]="bio" [required]="false"></ck-textarea>
```

### 4. Read-only / disabled

```html
<ck-textarea formControlName="summary" label="Summary" [readonly]="true"></ck-textarea>
<ck-textarea formControlName="archived" label="Archived" [disabled]="true"></ck-textarea>
```

### 5. Sentence handling

```html
<ck-textarea formControlName="shout" label="Alert text" capitalize="uppercase"></ck-textarea>
```

### 6. Loading / API data

No loading input (**Not supported**). Patch the form after the API call:

```ts
this.api.get(id).subscribe(r => this.form.patchValue({ notes: r.notes }));
```

---

## G. Styling

| Variable | Used for | Fallback |
|---|---|---|
| `--input-bg-color` → `--ck-bg-default` | Background | `#fff` |
| `--ck-input-bg-active` → `--ck-bg-active` | Focus background | — |
| `--focus-visible-border-color` | Focus border | `rgba(0,0,0,.6)` |
| `--ck-textarea-counter-color` | Counter text | muted colour token |

Border colour, radius, font and padding come from the shared `ck-theme` tokens (`--ck-control-*`, `--input-*`). Use them on `:root` or an ancestor. Invalid state is styled via the shared `ck-error`.

Accessibility: `aria-label`, `aria-required`, `aria-invalid`, `aria-describedby` (error id, counter id, hint id); the counter is `aria-live="polite"`.

---

## H. Technical behaviour

- Binding in `ngOnInit` (formControlName first, then host `NgControl`). `resolveLimits()` runs in the constructor, on init and whenever `minLength`, `maxLength` or `required` change.
- Value is always written as a string; `writeValue(null)` shows an empty string.
- `disabled` input and form disabled state are tracked separately (`_disabled`, `_formDisabled`).
- Textarea element is read via `#ta`; no browser-only API beyond `crypto.randomUUID` with a fallback.
- Security: value bound via `[value]`, not HTML.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| Optional field shows `*` | `required` defaults to `true` | `[required]="false"` |
| Counter missing | No max length | Pass `[maxLength]` or configure `constraints.textarea.maxLength` |
| Cannot type past N | Truncated by `maxLength` | Raise the limit |
| Leading space swallowed | By design (first character space is discarded) | — |
| `is not a known element` | Module not imported | Import `CkControlsModule` |

### Suggested tests

1. Typing updates `control.value`; `patchValue` updates the DOM.
2. `maxLength` truncates and `showCharCount` renders `n / max`.
3. Blur trims trailing whitespace.
4. `[required]="false"` keeps an empty control valid.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
