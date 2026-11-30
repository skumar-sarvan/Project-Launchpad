# ck-input

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-input/ck-input.component.ts` (+ `.html`, `.scss`, `input-mask.directive.ts`)

## A. Overview

| | |
|---|---|
| **Selector** | `ck-input` |
| **Class** | `CkInputComponent` |
| **Forms** | `ControlValueAccessor` (`NG_VALUE_ACCESSOR`). Works with `formControlName`, `[formControl]` and `[(ngModel)]` |
| **Standalone** | No (`standalone: false`) — declared and exported by `CkControlsModule` |
| **Change detection** | `OnPush` (it calls `markForCheck()` itself on every CVA write and on `control.events`) |
| **Related files** | `ck-type.enum.ts` (`CKType`), `controls/helper.ts` (`Helpers.CustomValidators`), `validator/*` |

### Purpose

One single-line input that changes behaviour by `type`: text, number (integer or decimal), email, tel, url, postcode, ABN, TFN, plain `date` / `time` native inputs, and a **radio group** (`type="radio"`). It adds the label (with required mark and tooltip), a start/end addon shell, the error line (`ck-error`) and a hint line (`ck-hint`), and attaches the validators for its type to the bound `FormControl`.

### When to use

- Any single-line text-like form field (name, email, phone, postcode, ABN, TFN, URL, quantity, price).
- When you want per-type keyboard filtering (digits only for number/tel, leading space blocked) and validators wired automatically.

### When not to use

| Need | Use instead |
|---|---|
| Password | [`ck-password`](./ck-password.md). `ck-input type="password"` renders **no input at all** (the template only draws the field when `_type` is not `radio` and not `password`) |
| Multi-line text | [`ck-textarea`](./ck-textarea.md) |
| Proper date picker | [`ck-date`](./ck-date.md) / [`ck-date-range`](./ck-date-range.md) |
| Single true/false | [`ck-checkbox`](./ck-checkbox.md), [`ck-toggle`](./ck-toggle.md) |
| Radio group (new code) | [`app-ck-radio`](./app-ck-radio.md) — `ck-input type="radio"` is a legacy feature |

### Not supported

- Medicare number validation — **Not supported**.
- `type="password"` rendering — **Not supported** (see above).
- Masks with letters — **Not supported**: `appInputMask` strips every non-digit before applying the mask.
- Projected `[ckPrefix]` / `[ckSuffix]` content **on its own** — **Not supported**: the projection slots live inside the addon `<span>`, which is only rendered when `inputGroupPrefix`/`prefixIcon` (start) or `inputGroupSuffix`/`prefixLabel`/`suffixIcon` (end) is set.

---

## B. Installation and setup

```ts
// app.module.ts (root, once)
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({
  imports: [
    ReactiveFormsModule,
    CkControlsModule.forRoot({
      apiUrl: 'https://api.example.com',
      defaultImage: { profile: '', default: '' },
      projectName: 'My App',
      apiAuthentication: { header: 'Authorization', key: '' },
    }),
  ],
})
export class AppModule {}

// feature.module.ts (any other module that uses the control)
@NgModule({ imports: [ReactiveFormsModule, CkControlsModule] })
export class FeatureModule {}
```

`CkControlsConfig` (from `environment/CKControlsConfig.modal.ts`) is `{ apiUrl, defaultImage: { profile, default }, projectName, apiAuthentication: { header, key } }`. It is provided under the `ENVIRONMENT` token — see [services.md](../services.md#environment-token).

Global styles (the demo project does exactly this in `styles.scss`; also load Bootstrap CSS and, for icon addons, Bootstrap Icons):

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
@use '@ck-core/ck-controls/src/lib/styles/ck-dropdown-global.scss' as *;
@use '@ck-core/ck-controls/src/lib/styles/ck-date-picker-global.scss' as *;
```

`ck-theme.scss` declares the `--ck-control-*` and legacy `--input-*` custom properties on `:root`. The component SCSS reads those tokens, so without the theme the fall-back literals in the SCSS are used.

---

## C. Inputs

Inputs written as `set` accessors ignore `null` / `undefined` unless noted.

### Identity, label and layout

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | Name resolved in the parent `ControlContainer`. If absent, the host `NgControl` (`[formControl]` / `ngModel`) is used (`resolveCkFormControl`) |
| `type` | `string` (`CKType`) | `undefined` | `text`, `number`, `email`, `password`, `date`, `time`, `url`, `tel`, `postcode`, `abn`, `tfn`, `radio`. Undefined behaves like a plain text input (native type `text`) |
| `label` | `string` | `undefined` | Shown above the field, also `aria-label` and the default placeholder |
| `placeholder` | `any` (setter) | `label` | Ignored when `null`/`undefined` |
| `name` | `string` | `undefined` | Native `name`; falls back to `'id' + _uid` |
| `showCkLabel` | `boolean` | `true` | Hide the visible label (the `aria-label` stays) |
| `limitLabelLength` | `boolean` | `true` | Passed to `ck-error`; labels of 20+ characters become "This field" in messages |
| `hasMargin` | `boolean` | `true` | `false` adds `fg-no-margin` (removes the bottom margin) |
| `hint` | `string` | `undefined` | Muted help text under the field (`ck-hint`) |
| `tooltip` | `string` | `undefined` | Info icon next to the label (`ck-info-tooltip`) |
| `tooltip-placement` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | |
| `focus` | `boolean` | `false` | Focus the field after view init |
| `autocomplete` | `string` | `'off'` | Native `autocomplete` |
| `class`, `id`, `id-field`, `text-field`, `error-text` | `string` | `undefined` / `'id'` / `'name'` / computed | Declared for API compatibility. **The template does not read them.** `error-text` is given a computed default (`"Please enter a valid <label>."`) but is **not rendered** — messages come from `ck-error` |

### State

| Input | Type | Default | Notes |
|---|---|---|---|
| `required` | `boolean` (setter) | **`true`** | Required is **on by default**. Pass `[required]="false"` for optional fields. Shows the `*` mark and adds `Validators.required` |
| `disabled` | `any` (setter) | `false` | Disables the native input (independent of form `disable()`, which is also honoured) |
| `readonly` | `boolean` (setter) | `false` | Native `readonly` + grey affix background |
| `value` | `any` (setter) | `''` | Sets the displayed value (stringified); ignored when `null`/`undefined`. Prefer the form control |

### Value shaping

| Input | Type | Default | Notes |
|---|---|---|---|
| `capitalize` | `'none' \| 'capitalize' \| 'uppercase' \| 'lowercase'` | `'none'` | Transforms the **model value** as the user types (not just CSS). `capitalize` title-cases each space-separated word |
| `allowAlphabets` | `boolean` | `false` | `type="text"` only: when true the pattern becomes `^[A-Za-z ]*$` (letters and spaces) |
| `allowDecimal` | `boolean` (setter) | `false` | `type="number"`: renders `type="text"` + `inputmode="decimal"`, allows one `.` |
| `decimalPlaces` | `number` | `2` | Max fractional digits (typed text is truncated; validator pattern `^\d+(\.\d{1,n})?$`) |
| `mask` | `string` | `undefined` | Passed to `appInputMask`. `0` = a digit slot, any other character is a literal. Example `"00 000 000 000"` |
| `urlAssist` | `boolean` (`booleanAttribute`) | `true` | `type="url"`: auto-prefix `https://`, normalise on blur, validate http(s). `urlAssist="false"` also works as a plain attribute |
| `constraintProfile` | `CkFieldKind` | `undefined` | Picks defaults from `CK_VALIDATION_CONFIG` (e.g. `"name"`). Defaults to the `type` |
| `prefix` / `suffix` | `string` | `undefined` | **Legacy**: embeds the marker in the *value* (`"$ 10"`, `"10 kg"`). Skipped when a visual addon is present. Prefer the addons below |

### Validation inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `min` / `max` | `number` (setter) | `undefined` | `type="number"` and the fallback branch. Adds `Validators.min` / `Validators.max`; also set as native `min`/`max` |
| `minLength` / `maxLength` | `number` (setter) | `undefined` | Explicit limits win over `CK_VALIDATION_CONFIG`. Also written to native `minlength` / `maxlength`; typing is cut at `maxLength` |
| `pattern` | `string` (setter) | `undefined` | Appended as `Validators.pattern(pattern)` for every type except `radio` |

### Addons (visual — do not change the value)

| Input | Type | Default | Notes |
|---|---|---|---|
| `inputGroupPrefix` | `any` (setter) | `undefined` | Text before the input |
| `inputGroupSuffix` | `any` (setter) | `undefined` | Text after the input |
| `prefixLabel` | `string` (setter) | `undefined` | Legacy end-addon text (shown after `inputGroupSuffix`) |
| `prefixIcon` | `string` | `undefined` | CSS class(es) for a start icon, e.g. `bi bi-search` |
| `suffixIcon` | `string` | `undefined` | CSS class(es) for an end icon, e.g. `bi bi-percent` |

### Radio mode (`type="radio"`)

| Input | Type | Default | Notes |
|---|---|---|---|
| `radioValue` | `any[]` (setter) | `[]` | Option strings (rendered as `<input type="radio">` + label) |
| `makeFirstSelected` | `any` (setter) | `true` | Selects the first option after init **only when inside a `ControlContainer`**; emits `radioSelected` and writes the value |

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `blur` | `true` | The native input loses focus (after URL/trim normalisation). Declared `private` in TypeScript but still an `@Output()` |
| `radioSelected` | `any` (selected option) | Radio selection changes, or the first option is auto-selected |

There is no `change`/`valueChange` output — subscribe to `control.valueChanges` (or `(ngModelChange)`).

```html
<ck-input formControlName="postcode" type="postcode" label="Postcode" (blur)="onPostcodeBlur()"></ck-input>
```

---

## E. Validation and patterns

`CkInputComponent.AddValidator()` builds validators for the bound `FormControl` and applies them through `CkManagedValidators`: only validators added by CoreKit are replaced when inputs change; validators you set on the control are **kept**.

Explicit inputs (`minLength`, `maxLength`, `min`, `max`) always win; otherwise limits come from `CK_VALIDATION_CONFIG` (see [Validation config](#validation-config)).

| `type` | Validators added | Limits (defaults) | Error keys → message |
|---|---|---|---|
| *(none)* / `text` | `required` (if required), `minLength`/`maxLength` (only if configured), pattern (`^[A-Za-z ]*$` when `allowAlphabets`, else match-anything) | none by default; `constraintProfile` or config `text` | `required`, `minlength`, `maxlength`, `pattern` |
| `number` | `required`, `minLength`/`maxLength`, pattern `^\d+$` (or `^\d+(\.\d{1,n})?$` with `allowDecimal`), `Validators.max`, `Validators.min` | `min`/`max` only if set or configured | `required`, `pattern`, `min`, `max` |
| `email` | `maxLength`, pattern `CK_EMAIL_PATTERN`, `required`; `minLength` if configured | max **255** (`ValidationRule.Email`) | `email` text ("Please enter valid email address") for pattern errors; `required`; `maxlength` |
| `tel` | `required`, `minLength`, `maxLength`, pattern `^[\d\s+\-()]+$` | min **10**, max **13** | `phone` text for pattern errors; `minlength`; `maxlength` |
| `postcode` | `required`, `minLength`, `maxLength`, pattern `^\d+$`; type becomes number-like (digits only) | exactly **4** | `required`, `minlength`, `maxlength`, `pattern` |
| `abn` | `required`, `minLength(11)`, `maxLength(11)`, `ABN` checksum | exactly **11** (not overridable per field in practice — config `abn` is read) | `invalidABN` → "Invalid ABN number" |
| `tfn` | `required`, `TFN` checksum (weights `1,4,3,7,5,8,6,9,10`, sum % 11) | no length cap is set | `invalidTFN` → "Invalid Tax file number" |
| `url` | `required`, `CkCommonValidators.url` (when `urlAssist`), `minLength`/`maxLength` if configured | none by default (`url` profile 2048 in recommended config) | `url` → "Please enter a valid web address, e.g. https://example.com" |
| `radio` | `required` only | — | `required` |
| `date`, `time`, other | `required`, `minLength`/`maxLength` if configured, `min`/`max` | — | standard keys |

Notes:

- The ABN/TFN/postcode branches read the string value; keep the form control value a **string** (no `Number()` conversion).
- `required` defaults to `true`: a field you want optional must say `[required]="false"`.
- `ck-error` shows a message only after the control is **touched** (or after submit when `showErrorsOnSubmit` is enabled). Use `markAllAsTouched()` on submit.
- `ck-input` itself sets `aria-invalid` when `control.invalid && control.touched`, and `aria-describedby` with the error and hint ids.
- Medicare — **Not supported**. GUID, ABN and TFN validators are also available standalone as `CkValidators.Guid | ABN | TFN`.

### Validation config

```ts
import { CK_RECOMMENDED_FIELD_CONSTRAINTS, provideCkValidationConfig } from '@ck-core/ck-controls';

providers: [
  provideCkValidationConfig({
    constraints: CK_RECOMMENDED_FIELD_CONSTRAINTS,   // text 255, name 2–100, email 254, tel 10–13, url 2048, ...
    messages: { required: '{label} is mandatory' },
    showErrorsOnSubmit: true,
  }),
];
```

Built-in defaults (`CK_LEGACY_FIELD_CONSTRAINTS`): `email {max 255}`, `tel {10–13}`, `postcode {4–4}`, `abn {11–11}`, `password {min 8}`. Everything else has no limit until you opt in.

### Keyboard / typing rules (`onKeyDown` / `onChange`)

- A **leading space** is always blocked; leading whitespace is trimmed (`trimStart`) for non-number/non-tel types.
- `tel`: only `0-9`, space, `+ - ( )` and control keys are accepted.
- `number`: only digits (plus one `.` when `allowDecimal`); `Ctrl/⌘` shortcuts still work. Digits beyond `decimalPlaces` are dropped.
- `url` (with `urlAssist`): `https://` is added as soon as a host is typed (`ckEnsureUrlScheme`); on blur the value is trimmed, repeated schemes collapsed and a missing scheme added (`ckNormalizeUrl`; an explicit `http://` is kept).
- On blur non-number/non-tel values are trimmed.

---

## F. Examples

### 1. Reactive form with several types

```ts
import { Component, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';

@Component({ selector: 'app-customer', templateUrl: './customer.component.html' })
export class CustomerComponent {
  private readonly fb = inject(FormBuilder);

  form = this.fb.group({
    name: ['', [Validators.required]],
    email: ['', [Validators.required]],
    mobile: [''],
    postcode: [''],
    abn: [''],
    website: [''],
    quantity: [1],
    price: [''],
  });

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) { return; }
    console.log(this.form.getRawValue());
  }
}
```

```html
<form [formGroup]="form" (ngSubmit)="submit()">
  <ck-input formControlName="name" type="text" label="Full name" constraintProfile="name"
            [allowAlphabets]="true" capitalize="capitalize" hint="As shown on your ID"></ck-input>

  <ck-input formControlName="email" type="email" label="Email" tooltip="We never share it"></ck-input>

  <ck-input formControlName="mobile" type="tel" label="Mobile" [required]="false"
            prefixIcon="bi bi-telephone"></ck-input>

  <ck-input formControlName="postcode" type="postcode" label="Postcode"></ck-input>

  <ck-input formControlName="abn" type="abn" label="ABN" mask="00 000 000 000" [required]="false"></ck-input>

  <ck-input formControlName="website" type="url" label="Website" [required]="false"></ck-input>

  <ck-input formControlName="quantity" type="number" label="Quantity" [min]="1" [max]="100"></ck-input>

  <ck-input formControlName="price" type="number" label="Price" [allowDecimal]="true" [decimalPlaces]="2"
            inputGroupPrefix="$" inputGroupSuffix="AUD" [required]="false"></ck-input>

  <button type="submit">Save</button>
</form>
```

### 2. Template-driven

```html
<ck-input name="city" label="City" [(ngModel)]="city" [required]="false"></ck-input>
```

### 3. Radio group (legacy)

```html
<ck-input type="radio" label="Delivery" formControlName="delivery"
          [radioValue]="['Pickup', 'Courier']" [makeFirstSelected]="false"
          (radioSelected)="onDelivery($event)"></ck-input>
```

### 4. Free-text URL (merge tags, `mailto:`)

```html
<ck-input type="url" label="Link" formControlName="link" urlAssist="false" [required]="false"></ck-input>
```

### 5. Custom validator next to CoreKit's

```ts
this.form = this.fb.group({
  sku: ['', [Validators.required, Validators.pattern(/^[A-Z]{3}-\d{4}$/)]],
});
```

Your validators stay on the control; CoreKit adds `required` + type validators beside them and never removes yours.

### 6. Loading / disabled / read-only

```html
<ck-input label="Account no" formControlName="account" [readonly]="true"></ck-input>
<ck-input label="Locked" formControlName="locked" [disabled]="true"></ck-input>
```

```ts
this.form.get('locked')?.disable();   // also honoured via setDisabledState
```

A loading state is **Not supported** (no spinner input).

### 7. Custom messages for one form

```ts
providers: [provideCkValidationConfig({ messages: { pattern: '{label} format is invalid' } })];
```

`ck-input` renders its own `ck-error` and has no `messages` input, so a per-field text override on `ck-input` is **Not supported**; use the provider above. (A standalone `<ck-error [control]="..." [messages]="{ ... }">` does accept `messages`.) Message templates support `{label}`, `{length}`, `{actual}`, `{value}`, `{allowed}`, `{maxSize}`.

---

## G. Styling

`ck-input` reads CSS custom properties; set them on `:root` or any ancestor.

| Variable | Used for | Fallback |
|---|---|---|
| `--ck-control-height` → `--input-height` | Field height | `40px` |
| `--ck-control-border-color` → `--input-border-color` | Border | `#f2f2f2` |
| `--ck-control-border-width` → `--input-border-width` | Border width | `1px` |
| `--ck-control-border-radius` → `--input-radius` | Radius | `10px` |
| `--ck-control-bg-color` → `--input-bg-color` | Background | `#fff` |
| `--ck-control-text-color` → `--input-text-color` | Text | `#000` |
| `--ck-control-font-size` → `--input-font-size` | Font size (16px on handsets / coarse pointers) | `14px` |
| `--ck-control-focus-border-color` → `--focus-visible-border-color` | Focus border (applied to the whole affix frame via `:focus-within`) | `rgba(0,0,0,.6)` |
| `--ck-control-padding-x` | Horizontal padding | `0.75rem` |
| `--ck-control-placeholder-color`, `--ck-control-placeholder-opacity` | Placeholder | `#000`, `0.6` |
| `--ck-control-disabled-bg` → `--input-disable-color` | Disabled / read-only background | `#f2f2f2` |
| `--ckError-border-color` | Invalid border | `#dd6b6a` |
| `--ck-input-addon-bg`, `--ck-input-addon-color`, `--ck-input-addon-font-size` | Prefix / suffix chrome | `#f4f7fb`, hint colour, `13px` |
| `--input-label-color`, `--ckLabel-font-size`, `--ckLabel-font-weight`, `--inputLabelMargin` | Label | `#000`, `14px`, `500`, `5px` |
| `--input-margin-bottom` | Space under the field | `15px` |
| `--input-autofill-color` | Autofill background reset | `#fff` |

Structural classes (for deep overrides, prefer variables): `.form-group`, `.hLabel`, `.required-mark`, `.ck-input-affix` (`--has-start`, `--has-end`, `--disabled`, `--readonly`, `--invalid`, `--bare`), `.ck-input-affix__control`, `.ck-input-affix__addon`.

Accessibility: label is linked with `for`/`id`; `aria-required`, `aria-invalid`, `aria-describedby` are set; the radio list has `role="radiogroup"` with `aria-labelledby`; radio labels are keyboard-operable (`Enter` / `Space`).

---

## H. Technical behaviour

- **OnPush + manual `markForCheck()`**: external validator/touched changes are picked up by subscribing to `control.events`.
- **Binding**: `ngOnInit` resolves the control (`formControlName` first, then the host `NgControl`), then calls `AddValidator()`. Changing `required`, `min`, `max`, `minLength`, `maxLength` or `pattern` after init re-applies validators.
- **Number-like types**: for `postcode`, `abn` and `tfn`, `AddValidator()` flips the internal `type` to number and enables digit-only key filtering. The native `type` attribute stays the CoreKit type name (browsers treat unknown types as `text`), so you get a text box with digit filtering rather than a spinner.
- **Value type**: the value written to the form is always a **string** (including number types).
- **`appInputMask`** (`InputMaskDirective`, selector `[appInputMask]`) listens to `input`, removes non-digits and rewrites the element's value; it does not itself call the CVA callback. Verify the model value in your app if you rely on formatted values.
- **SSR**: uses `crypto.randomUUID` when present with a `Math.random` fallback; no direct `window` access at construction. Full SSR support is **Unverified**.
- **Security**: values are bound as properties (not HTML). `ck-error` uses `innerHTML`-free text.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| `'ck-input' is not a known element` | Module not imported | Import `CkControlsModule` (and `ReactiveFormsModule`/`FormsModule`) |
| Optional field shows `*` and "is required" | `required` defaults to `true` | `[required]="false"` |
| `type="password"` shows nothing | Not rendered by design | Use `ck-password` |
| No error text visible | Control untouched | `form.markAllAsTouched()` or enable `showErrorsOnSubmit` |
| Phone fails with 9 digits | `tel` defaults to min length 10 | Set `[minLength]` explicitly or configure `constraints.tel` |
| `maxLength` input seems ignored | Typing is cut by `onChange`, but a pre-set model longer than the limit is only flagged by the validator | Trim the model or rely on the `maxlength` error |
| Mask output not in the form value | `appInputMask` mutates the DOM value only | Read the control value after blur; keep masks digit-only |
| Icon addon is blank | Bootstrap Icons CSS not loaded | Add `bootstrap-icons/font/bootstrap-icons.css` |
| `error-text` has no effect | Not rendered by the template | Use `provideCkValidationConfig({ messages })` |

### Suggested tests

1. `formControlName` binding: type text → `control.value` updates; `writeValue` shows the value.
2. `type="tel"` rejects letters (`keydown` default prevented) and flags `< 10` characters.
3. `type="url"` adds `https://` and sets the `url` error for `https://x`.
4. `type="abn"` with a valid and an invalid checksum.
5. `[required]="false"` leaves an empty control valid.
6. Disabled via `control.disable()` disables the native input.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
