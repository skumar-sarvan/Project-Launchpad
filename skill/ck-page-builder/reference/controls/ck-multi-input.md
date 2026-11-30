# ck-multi-input, tag-input

> Package: `@ck-core/ck-controls@22.3.3`  
> Source: `src/lib/controls/ck-multi-input/ck-multi-input.component.ts`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-multi-input, tag-input` |
| **Class** | `MultiInputComponent` |
| **CVA (Angular forms)** | Yes — use `formControlName` / `[formControl]` / `[(ngModel)]` |
| **Standalone** | No — declare via NgModule |
| **Module** | Import **`CkControlsModule`** (usually via `CkControlsModule.forRoot(config)`). |

### Purpose

Gap between the field and the suggestion list (px). */ const DROPDOWN_OFFSET = 4; /** Must match `max-height` of `.search-results` in the stylesheet (px). */ const DROPDOWN_MAX_HEIGHT = 240; /** Tag input. Type and press Enter / Tab / comma to add a tag, or pick one from the suggestion list (`isSearchSelect`). - `multiple = true` (default): many tags, value is an array of ids. - `multiple = false`: a single tag, value is that tag's id (or `null`); adding another tag replaces the current one.

### When to use

- Use when you need this CoreKit behaviour with shared theming, labels, hints, and validation display.
- Prefer this over a raw HTML control when the project standardises on CoreKit forms.

### When not to use

- Do not use if a simpler native control is enough and you do not need CoreKit styling/validation.
- Do not invent extra inputs — only properties in the table below exist in source.

### Limitations

- Medicare-specific validation: **Not supported** unless listed under Patterns.
- Anything not listed in Inputs/Outputs is **Not supported**.

### Related

- Shared rules: [conventions.md](../conventions.md)
- Choosing controls: [control-selection-guide.md](../control-selection-guide.md)
- Index: [wiki.md](../wiki.md)

---

## B. Installation and setup

```ts
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({
  imports: [
    CkControlsModule.forRoot({
      apiUrl: environment.apiUrl,
      defaultImage: { profile: '', default: '' },
      projectName: 'MyApp',
      apiAuthentication: { header: 'Authorization', key: '' },
    }),
  ],
})
export class FeatureModule {}
```

App styles (typical):

```scss
@use '@ck-core/ck-controls/ck-theme.scss';
@use '@ck-core/ck-controls/ck-dropdown-global.scss';
@use '@ck-core/ck-controls/ck-date-picker-global.scss';
```



---

## C. Inputs and properties

| Property | Type | Required | Default | Description |
|---|---|---|---|---|
| `allowCreate` | `unknown` | No | `true` | Input. |
| `createMode` | `'api' \| 'local'` | No | `'api'` | Input. |
| `disabled` | `see component setter` | No | `—` | Input (setter). |
| `errorCheck` | `unknown` | No | `false` | Input. |
| `hasMargin` | `unknown` | No | `true` | Input. |
| `idField` | `unknown` | No | `'id'` | Input. |
| `isDisabled` | `unknown` | No | `false` | Input. |
| `isSearchSelect` | `unknown` | No | `false` | Input. |
| `limitLabelLength` | `unknown` | No | `true` | Input. |
| `multiple` | `see component setter` | No | `—` | Input (setter). |
| `readonly` | `see component setter` | No | `—` | Input (setter). |
| `required` | `see component setter` | No | `—` | Input (setter). |
| `showCkLabel` | `unknown` | No | `true` | Input. |
| `tagField` | `unknown` | No | `'name'` | Input. |
| `tags` | `see component setter` | No | `—` | Input (setter). |
| `TagType` | `see component setter` | No | `—` | Input (setter). |
| `tooltip-placement` | `CkTooltipPlacement` | No | `'top'` | Input. |
| `type` | `'text' \| 'email'` | No | `'text'` | Input. |

> Defaults marked `—` mean no simple field initializer was detected (often a setter). Confirm in the TypeScript source if behaviour is unclear.

---

## D. Outputs and events

| Event | Payload type | Notes |
|---|---|---|
| `onTagAdd` | `{ tag: any; isNew: boolean }` | Fires from user/API interaction inside the control. Bind `( onTagAdd )="handler($event)"`. |
| `onTagRemove` | `{ tag: any; index: number }` | Fires from user/API interaction inside the control. Bind `( onTagRemove )="handler($event)"`. |
| `onTextChange` | `string` | Fires from user/API interaction inside the control. Bind `( onTextChange )="handler($event)"`. |

### Example

```html
<ck-multi-input
  (onTagAdd)="onEvent($event)">
</ck-multi-input>
```

```ts
onEvent(value: unknown): void {
  console.log(value);
}
```

---

## E. Patterns and validation

- This control implements **ControlValueAccessor** and can participate in Angular form validation.
- Internal validators (if any) are applied in the component TypeScript — look for `Validators.*`, `CkCommonValidators`, `CkManagedValidators`, or `NG_VALIDATORS`.
- Display messages with built-in error UI and/or `<ck-error [control]="ctrl" [label]="'Label'">`.
- Shared patterns live in `ck-common.validators.ts` and are summarised in [conventions.md](../conventions.md#validation-patterns).

### Common cases

| Need | Supported here? |
|---|---|
| Required | Only if a `required` input / internal validator exists above |
| min / max / minLength / maxLength / pattern | Only if listed in Inputs and wired in source |
| Email / phone / URL / ABN / TFN / slug | Only where this control’s type/validators support them |
| Medicare | **Not supported** |

---

## F. Practical implementation examples

### 1. Basic usage

```html
<ck-multi-input
  formControlName="field"
  label="Label">
</ck-multi-input>
```

### 2. Template-driven forms

```html
<ck-multi-input
  name="field"
  [(ngModel)]="value"
  label="Label"
></ck-multi-input>
```

### 3. Reactive forms

```ts
import { FormBuilder, Validators } from '@angular/forms';

form = this.fb.group({
  field: ['', Validators.required],
});
```

```html
<form [formGroup]="form">
  <ck-multi-input
    formControlName="field"
    label="Label"
    [required]="true"
  ></ck-multi-input>
</form>
```

### 4. Common configuration

Set properties from the Inputs table (for example `label`, `hint`, `tooltip`, `disabled`, `placeholder` when present).

### 5. Validation and error handling

```html
<form [formGroup]="form">
  <ck-multi-input formControlName="field" label="Label" [required]="true"></ck-multi-input>
</form>
```

### 6. Advanced usage / customisation

Prefer CSS variables and documented inputs. Do not patch `node_modules/@ck-core/ck-controls`.

### 7. API-driven data

If the control has a `data`, `source`, or upload handler input, bind API results to that input. Otherwise **Not supported**.

### 8. Loading / empty / disabled / read-only

Use `disabled`, `readonly`, `fetchLoader`, `loading`, or similar inputs **only if listed above**. Otherwise **Not supported**.

---

## G. Styling and customisation

### Component / theme tokens found

_No component-local CSS variables found; shared `--ck-control-*` theme tokens may still apply. See [conventions.md](../conventions.md)._

### Safe customisation

- Override CSS variables on `:root` or a parent.
- Do not edit library source files.
- Mobile: see [conventions.md](../conventions.md#breakpoints-and-devices).

### Accessibility

- Provide a visible `label` (or `ariaLabel` / `aria-label` when available).
- Keep keyboard focus visible.
- Tooltips: `ck-info-tooltip` supports click, hover, and focus.

---

## H. Technical behaviour

- **Forms:** Implements `ControlValueAccessor`.
- **Change detection:** Check `changeDetection` in the component source (`OnPush` vs default/`Eager`).
- **Browser-only APIs:** Some overlays use `visualViewport`, `matchMedia`, or Popover API — treat as browser UI; SSR support is **Unverified** unless proven in your app.
- **Security:** Do not bind unsanitised HTML. Use `safeHtml` pipe only with trusted content.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| `is not a known element` | Module not imported | Import the correct module |
| Value not updating in form | Missing CVA binding | Use `formControlName` / `ngModel` on CVA controls |
| No error text | Control untouched / no error component | Mark as touched or use `forceVisible` on `ck-error` when available |
| Styles wrong | Theme SCSS missing | Import `ck-theme` (+ globals as needed) |

### Suggested tests

1. Renders with expected label/selector.
2. Writes and reads the form value via CVA.
3. Disabled state blocks interaction when supported.
4. Invalid required value surfaces an error after touch (if validators apply).

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
