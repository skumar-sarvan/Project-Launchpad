# CoreKit conventions

Shared rules for every `@ck-core/ck-controls` field. Control pages link here instead of repeating the same text.

**Package version:** 22.3.3  
**Related:** [Wiki home](./wiki.md) · [Selection guide](./control-selection-guide.md) · [Services](./services.md)

---

## Forms and ControlValueAccessor

A **ControlValueAccessor (CVA)** is Angular’s bridge between a custom control and `FormControl` / `ngModel`.

- If a wiki page says **CVA: Yes**, use:
  - Reactive: `formControlName="x"` or `[formControl]="ctrl"`
  - Template-driven: `[(ngModel)]="value"` with a `name`
- If **CVA: No**, bind inputs/outputs only (or use a service such as `ToastService` / `CkDialogService`).

`CkControlsModule` imports `FormsModule` and `ReactiveFormsModule`.

### Typical reactive pattern

```ts
form = this.fb.group({
  email: ['', Validators.required],
});
```

```html
<form [formGroup]="form">
  <ck-input formControlName="email" type="email" label="Email" [required]="true"></ck-input>
</form>
```

---

## Common inputs

Many form controls share these concepts (names may vary slightly — always check the control page):

| Concept | Typical input | Notes |
|---|---|---|
| Label | `label`, `showCkLabel` | Visible field label |
| Help text | `hint` | Rendered via `ck-hint` |
| Tooltip | `tooltip`, `tooltip-placement` | Via `ck-info-tooltip` |
| Required | `required` | Often adds `Validators.required` **and** shows `*` |
| Disabled | `disabled` | Also updated by CVA `setDisabledState` |
| Read-only | `readonly` | When supported |
| Margin | `hasMargin` | Spacing under the field |
| Form link | `formControlName` | Helps resolve the bound control |

---

## Errors, hints, tooltips

| Selector | Role |
|---|---|
| [`ck-error`](./controls/ck-error.md) | Shows validation messages for an `AbstractControl` |
| [`ck-hint`](./controls/ck-hint.md) | Muted helper text |
| [`ck-info-tooltip`](./controls/ck-info-tooltip.md) | ⓘ icon — triggers `click hover focus` |

Many controls embed these automatically. You can also use them next to custom layouts.

`ck-error` supports `forceVisible` to show messages before the control is touched (verify on the control page).

---

## Validation patterns

Export bag: `CkValidators` (includes `Guid`, `TFN`, `ABN`, and `CkCommonValidators`).  
Deprecated misspelling kept for compatibility: `CKValidatiors`.

### Shared regex / helpers (`ck-common.validators.ts`)

| Name | Meaning |
|---|---|
| `CK_EMAIL_PATTERN` | Email used by `ck-input type="email"` |
| `CK_PHONE_PATTERN` | Digits, spaces, `+`, `-`, `()` for tel |
| `CK_PASSWORD_PATTERN` | Lower + upper + digit + special, length ≥ 8 |
| `isCkHttpUrl` / `ckNormalizeUrl` / `ckEnsureUrlScheme` | URL assist for `type="url"` |
| `CkCommonValidators.email` | `{ email: true }` |
| `CkCommonValidators.url` | `{ url: true }` |
| `CkCommonValidators.phone` | `{ phone: true }` |
| `CkCommonValidators.noWhitespace` | `{ whitespace: true }` |
| `CkCommonValidators.integer(allowNegative?)` | `{ integer: true }` |
| `CkCommonValidators.decimal(places?, allowNegative?)` | `{ decimal: … }` |
| `CkCommonValidators.fileType(accept)` / `fileSize(maxBytes)` | Upload helpers |

### Other validators

| Validator | Error shape | Notes |
|---|---|---|
| `ABN` | `{ invalidABN: true }` | 11-digit Australian Business Number check |
| `TFN` | `{ invalidTFN: true }` | Tax File Number weight check |
| `Guid` | `{ invalidRequired: true }` / `{ invalid: true }` | GUID format |
| `ckSlugValidator` | pattern-style slug errors | Used with `ck-slug-input` — **add it yourself** to the `FormControl` |

### Medicare

**Not supported** as a built-in CoreKit validator/control format.

### `CKType` enum (input types)

`text`, `number`, `email`, `password`, `date`, `time`, `url`, `tel`, `postcode`, `abn`, `tfn`, `radio` — see `ck-type.enum.ts`. Used heavily by `ck-input`.

---

## CSS theming

Primary theme file: `ck-theme.scss` (CSS variables on `:root`).

Also ship/use as needed:

- `ck-dropdown-global.scss`
- `ck-date-picker-global.scss`
- `ck-field-icon.scss`, `ck-typography.scss`, `ck-spacing.scss`

**Safe approach:** override variables in your app:

```scss
:root {
  --ck-control-border-color: #d0d5dd;
  --ck-control-border-radius: 8px;
  --ck-control-height: 44px;
  --ck-control-focus-border-color: #2563eb;
}
```

Do **not** edit files under `node_modules/@ck-core/ck-controls`.

On handsets / coarse pointers, theme may bump control font-size toward 16px to reduce iOS focus zoom (see `ck-theme.scss`).

---

## Accessibility

- Always provide a visible label when the control supports `label`.
- Prefer `ariaLabel` / `aria-label` when provided (buttons, side-nav).
- Keep focus rings; do not remove `:focus-visible` styles without a replacement.
- Tooltips work with keyboard focus on `ck-info-tooltip`.

---

## Breakpoints and devices

`ViewportService` + `CK_BREAKPOINT` / `CK_MEDIA`:

| Token | Width |
|---|---|
| mobile | &lt; 768 |
| tablet | 768–991 |
| desktop | ≥ 992 |
| handset | &lt; 992 |

Examples of device-aware UI in this library:

- `ck-side-nav` `layout="auto"` → drawer on handset, rail on desktop
- `ck-date-range` compact sheet on handset (`CK_MEDIA.handset`)

Details: [services.md](./services.md#viewportservice).

---

## Modules cheat sheet

| Need | Import |
|---|---|
| Most controls | `CkControlsModule.forRoot(config)` |
| Side navigation | `SideNavModule` **in addition** |
| Toasts | `<ck-toasts>` + `ToastService` |
| Dialogs | Prefer `CkDialogService` APIs |

Config shape (`CkControlsConfig`): `apiUrl`, `defaultImage.{profile,default}`, `projectName`, `apiAuthentication.{header,key}`.

---

## Common troubleshooting

| Problem | Fix |
|---|---|
| Unknown element | Import `CkControlsModule` / `SideNavModule` |
| Wrong selector | Use the **real** selector from the control page (e.g. `ck-multi-select-2`, `app-ck-radio`, `ck-date`) |
| No validation message | Touch the control, or use `ck-error` / `forceVisible` |
| Ugly / unthemed UI | Import `ck-theme` (+ dropdown/datepicker globals) |
| Peer dependency errors | Install Angular 22.3 peers, ng-bootstrap, bootstrap, moment/dayjs, `@ck-core/ck-auth` as required |

---

## Testing checklist (any form control)

1. Renders label.
2. CVA read/write (if applicable).
3. Required empty → invalid after touch.
4. Disabled blocks edits.
5. Error message appears for a known invalid value.
