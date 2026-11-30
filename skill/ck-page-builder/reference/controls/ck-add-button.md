# ck-add-button, add-button

> Package: `@ck-core/ck-controls@22.3.3`  
> Source: `src/lib/controls/ck-add-button/ck-add-button.component.ts`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-add-button, add-button` |
| **Class** | `CkAddButtonComponent` |
| **CVA (Angular forms)** | No |
| **Standalone** | No — declare via NgModule |
| **Module** | Import **`CkControlsModule`** (usually via `CkControlsModule.forRoot(config)`). |

### Purpose

Text shown when neither `label` nor projected content is given. */ export const CK_ADD_BUTTON_DEFAULT_LABEL = '+ Add New'; /** Compact "add" action, as a text button or an icon-only square button. Text priority: `label` input → projected content → "+ Add New". Icon-only: set `iconUrl` (SVG/image) or `iconClass` (icon font); give it a `label` / `ariaLabel` so screen readers know what it adds.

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
| `addBtnLoading` | `see component setter` | No | `—` | Input (setter). |
| `ariaLabel` | `string` | No | `''` | Input. |
| `className` | `string` | No | `''` | Input. |
| `disabled` | `see component setter` | No | `—` | Input (setter). |
| `iconClass` | `string` | No | `''` | Input. |
| `iconUrl` | `string` | No | `''` | Input. |
| `label` | `see component setter` | No | `—` | Input (setter). |
| `loading` | `see component setter` | No | `—` | Input (setter). |
| `title` | `string` | No | `''` | Input. |
| `type` | `'button' \| 'submit' \| 'reset'` | No | `'button'` | Input. |

> Defaults marked `—` mean no simple field initializer was detected (often a setter). Confirm in the TypeScript source if behaviour is unclear.

---

## D. Outputs and events

| Event | Payload type | Notes |
|---|---|---|
| `ckClick` | `MouseEvent \| void` | Fires from user/API interaction inside the control. Bind `( ckClick )="handler($event)"`. |
| `clicked` | `MouseEvent \| void` | Fires from user/API interaction inside the control. Bind `( clicked )="handler($event)"`. |

### Example

```html
<ck-add-button
  (ckClick)="onEvent($event)">
</ck-add-button>
```

```ts
onEvent(value: unknown): void {
  console.log(value);
}
```

---

## E. Patterns and validation

- This control is **not** a form CVA. Validation usually belongs on a sibling form control, or is not applicable.
- Medicare: **Not supported**.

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
<ck-add-button>
</ck-add-button>
```

### 2. Template-driven forms

_Not applicable for non-CVA controls._

### 3. Reactive forms

_Not a `ControlValueAccessor` — use inputs/outputs only (or the related service API)._

### 4. Common configuration

Set properties from the Inputs table (for example `label`, `hint`, `tooltip`, `disabled`, `placeholder` when present).

### 5. Validation and error handling

```html
<form [formGroup]="form">
  <!-- bind this control’s inputs; validate the related FormControl separately -->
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

- `--_accent`
- `--_bg`
- `--_on-accent`
- `--bs-spinner-border-width`
- `--bs-spinner-width`
- `--bs-spinner-height`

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

- **Forms:** Not a CVA.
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
2. Emits outputs / reacts to inputs as documented.
3. Disabled state blocks interaction when supported.
4. Invalid required value surfaces an error after touch (if validators apply).

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
