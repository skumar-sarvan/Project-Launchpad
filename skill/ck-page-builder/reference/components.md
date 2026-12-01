# CoreKit components catalogue

**Package:** `@ck-core/ck-controls` 22.3.x. **Checked against:** the library source (branch `dev`, version 22.3.4), the maintainers' wiki, and two of our finished projects (a large admin app on 22.3.3 and a public website on 22.3.2).

Read this before writing any screen. Use the components listed here, with the inputs and outputs listed here, and **never invent an input, output, default or behaviour**. If something you need is not here, say so and ask, or use the plain Angular alternative the notes suggest.

## How to read an entry

| Part of an entry | What it tells you |
| --- | --- |
| **Class and file** | The class, where it lives in the library source, whether it is a form control, and how to import it |
| **Inputs and Outputs** | Every input and output in the source, with the real default |
| **Built-in validation** | What the component checks by itself, and what it does to validators you set in TypeScript |
| **Usage in our projects** | A real snippet from the admin app or the public website (names changed to "acme"), or "Not used in our reference projects" with an example from the library docs |
| **When to use / when not to use** | How to choose, and what to pick instead |
| **Gotchas seen in practice** | Quirks found in real code, with the file |
| **Unsure** | **UNSURE** means it could not be confirmed. **MISMATCH** means the source, the wiki and real usage disagree, and the entry says which is which |

## Things to know before you start

- **Required is on by default for most text controls.** `ck-input`, `ck-textarea`, `ck-multi-input`, `ck-typehead`, `ck-slug-input`, `ck-date` and `ck-select-time-picker` default to required. `ck-password`, `ck-checkbox`, `ck-toggle`, `ck-multi-select-2` and `ck-upload` do not. Set `[required]` on purpose every time.
- **`error-text` is not shown** by `ck-input` and the other controls. Do not rely on it for messages.
- **Some controls remove your own validators** (for example `Validators.required` on `ck-checkbox` and `ck-multi-select-2` unless the template also sets `[required]="true"`). Read the Built-in validation line of each control you use.
- **Some `ck-` tags in our projects are not CoreKit.** The "Things that look like CoreKit but are not" table in Part C lists them. Do not copy their behaviour.
- **Two components named in older material are project code**, not the library: `ck-modal-layout` (the admin app's own `ModalLayoutComponent`) and `ckAutofocus` (not declared in ck-controls 22.3.3, ck-grid 22.3.5 or ck-auth, nor in the admin app, so it does nothing: do not generate it).
- **Use `CkDialogService`** to open dialogs. Do not place a dialog tag in a template.
- **Some entries were checked only against 22.3.4.** Our projects run 22.3.2 and 22.3.3, so a behaviour seen only in them may be fixed in 22.3.4, and the entry says so.

## Contents

- ck-input: Single-line input
- ck-textarea: Multi-line text
- ck-password: Password field
- ck-checkbox: Checkbox
- app-ck-radio: Radio group
- ck-toggle: Switch
- ck-otp: One-time code boxes
- ck-slug-input: URL slug field
- ck-locked-field: Read-only locked value
- ck-multi-input (alias tag-input): Tag input
- ck-typehead: Typeahead with optional prefix
- ck-multi-select-2: Dropdown (single or multiple)
- ck-tree-select: Tree dropdown
- ck-tree-view: Tree node (internal)
- ck-search (alias toggle-search): Search box
- ck-upload: File upload
- [appInputMask]: Digit mask directive
- ck-date: Single date field
- ck-custom-datepicker: Month and year navigator (internal to ck-date)
- ck-date-range: Date range picker
- ck-time: Time of day (ngb-timepicker)
- ck-select-time-picker: Time dropdown with intervals and limits
- ck-dayPicker: Day-of-week toggle buttons
- ck-button: Button
- ck-add-button (alias add-button): Add button
- ck-toasts and ToastService: Toast messages
- ck-error: Validation message
- ck-hint: Help text under a field
- ck-info-tooltip: Info icon with tooltip
- ck-dialog: Alert dialog (info, success, warning, error)
- ck-dialog-frame: Shared dialog layout
- ck-confirm-dialog: Yes and no confirmation
- ck-delete-dialog: Delete confirmation
- ck-before-unload-dialog: Discard changes
- CkDialogService: Open dialogs from code
- cy-history: Created and modified stamp
- Setting the library up in an app
- ck-side-nav: Side navigation shell
- app-side-nav-item: Navigation item (recursive)
- NavItem, iconTypeEnum, nav helpers and NavService: Navigation model and service
- ck-modal-layout: NOT a library component (project code)
- [ckAutofocus]: attribute with no known implementation
- [ckGridResize]: grid package, not this library
- [ck-clickOutside]: Click outside directive
- [ckInlineSvg]: Inline SVG directive
- [appConvertToSvg]: Convert image to inline SVG
- [animateNumber]: Count-up number animation
- Pipes (standalone: false, in CkControlsModule, pipe/)
- DateService: Date and timezone helper
- CkDateTimeService and the ck-date-time helpers: Timezone-safe dates
- DateFormatService, CkDateUtils, DateHelper, NgbDateCustomParserFormatter, CkDateFormatEnum: date helper classes
- StorageService: Default file upload
- Upload config (CK_UPLOAD_CONFIG)
- SvgService: Safe SVG loading
- TagsService: Tags API helper
- ViewportService and CK_BREAKPOINT / CK_MEDIA: Breakpoints
- ckFormatErrorMessage: HTTP error to text
- Helpers: Shared helper service
- CkDialogService, ToastService, SavableFormComponent: dialogs, toasts, form base class
- Validators: ABN, TFN, Guid, CkValidators, CkCommonValidators
- Validation config (CK_VALIDATION_CONFIG) and managed validators
- Conventions in our projects
- Things that look like CoreKit but are not
- Unsure and mismatch summary for this part

# Part A: form controls

**Source note.** Every fact in this part comes from the CoreKit source on the `dev` branch (version 22.3.4), cross-checked against the maintainers' wiki and our two reference projects.

**Common facts for every control in this part**

- Every component is NgModule-declared (`standalone: false`) in `CkControlsModule` (`@ck-core/ck-controls`) and exported from it, except `ck-tree-view`, which is declared but NOT exported. Import `CkControlsModule` into the NgModule (or into a standalone component's `imports`) and call `CkControlsModule.forRoot(environment)` once at the root. The public website wraps the module in a local re-export (`CkFormModule`).
- Form controls bind with `formControlName` inside `[formGroup]`. Most also work with `[formControl]` and `[(ngModel)]` because they resolve the control through the `NgControl` fallback (`resolveCkFormControl`). `ck-multi-select-2`, `ck-tree-select` and `ck-typehead` are the exceptions (see their sections). Our admin app often uses `[(ngModel)]` or no form at all; both are valid.
- Error display: the control renders `ck-error` for the bound control. `ck-error` shows ONE message (highest priority first: required, minlength, maxlength, min, max, email, ...) once the control is touched. Most controls mark the control touched on the first keystroke, so errors can appear while the user is still typing.
- `ck-error` uses the field label in the message. A label of 20 or more characters is replaced by "This field" unless `limitLabelLength` is `false` (only some controls expose that input).
- Message text is changed globally with `provideCkValidationConfig({ messages: {...} })` (token `CK_VALIDATION_CONFIG`). The per-control `error-text` input is NOT rendered by any control in this part (see the `ck-input` section).
- `CkManagedValidators`: in 22.3.x most controls add their own validators to the bound `FormControl` and later replace only those, so validators you set in TypeScript are kept. Exceptions that remove or replace yours are called out per control (`ck-checkbox`, `ck-multi-select-2`).
- Default length limits come from `CK_VALIDATION_CONFIG.constraints`. The built-in (legacy) defaults are: email max 255, tel min 10 / max 13, postcode exactly 4, abn exactly 11, password min 8. Everything else has no limit unless you pass `[maxLength]` etc. or opt in with `provideCkValidationConfig({ constraints: CK_RECOMMENDED_FIELD_CONSTRAINTS })`.
- `tooltip-placement` type `CkTooltipPlacement` is `'top' | 'bottom' | 'start' | 'end'` everywhere it appears.

---

## `ck-input`: Single-line input
- **Class and file:** `CkInputComponent`, `src/lib/controls/ck-input/ck-input.component.ts`. Form control: yes (`ControlValueAccessor`). NgModule-declared (`standalone: false`), change detection `OnPush`. Import `CkControlsModule`.
- **What it is:** One text-like input whose behaviour and validators change with `type` (text, number, email, tel, url, postcode, abn, tfn, plain date/time, legacy radio group).
- **Inputs:**

Identity and text

| Input | Type | Default | Notes |
|---|---|---|---|
| `label` | `string` | `undefined` | Required in practice: the template reads `label` for the label, placeholder fallback and `aria-label`. Use `label=""` with `[showCkLabel]="false"` for a label-less field (both of our projects do this) |
| `type` | `string` | `undefined` | `text`, `number`, `email`, `tel`, `url`, `postcode`, `abn`, `tfn`, `radio`, `date`, `time`. Other native types (for example `search`) go to the default branch and render a native input with only required/min/max/length validators. `password` renders NO input (use `ck-password`) |
| `placeholder` | `any` (setter) | falls back to `label` | |
| `name` | `string` | generated | Used as the native `name` |
| `id` | `string` | `undefined` | Declared but not read; the template always uses a generated id |
| `class` | `string` | `undefined` | Declared but not read by the template. Put classes on the host element instead (both projects do) |
| `autocomplete` | `string` | `'off'` | Native autocomplete token |
| `focus` | `boolean` | `false` | Focuses the input after view init |
| `value` | `any` (setter) | `''` | Sets the displayed value directly; prefer the form control |
| `readonly` | `boolean` (setter) | `false` | |
| `disabled` | `any` (setter) | `false` | Disables the native input only. With reactive forms disable the control instead (`form.disable()`) |
| `capitalize` | `'none' \| 'capitalize' \| 'uppercase' \| 'lowercase'` (setter) | `'none'` | Changes the stored value, not just the display |
| `mask` | `string` | `undefined` | Passed to `[appInputMask]` (digit mask, see that section) |

Validation and limits

| Input | Type | Default | Notes |
|---|---|---|---|
| `required` | `boolean` (setter) | **`true`** | On by default. Draws the `*` and adds `Validators.required`. Write `[required]="false"` for optional fields |
| `minLength` | `number` (setter) | config by type | Camel-case. Not `minlength` |
| `maxLength` | `number` (setter) | config by type | Also truncates typed text and sets the native `maxlength` |
| `min` / `max` | `number` (setter) | `undefined` | Applied as `Validators.min/max` for `number` and the default branch; also written to the native `min`/`max` attributes |
| `pattern` | `string` (setter) | `undefined` | Appended as `Validators.pattern` (ignored for `radio`) |
| `allowAlphabets` | `boolean` | `false` | `type="text"` only: pattern becomes letters and spaces (`^[A-Za-z ]*$`) |
| `allowDecimal` | `boolean` (setter) | `false` | `type="number"`: allows one `.`; input becomes `text` with `inputmode="decimal"` |
| `decimalPlaces` | `number` | `2` | Maximum decimals when `allowDecimal` |
| `constraintProfile` | `CkFieldKind` | `undefined` | Picks default limits from `CK_VALIDATION_CONFIG` (`'name'`, `'text'`, `'url'`, ...) |
| `urlAssist` | `boolean` (`booleanAttribute`) | `true` | `type="url"` only. On: adds `https://` while typing, tidies on blur, validates as http(s) URL. Set `urlAssist="false"` for free text such as `{site_url}` or `mailto:` |
| `limitLabelLength` | `boolean` | `true` | Passed to `ck-error` |

Appearance

| Input | Type | Default | Notes |
|---|---|---|---|
| `hasMargin` | `boolean` | `true` | `false` adds `fg-no-margin` |
| `showCkLabel` | `boolean` | `true` | `false` hides the visible label (the `aria-label` is kept) |
| `hint` | `string` | `undefined` | Muted help text under the field (via `ck-hint`) |
| `tooltip` | `string` | `undefined` | Info icon beside the label |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `prefixIcon` / `suffixIcon` | `string` | `undefined` | Icon class (for example `bi bi-search`) in a start/end addon |
| `inputGroupPrefix` | `any` (setter) | `undefined` | Text addon before the input. Visual only; the form value is unchanged |
| `inputGroupSuffix` | `any` (setter) | `undefined` | Text addon after the input. Visual only |
| `prefixLabel` | `string` (setter) | `undefined` | Older name for an end text addon |
| `prefix` / `suffix` | `string` | `undefined` | LEGACY: the symbol is written INTO the form value (`"$ 12"`). Ignored when a visual addon of the same side is set. Prefer `inputGroupPrefix`/`inputGroupSuffix` |
| `error-text` | `string` | computed (`"Please enter a valid <label>."`) | Not rendered (see Gotchas) |
| `id-field` / `text-field` | `string` | `'id'` / `'name'` | Declared but not read |

Legacy radio mode (`type="radio"`)

| Input | Type | Default | Notes |
|---|---|---|---|
| `radioValue` | `any[]` (setter) | `[]` | The list of option strings |
| `makeFirstSelected` | `any` (setter) | `true` | Selects and emits the first option after init |

Content projection: `[ckPrefix]` and `[ckSuffix]` slots exist inside the addons, but the addon wrapper only renders when `inputGroupPrefix`/`prefixIcon` (start) or `inputGroupSuffix`/`prefixLabel`/`suffixIcon` (end) is also set.

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `blur` | `true` | Native input blur. Declared `@Output() private blur`; the binding `(blur)` works at runtime (the admin app uses it 7 times) |
| `radioSelected` | the chosen option | `type="radio"` only: option clicked, or first option auto-selected |

There is no `change`/`valueChange` output. Use `control.valueChanges` or `(ngModelChange)`.

- **Built-in validation:** `AddValidator()` builds validators from `type` and applies them to the bound control through `CkManagedValidators` (yours are kept; if your control already holds the very same function reference, for example `Validators.required`, CoreKit does not add a second copy).

| `type` | What is added | Limits |
|---|---|---|
| none / `text` | `required` (if required), `minLength`/`maxLength` only if set, pattern (letters and spaces when `allowAlphabets`, else match-anything) | none by default |
| `number` | `required`, `minLength`/`maxLength` (digit count), pattern `^\d+$` (or decimal pattern), `Validators.max`, `Validators.min` | min/max only if set |
| `email` | `required`, `maxLength`, email regex; `minLength` only if configured | max 255 |
| `tel` | `required`, min/max length, pattern `^[\d\s+\-()]+$` | min 10, max 13 (explicit inputs win) |
| `postcode` | `required`, exactly 4 chars, digits only; the field becomes number-like | 4 |
| `abn` | `required`, exactly 11 chars, ABN checksum (`invalidABN`) | 11, not overridable per field |
| `tfn` | `required`, TFN checksum (`invalidTFN`); no length cap | none |
| `url` | `required`, `CkCommonValidators.url` (when `urlAssist`), min/max length only if configured | none |
| `radio` | `required` only | none |
| other (`date`, `time`, `search`, ...) | `required`, min/max length only if configured, `min`/`max` | none |

Messages: `required` "{label} is required"; `email`/`pattern` on an email field "Please enter valid email address"; `tel` pattern "Please enter a valid phone number"; `url` "Please enter a valid web address, e.g. https://example.com"; `minlength`/`maxlength` "{label} should contain at least/should not exceed {length} characters (currently {actual})"; `invalidABN` "Invalid ABN number"; `invalidTFN` "Invalid Tax file number". Errors show once the control is touched, and the control is touched on the first keystroke.

Keyboard filtering (not validation): a leading space is blocked; `tel` allows only digits, space and `+ - ( )`; `number` allows only digits (and one `.` with `allowDecimal`); the value is trimmed on blur (URL tidied for assisted `url`).

- **Usage in our projects:**

Admin app, required field in a reactive page form:
```html
<ck-input label="Brand Name" formControlName="name" [required]="true"
    class="field-input" [hasMargin]="false" [focus]="nameInputFocus"
    placeholder="e.g. Acme, Widgets, or Gadgets"></ck-input>
```
```ts
this.form = this.fb.group({
    name: ['', Validators.required],
    brandUrl: [''],   // validated by <ck-input type="url"> (CoreKit url check)
});
```
Admin app, label-less search box, template-driven:
```html
<ck-input label="" class="field-input" [(ngModel)]="catSearch"
    [ngModelOptions]="{ standalone: true }" [required]="false" [hasMargin]="false"
    placeholder="Search categories…" autocomplete="off"></ck-input>
```
Public website, labelled email with static error text (note the `error-text` caveat in Gotchas):
```html
<ck-input class="cr-field" type="email" label="Email Address"
    placeholder="jo@example.com" autocomplete="email"
    formControlName="emailAddress" [required]="true" [maxLength]="120"
    [showCkLabel]="true" [hasMargin]="false"></ck-input>
```
```ts
emailAddress: ['', [Validators.required, Validators.email, Validators.maxLength(120)]],
```
Public website, placeholder-only field:
```html
<ck-input class="contact-form__field" type="email" name="email" label=""
    placeholder="Email" autocomplete="email" formControlName="email"
    [showCkLabel]="false" [hasMargin]="false"></ck-input>
```

- **When to use / when not to use:**
  - Use for any single-line text-like field: names, email, phone, postcode, ABN, TFN, URL, quantity, price, search boxes. It gives per-type keyboard filtering and the matching validators for free.
  - Always decide `[required]` explicitly. The default is `true`, which adds `Validators.required` to the control even when your TypeScript has none (the website's checkout code has a comment working around exactly this). Both projects write `[required]="false"` on most fields because layouts use their own spacing and optional fields.
  - Do not use for passwords (`ck-password`), multi-line text (`ck-textarea`), real date pickers (`ck-date`, `ck-date-range`), single true/false (`ck-checkbox`, `ck-toggle`), or a fixed set of options (`app-ck-radio`; the `type="radio"` mode is legacy).
  - Do not use `ck-input` for numeric money fields that need a thousands separator or negative numbers: `number` accepts non-negative digits only (with an optional decimal part).
  - For a read-only value that is not part of the form use `ck-locked-field`. For a read-only value that stays in the form use `[readonly]="true"` on `ck-input`.
  - Masks are digit-only (see `[appInputMask]`). For letters in a pattern use `pattern` plus your own validation.
  - To change messages use `provideCkValidationConfig`. For a one-off message write your own `<small>` under the field (the admin app does this with `errorFor('x')`).
  - Disable a reactive control with the form (`form.disable()`), not `[disabled]`, which only disables the native element.
- **Gotchas seen in practice:**
  - `error-text` is not shown by `ck-input` (computed, then never passed to `ck-error`). The public website uses it on many fields (`src/app/shared/components/customer-request-form/customer-request-form.component.html`, `src/app/pages/checkout/checkout.component.html`), so those messages never appear and the generic CoreKit message is shown instead.
  - `[required]="false"` appears on 155 of 174 admin uses (`src/app/**`). It is a real default of `true`, not habit.
  - `src/app/edm/helpers/ck-compat.ts` (admin) patches `CkInputComponent.prototype.writeValue` and `syncViewValue` at runtime to push the value into the native element and strip `_inputGroupPrefix`. Cause unknown. Do not copy this patch into new code.
  - `maxLength` and `minLength` are camel-case on `ck-input` but `minlength`/`maxlength` (lower case) on `ck-password` and `app-ck-radio` (website `ck-password` usage).
  - Postcode written as `type="number"` with `[maxLength]="4"` (website checkout): `type="postcode"` already enforces exactly 4 digits; the number-plus-maxLength form relies on CoreKit truncation, not the native attribute.
  - Website `forgot-password` and `login` use `type="text"` for an email, which skips the email validator and the email keyboard.
  - `src/ck-controls.scss` and `media-browser-modal.component.scss` (admin): the visible border and background live on `.ck-input-affix`, not on the `<input>`, so custom frames must neutralise `.ck-input-affix` and `.form-group`.
  - Wrapping `ck-input` inside another `<label>` (website `set-password.component.html`) gives two nested labels.
  - Source quirk: `AddValidator` runs once the control is resolved in `ngOnInit`. `type` is read there, so a `type` bound dynamically after init does not re-select validators.
- **Unsure:**
  - MISMATCH: wiki/source say `error-text` is not rendered; the website treats it as the visible error text (usage record, `ck-input` Usage 1 and 3). Source and wiki agree; the website's assumption is wrong.
  - UNSURE: whether 22.3.2 (website) already used `CkManagedValidators`. In older builds `AddValidator` called `setValidators` and replaced TypeScript validators.
  - UNSURE: `[type]="ckInputType(field)"` (dynamic type, website CMS form) works only if the value is set before `ngOnInit`.

---

## `ck-textarea`: Multi-line text
- **Class and file:** `CkTextareaComponent`, `src/lib/controls/ck-textarea/ck-textarea.component.ts`. Form control: yes. NgModule-declared, change detection `Eager`. Import `CkControlsModule`.
- **What it is:** A multi-line text field with label, required mark, optional character counter and length validation.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `label` | `string` | `undefined` | Visible label (also `aria-label` and placeholder fallback) |
| `placeholder` | `string` | falls back to `label` | |
| `formControlName` | `any` | `undefined` | |
| `name` / `id` | `string` | generated | |
| `rows` | `number` | `4` | |
| `hint` | `string` | `undefined` | Muted help text under the field |
| `tooltip` | `string` | `undefined` | Info icon beside the label |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `hasMargin` | `boolean` | `true` | |
| `showCkLabel` | `boolean` | `true` | |
| `readonly` | `boolean` | `false` | |
| `limitLabelLength` | `boolean` | `true` | Passed to `ck-error` |
| `error-text` | `string` | `undefined` | Declared, not rendered |
| `required` | `boolean` (setter) | **`true`** | Draws `*` and adds `Validators.required` |
| `disabled` | `any` (setter) | `false` | `true` also calls `control.disable()`; setting it back to false re-enables the control |
| `maxLength` | `number` (setter) | config `textarea` (none) | Truncates typed text and adds `Validators.maxLength` |
| `minLength` | `number` (setter) | config `textarea` (none) | |
| `capitalize` | `'none' \| 'capitalize' \| 'uppercase' \| 'lowercase'` (setter) | `'none'` | Changes the stored value |
| `showCharCount` | `boolean` | `false` | "count / max". Needs a max length |
| `showRemainingCount` | `boolean` | `false` | "N characters remaining". Needs a max length |

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `blur` | `true` | Textarea blur (declared `private`, still bindable) |

- **Built-in validation:** Adds `Validators.required` (default on), `minLength` and `maxLength` (only when set by input or config) through `CkManagedValidators`; yours are kept. No pattern, min or max. Messages: required "{label} is required"; maxlength/minlength with `{length}` and `{actual}`. Shown once touched. A first-character space is dropped; text over the max is truncated; the value is trimmed on blur.
- **Usage in our projects:** Admin app (the website uses its own local `ck-textarea`, not this one):
```html
<ck-textarea formControlName="excerpt" label="Excerpt / Summary" [rows]="3"
    [required]="false" [hasMargin]="false" [maxLength]="EXCERPT_MAX"
    [showCharCount]="true" placeholder="Excerpt / Summary"></ck-textarea>
```
Code box variant: `class="settings-code" [rows]="6" formControlName="headScripts" label="Head scripts"` (admin settings page).
- **When to use / when not to use:**
  - Use for notes, descriptions, comments and address blocks.
  - Pair `[maxLength]` with `[showCharCount]` when the database column has a limit (the admin app does).
  - As with `ck-input`, `required` defaults to `true`; write `[required]="false"` for optional notes (admin: 15 of 16 uses).
  - No rich text (the admin app uses `ck-editor` from `@ck-core/ck-editor`), no auto-grow, no `pattern`/min/max, no `change` output. Use `control.valueChanges`.
  - Patterns (email, URL) are not built in; add `Validators.pattern` to the control yourself.
- **Gotchas seen in practice:**
  - The public website does NOT use the library textarea. `src/app/shared/ck/ck-textarea/ck-textarea.component.ts` is a local SSR-safe copy (comment: "ck-controls has no ck-textarea", written when the project was on 22.3.2). Its inputs (`errorText`, `autocomplete`, `[id]`) do not exist on the library control. Do not copy its behaviour (it reports every error as "required").
  - Admin dynamic form fields bind `[(ngModel)]` on `ck-textarea` outside a form group (5 uses). That works because the control has no `NgControl` problem, but no validators are attached.
  - `error-text` is not rendered.
- **Unsure:** UNSURE: whether 22.3.2 shipped `ck-textarea` (website author believed not). The wiki and `origin/dev` source have it at 22.3.3/22.3.4.

---

## `ck-password`: Password field
- **Class and file:** `CkPasswordComponent`, `src/lib/controls/ck-password/ck-password.component.ts`. Form control: yes. NgModule-declared, change detection `Eager`. Import `CkControlsModule`.
- **What it is:** A password input with a show/hide eye, optional rules checklist or strength meter, and confirm-password matching.
- **Inputs:**

Behaviour presets

| Input | Type | Default | Notes |
|---|---|---|---|
| `mode` | `'new' \| 'confirm' \| 'current'` | `undefined` | `new`: rules checklist on by default. `confirm`: live match status, no strength rules. `current`: sign-in field, required (and max length) only. Explicit inputs still override |
| `confirmFor` | `AbstractControl \| string \| null` | `undefined` | Makes this a confirm field for another control; a string is a sibling control name in the same group. Shorthand for `compareControl` plus `mustMatch` |
| `compareControl` | `AbstractControl` | `undefined` | Older way to compare with another control |
| `mustMatch` | `boolean` | `false` | With `compareControl`: `true` = must equal, `false` = must differ |
| `customErrorText` | `string` | `undefined` | Message for a mismatch (default "Password and Confirm Password must be same") |

Validation and limits

| Input | Type | Default | Notes |
|---|---|---|---|
| `required` | `boolean \| string` (setter) | `false` | Optional by default (unlike `ck-input`) |
| `minlength` | `number` (setter) | config `password` min, else `8` | Lower case. Also drives the "At least N characters" rule text |
| `maxlength` | `number` (setter) | config `password` max (none) | Lower case. Truncates typed text |
| `pattern` | `RegExp` (setter) | `/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9]).{8,}$/` | Replaces the default strength rule |
| `pattern-error-text` | `string` | "Password must contain at least 8 characters, one uppercase letter, one lowercase letter, one number, and one special character." | Tooltip on the info icon when a pattern error shows and the checklist is off |
| `min` / `max` | `number` (setter) | `undefined` | Stored, not used |
| `error-text` | `string` | `undefined` | Declared, not rendered |

Rules display

| Input | Type | Default | Notes |
|---|---|---|---|
| `showRules` | `boolean` | `undefined` (true when `mode="new"`) | Live checklist. Never on confirm or `current` fields |
| `showRulesAlways` | `boolean` | `false` | Show rules/meter even when empty |
| `hideRulesWhenMet` | `boolean` | `false` | Hide checklist/meter once every rule is met |
| `showMeter` | `boolean` (setter) | `false` | Strength bar. Takes priority over the checklist |

Appearance

| Input | Type | Default | Notes |
|---|---|---|---|
| `label` | `string` | `undefined` | |
| `placeholder` | `any` (setter) | falls back to `label` | |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `showCkLabel` | `boolean` | `true` | |
| `hasMargin` | `boolean` | `true` | |
| `autocomplete` | `string` | `'true'` | Set `current-password` or `new-password` explicitly |
| `focus` | `boolean` | `false` | |
| `disabled` | `boolean \| string` (setter) | `false` | |
| `eyeShowUrl` / `eyeHideUrl` | `string` | `undefined` | Custom icon image URLs |
| `value` | `any` (setter) | `''` | |
| `formControlName` | `any` | `undefined` | |
| `id`, `name`, `class`, `id-field`, `text-field` | various | | Declared, not read by the template |

Deprecated no-ops (documented as "has no effect"): `meterTemplate`, `suggestionTemplate`, `customClass`, `compareDefaultValue`, `showSuggestions`, `reminder`.

- **Outputs:** None.
- **Built-in validation:** `AddValidator()` (via `CkManagedValidators`, `onlySelf`):

| Validator | When |
|---|---|
| `required` | `required` is true |
| `minLength(n)` | field is not confirm, not `mode="current"`, no compare target. `n` = `minlength` input, else config, else 8 |
| `maxLength(n)` | a max is set (also on confirm and current fields) |
| `pattern` | same condition as `minLength` (default strong pattern, or your `pattern`) |
| match validator | `confirmFor`, `compareControl` or `mode="confirm"`. Empty confirm while the target has a value gives "Please re-enter your password"; otherwise a mismatch gives `mustMatch` with `customErrorText` or the default text |

The confirm control re-validates whenever the target's value changes. Errors show once touched. With the checklist on, only required/mustMatch/maxlength/email errors are shown (the checklist explains the rest). Pattern errors on a field without the checklist show "{label} does not meet the requirements" plus an info icon with `pattern-error-text`.

- **Usage in our projects:** Public website (admin app does not use `ck-password`). Sign-in:
```html
<ck-password class="login-form__field" label="Password" placeholder="Password"
    autocomplete="current-password" formControlName="password"
    [required]="true" [minlength]="8" [maxlength]="128"
    [showMeter]="false"></ck-password>
```
```ts
password: ['', [Validators.required, Validators.minLength(PASSWORD_MIN_LENGTH), Validators.maxLength(PASSWORD_MAX_LENGTH)]],
```
Confirm password with the built-in match:
```html
<ck-password label="Confirm" placeholder="Confirm new password"
    autocomplete="new-password" formControlName="confirmPassword"
    [required]="true" [mustMatch]="true"
    [compareControl]="form.controls.newPassword"
    customErrorText="Passwords do not match."></ck-password>
```
New password with strength meter: `[minlength]="passwordMinLength" [maxlength]="passwordMaxLength" [showMeter]="true" [pattern-error-text]="passwordPatternErrorText"`. Current password in the account page: `[pattern]="currentPasswordPattern"` where the pattern is `/^.+$/`.
- **When to use / when not to use:**
  - Use for every password field: sign-in (`mode="current"` in 22.3.4), choose a password (`mode="new"`), confirm (`confirmFor="newPassword"` or `mode="confirm"`).
  - Do not use `ck-input type="password"` (it renders no input). Do not use for PINs or SMS codes (`ck-otp`).
  - For a sign-in field you must switch the strength rule off. The default pattern would reject older passwords. In 22.3.4 use `mode="current"`. In 22.3.2 (the website) the workaround is `[pattern]="/^.+$/"`; keep `[required]="true"` and a max length.
  - To allow shorter passwords you must change BOTH `[minlength]` and `[pattern]`. The default pattern hard-codes `.{8,}`, so lowering `minlength` alone still fails the pattern.
  - Choose one confirm-password strategy per form: the built-in match (`confirmFor` / `compareControl` + `mustMatch`) or a group-level validator. Do not mix them (the website does in `password-reset` and `set-password`).
  - Prefer `showRules` (checklist) for new passwords. `showMeter` hides the checklist when both are set.
- **Gotchas seen in practice:**
  - `[showSuggestions]="false"` is set on all 9 website uses; it is a deprecated no-op in 22.3.4. Do not write it.
  - `[minlength]`/`[maxlength]` are lower case here but camel-case on `ck-input`.
  - Website `login-form` sets `[minlength]="8"` on the sign-in field, which can lock out older, shorter passwords (a design choice, not a CoreKit rule).
  - `autocomplete` defaults to the string `'true'`, which is not a valid autofill token. Always set it.
  - `type="password"` on `ck-input` does not work; the eye toggle only exists on `ck-password`.
- **Unsure:** UNSURE: the website was on 22.3.2 and uses none of `mode`, `confirmFor`, `showRules`. They exist in `origin/dev` (22.3.4) and the 22.3.3 wiki. Check the installed version before using `mode` in a 22.3.2 project.

---

## `ck-checkbox`: Checkbox
- **Class and file:** `CkCheckboxComponent`, `src/lib/controls/ck-checkbox/ck-checkbox.component.ts`. Form control: yes (value is a boolean). NgModule-declared, change detection `Eager`. Import `CkControlsModule`.
- **What it is:** One custom-styled boolean checkbox with label, optional top label and an optional clickable inline text.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `label` | `string` | `''` | Text beside the box |
| `topLabel` | `string` | `''` | Non-clickable title above the box |
| `clickText` | `string` | `''` | Inline highlighted text that emits `ckClick` (for "I agree to the **Terms**") |
| `isChecked` | `boolean` (setter) | `false` | Controlled value when used without a form |
| `required` | `boolean \| string` (setter) | `false` | Draws `*` and adds `Validators.requiredTrue` |
| `disabled` | `boolean \| string` (setter) | `false` | |
| `readOnly` | `boolean \| string` (setter) | `false` | Capital O. Blocks toggling; the box is not natively disabled |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `focus` | `boolean` | `false` | Sets `autofocus` |
| `hasMargin` | `boolean` | `true` | |
| `error-text` | `string` | `'Please check this box'` | Only used as the last fallback for the error label (`topLabel \|\| label \|\| errorText`) |
| `formControlName` | `string \| number \| null` | `null` | |

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `checkedChange` | `boolean` | The user toggles the box (mouse or Enter/Space) |
| `ckClick` | `MouseEvent` | The `clickText` is clicked (not when disabled) |

- **Built-in validation:** When `required` is true it adds `Validators.requiredTrue` (message "{label} is required"). On every apply it first calls `removeValidators(Validators.requiredTrue)`, so it REMOVES a `Validators.requiredTrue` you set in TypeScript unless `[required]="true"` is also set. No other validation. Error shows when the control has errors and is touched.
- **Usage in our projects:** Admin app, value-bound without a form control (permission grid):
```html
<ck-checkbox class="perm-check" label="" [isChecked]="!!ctrl.get('view')?.value"
    [disabled]="!canEdit || !!ctrl.get('hide')?.value" [required]="false"
    [hasMargin]="false" (checkedChange)="toggle(i, 'view')"></ck-checkbox>
```
Public website, reactive form:
```html
<ck-checkbox class="login-form__remember" formControlName="rememberMe"
    label="Remember me" [hasMargin]="false" [required]="false"></ck-checkbox>
```
```ts
rememberMe: new FormControl<boolean>(false)   // no validator
```
Consent variant: `[required]="true"` with a dynamic `[label]` and `formControlName` (website `cms-form-renderer.component.html`).
- **When to use / when not to use:**
  - Use for consent, agree and flag fields: one boolean per control. Use the `clickText` + `(ckClick)` pair for terms links.
  - For a consent that must be ticked, set `[required]="true"` (and optionally `Validators.requiredTrue` in TypeScript). Never rely on `Validators.requiredTrue` alone: the component strips it.
  - Outside a form use `[isChecked]` + `(checkedChange)`; the handler receives the new boolean. The admin app writes the form value in its own `toggle()` method.
  - Do not use for On/Off settings with labels (`ck-toggle`), for pick-one (`app-ck-radio`), or for a group bound to an array (no such control; use several checkboxes or `ck-multi-select-2`). No indeterminate state.
  - Row checkboxes with `label=""` have no accessible name (website `data-table.component.html`). Add an `aria-label` on the host or a visible label.
- **Gotchas seen in practice:**
  - `[required]="false"` is written on every use in both projects. Default is `false`, so it is redundant here (it matters on `ck-input`).
  - Admin binds by `[isChecked]` and `(checkedChange)` everywhere (20 of 20), never by `formControlName`.
  - `readOnly` has a capital O; `readonly` is not an input.
- **Unsure:** None found.

---

## `app-ck-radio`: Radio group
- **Class and file:** `CkRadioComponent`, `src/lib/controls/ck-radio/ck-radio.component.ts`. Form control: yes. NgModule-declared, change detection `Eager`. Import `CkControlsModule` (the selector prefix is `app-`, but the component is a library component).
- **What it is:** A group of radio buttons built from an array of option objects.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `data` | `any[]` (setter) | `[]` | Option objects. Ignored if falsy |
| `id-field` | `string` | `'id'` | Property holding the stored value |
| `text-field` | `string` | `'name'` | Property shown as the label |
| `label` | `string` | `undefined` | |
| `showCkLabel` | `boolean` | `true` | |
| `required` | `boolean \| string` (setter) | `true` for the marker | The `*` shows by default. A validator is added ONLY when `required` is bound explicitly to `true` |
| `disabled` | `any` (setter) | `false` | |
| `value` | `any` (setter) | `undefined` | |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `formControlName` | `any` | `undefined` | |
| `focus` | `boolean` | `false` | |
| `error-text` | `string` | `undefined` | Declared, not rendered |
| `class`, `name`, `id`, `placeholder`, `pattern`, `min`, `max`, `minlength`, `maxlength` | various | | Declared, not used |

There is no `hasMargin` input.

- **Outputs:** None.
- **Built-in validation:** With `[required]="true"` it adds `Validators.required` (via `CkManagedValidators`, no event). `[required]="false"` removes the marker and its own validator. Without a bound `required`, the `*` is shown but NO validator is added. Message "{label} is required", shown once touched (`ck-error` is always in the template). No min/max/pattern.
- **Usage in our projects:** Not used in our reference projects. From the library docs (wiki `app-ck-radio.md`):
```ts
readonly delivery = [
  { id: 'pickup', name: 'Pickup' },
  { id: 'courier', name: 'Courier' },
];
form = this.fb.group({ delivery: ['pickup'] });
```
```html
<form [formGroup]="form">
  <app-ck-radio formControlName="delivery" label="Delivery method"
                [data]="delivery" id-field="id" text-field="name"
                [required]="true" hint="Courier adds 1-2 days"></app-ck-radio>
</form>
```
- **When to use / when not to use:**
  - Use to choose exactly one of 2 to 6 options that should all stay visible.
  - Options must be objects. For plain strings wrap them (`{ id: 'a', name: 'A' }`) or use the legacy `ck-input type="radio"`.
  - The written value is ALWAYS a trimmed string (`String(item[idField]).trim()`), so numeric or boolean ids come back as strings. Convert before sending to an API, or use `ck-multi-select-2` (single mode) which keeps the id type.
  - Many options: `ck-multi-select-2`. Yes/No: `ck-toggle` or `ck-checkbox`.
  - To block submit on an unselected group set `[required]="true"` explicitly and call `markAllAsTouched()` on submit. The default asterisk alone does nothing.
- **Gotchas seen in practice:** None in our projects (unused). Source: the asterisk appears by default even though nothing is validated; an empty `data` array renders no options and no loading state.
  - **Unstyled in 22.3.4 (found by building a page and looking at it).** The component's own stylesheet is empty. Its template renders `<ul class="col-sm-12 dflex radiobtn">` with `<li class="form-group">` items, and no stylesheet in the library defines `.radiobtn` or `.dflex` (the library's `.radioBtn` rule is scoped to `ck-input`, and has a capital B). The result is a bulleted vertical list with default radio buttons. A page that uses `app-ck-radio` should add, in its own stylesheet, a rule for the group (for example `.radiobtn { display: flex; flex-wrap: wrap; gap: 1rem; margin: 0; padding: 0; list-style: none; }`), and check it in the preview.
- **Unsure:** None found.

---

## `ck-toggle`: Switch
- **Class and file:** `CkToggleComponent`, `src/lib/controls/ck-toggle/ck-toggle.component.ts`. Form control: yes (boolean, or the `on`/`off` strings when `emitLabelValue`). NgModule-declared, change detection `Eager`. Import `CkControlsModule`.
- **What it is:** An on/off switch with optional side labels (default "No" and "Yes"), label and border.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `label` | `string` | `''` | Text beside the switch. Rendered as HTML (`innerHTML`) |
| `topLabel` | `string` | `''` | Title above the switch |
| `on` | `string` (setter) | `'Yes'` | Text for the on state (ignored if empty) |
| `off` | `string` (setter) | `'No'` | Text for the off state |
| `emitLabelValue` | `boolean` | `false` | Writes/reads the `on`/`off` strings instead of true/false |
| `showSideLabels` | `boolean` | `true` | `false` hides the side texts |
| `hasBorder` | `boolean` | `false` | |
| `hasMargin` | `boolean` | `true` | |
| `required` | `boolean \| string` (setter) | `false` | Draws `*`; adds a validator that passes only when on |
| `disabled` | `boolean \| string` (setter) | `false` | |
| `class` | `string` | `''` | Applied to the inner `.form-group` |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `error-text` | `string` | `''` | Only a fallback label for the error message |
| `formControlName` | `any` | `undefined` | |

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `onToggleChange` | `boolean` (or `string` with `emitLabelValue`) | User toggles (click, label click, Enter/Space) |

There is no `readonly`; use `disabled`.

- **Built-in validation:** With `required` true, adds its own validator (error key `required`): valid only when the value is `true` (or equals `on` with `emitLabelValue`). Removed when `required` becomes false; only that validator is touched. Error shown once touched; the label is `topLabel || label || errorText || 'This field'`.
- **Usage in our projects:** Admin app (not used on the website). Reactive, label above:
```html
<ck-toggle id="cmsNoIndex" topLabel="No Index" [tooltip]="seoTooltips.noIndex"
    formControlName="noIndex" [required]="false" [hasMargin]="false"></ck-toggle>
```
Standalone ngModel switch with a change handler:
```html
<ck-toggle class="cms-status-card__switch" id="cmsPublished"
    [ngModel]="statusValue === 'published'" [ngModelOptions]="{ standalone: true }"
    [required]="false" [hasMargin]="false" (click)="$event.stopPropagation()"
    (onToggleChange)="onPublishedToggle($event)"></ck-toggle>
```
- **When to use / when not to use:**
  - Use for binary settings: Active/Inactive, Yes/No, publish flags, SEO flags.
  - Do not use for consent text with a link (`ck-checkbox` with `clickText`), more than two options (`app-ck-radio`), or read-only display.
  - Do not set `[required]="true"` unless the switch must be on to submit (it means "must be true", not "must be answered").
  - Pick one change mechanism per form: `(onToggleChange)` or `control.valueChanges`/`(ngModelChange)`. The admin app mixes both across files.
- **Gotchas seen in practice:**
  - `src/ck-controls.scss` (admin) overrides `ck-toggle` layout globally with `!important` (`display: inline-flex`, fixed height, margins) because the packaged selectors left the knob misaligned.
  - `id` is passed on most admin uses but is not an input; it falls through as a native attribute on the host.
  - `[required]="false"` is redundant (default is false).
- **Unsure:** UNSURE: whether `[ngModel]` plus `(onToggleChange)` fires the handler once or twice per click (admin usage record could not confirm). In source `applyChecked` calls `onChange` and then emits once.

---

## `ck-otp`: One-time code boxes
- **Class and file:** `CkOtpComponent`, `src/lib/controls/ck-otp/ck-otp.component.ts` (config class in `Config.ts`, lower-case `config`, not exported from the package). Form control: yes (value is a string). NgModule-declared, change detection `Eager`. Import `CkControlsModule`.
- **What it is:** A row of single-character boxes for verification codes, with auto-advance, paste and SMS autofill.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `config` | `config` | `{ length: 4, allowNumbersOnly: true }` | See fields below. Pass an object literal |
| `length` | `number` (setter) | `4` | Box count (> 0). OVERRIDDEN by `config.length` in `ngOnInit`, and `config` defaults to length 4, so `[length]="6"` alone ends up as 4 |
| `label` | `string` | `''` | |
| `showCkLabel` | `boolean` | `true` | |
| `hasMargin` | `boolean` | `true` | |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `disableAutoFocus` | `boolean` | `false` | Also set by `config.disableAutoFocus` |
| `required` | `boolean \| string` (setter) | `false` | Adds required + minLength(length) |
| `disabled` | `boolean \| string` (setter) | `false` | |
| `formControlName` | `string \| number \| null` | `null` | |

`config` fields: `length` (required in the type), `allowNumbersOnly` (default digits only, `tel` keyboard), `isPasswordInput`, `letterCase` (`'Upper' \| 'Lower'`), `disableAutoFocus`, `placeholder`, `inputClass`, `containerClass`, `inputStyles`, `containerStyles`, deprecated `allowKeyCodes`.

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `onInputChange` | `string` | Every time the combined value changes |
| `blur` | `true` | A box loses focus |

There is no "complete" event. Compare `value.length` with the box count in `onInputChange`.

- **Built-in validation:** With `required` true: `Validators.required` and `Validators.minLength(length)` (a partly filled code is `minlength`-invalid) via `CkManagedValidators`. No pattern validator: digit-only is enforced by input filtering. Error label is `label || 'OTP'`; shown once touched.
- **Usage in our projects:** Not used in our reference projects. From the library docs (wiki `ck-otp.md`):
```html
<ck-otp formControlName="code" label="Verification code"
        [config]="{ length: 6, allowNumbersOnly: true }" [required]="true"
        (onInputChange)="onCode($event)"></ck-otp>
```
```ts
onCode(value: string) { if (value.length === 6) { this.verify(value); } }
```
- **When to use / when not to use:**
  - Use for SMS/email codes, PINs and MFA codes of a known length.
  - Set the length through `config.length`, not `[length]`.
  - Do not use for free-length text (`ck-input`) or passwords (`ck-password`). No resend timer, no auto-submit, no separators.
  - Auto-focus on the first box is on by default; set `disableAutoFocus` on pages where other fields come first.
- **Gotchas seen in practice:** None in our projects (unused). Source: `config` type is not exported, so type it with an object literal.
- **Unsure:** None found.

---

## `ck-slug-input`: URL slug field
- **Class and file:** `CkSlugInputComponent`, `src/lib/controls/ck-slug-input/ck-slug-input.component.ts` (helpers in `ck-slug.utils.ts`). Exists in the 22.3.x line (source branch `dev`). Form control: yes (string). NgModule-declared, change detection `Eager`. Import `CkControlsModule`; helpers `ckSlugify`, `ckSlugValidator`, `CK_SLUG_PATTERN` and type `CkSlugStatus` come from `@ck-core/ck-controls`.
- **What it is:** A slug field laid out as `[read-only prefix][input][Auto button]` with an availability line and an optional "view page" button.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | |
| `label` | `string` | `'URL Slug'` | |
| `showCkLabel` | `boolean` | `true` | |
| `prefix` | `string` | `''` | Read-only text before the input, for example the site URL plus path. Hidden when empty |
| `placeholder` | `string` | `''` | |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `id` / `name` | `string` | generated | |
| `hasMargin` | `boolean` | `true` | |
| `readonly` | `boolean` | `false` | Hides the Auto button as well |
| `required` | `boolean` (setter) | **`true`** | Adds `Validators.required` and `*` |
| `maxLength` | `number` (setter) | `undefined` | Adds `Validators.maxLength` |
| `disabled` | `any` (setter) | `false` | Also disables/enables the bound control |
| `viewUrl` | `string \| null` | `''` | The eye button opens it in a new tab. No URL, no button |
| `showView` | `boolean` | `true` | Needs a `viewUrl` too |
| `viewTitle` | `string` | `'View page'` | |
| `showAuto` | `boolean` | `false` | Shows the Auto button (hidden when disabled/readonly) |
| `autoLabel` | `string` | `'Auto'` | |
| `status` | `CkSlugStatus` (`'idle' \| 'checking' \| 'available' \| 'taken'`) | `'idle'` | Availability line; shown only when there is a value and status is not `idle`. `taken` turns the border red and hides other messages |
| `checkingMessage` | `string` | `'Checking availability…'` | |
| `availableMessage` | `string` | `'Slug is available'` | |
| `takenMessage` | `string \| null` | `'This slug is already taken. Please modify the slug.'` | Falls back to the default when empty |
| `normalizeOnBlur` | `boolean` | `false` | On blur run `ckSlugify`; otherwise only trim |
| `messages` | `CkValidationMessages` (setter) | `{ pattern: '{label} can only use lowercase letters, numbers and hyphens' }` | Merged over the slug defaults, keyed by error name |
| `error` | `string \| null` (setter) | not set | Takes over the validation line with your own text (`null`/`''` shows nothing). Hidden while `status` is `taken`. Prefer `messages` |
| `invalid` | `boolean \| null` | `null` | Forces the red border. Default: `taken`, or control invalid and touched/dirty |

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `auto` | `void` | Auto clicked (only when `showAuto` and not disabled/readonly). It never changes the value; regenerate in your handler |
| `blur` | `void` | The input blurs, after trimming/normalising |

- **Built-in validation:** Only `Validators.required` (default on) and `Validators.maxLength` (if set), through `CkManagedValidators`. The slug FORMAT is not validated automatically: add `ckSlugValidator` (or your own pattern) to the control. `ckSlugValidator` passes empty values, normalises with `ckSlugify` and tests `CK_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/`; the error key is `pattern`. Uniqueness is never checked; the parent runs the lookup and feeds `status`. Typing writes the raw value on every keystroke; trim/normalise happens on blur.
- **Usage in our projects:** Admin app (product form):
```html
<ck-slug-input formControlName="slug" label="URL Slug"
    [prefix]="websiteUrl + '/products/'" placeholder="Enter a unique url slug"
    [hasMargin]="false" [viewUrl]="publicSlugUrl" [showView]="isPersistedPublished"
    [showAuto]="canEdit" [status]="slugStatus" [takenMessage]="slugError"
    [invalid]="isFieldInvalid('slug')"
    (auto)="regenerateSlug()" (blur)="onSlugBlur()"></ck-slug-input>
```
```ts
slug: ['', [Validators.required, ProductFormComponent.slugFormatValidator]],

get slugStatus(): CkSlugStatus {
    if (this.slugChecking) return 'checking';
    if (this.slugExists) return 'taken';
    if (!this.slugUnchanged && this.form?.get('slug')?.valid) return 'available';
    return 'idle';
}
```
Uniqueness is a debounced (500 ms) API call whose result drives `status` and `takenMessage`.
- **When to use / when not to use:**
  - Use for page, product and category URL slugs where the site URL should be shown as a prefix and a title can regenerate the slug.
  - Add `ckSlugValidator` (or a pattern validator, as the admin app does) yourself. Add the uniqueness check in the parent and map it to `status`.
  - Use `normalizeOnBlur` to turn "Blue Tape 48mm" into `blue-tape-48mm` when the user leaves the field.
  - Do not use for any other text (`ck-input`). Do not expect live slugify while typing.
  - Optional slug: `[required]="false"`.
- **Gotchas seen in practice:**
  - Admin brand-create hides the slug UI and copies the slug from the name silently so a required empty slug does not block Save (comment in `src/app/brands/brand-create/brand-create.component.ts`).
  - Admin uses a custom `slugFormatValidator` instead of the exported `ckSlugValidator`. Prefer the exported one.
  - `required` defaults to `true`, as on `ck-input`.
- **Unsure:** UNSURE: the 22.3.3 admin app compiled against this control, so it exists in 22.3.3. Source here is 22.3.4; assume the same API.

---

## `ck-locked-field`: Read-only locked value
- **Class and file:** `CkLockedFieldComponent`, `src/lib/controls/ck-locked-field/ck-locked-field.component.ts`. EXISTS ONLY on `origin/dev`. Form control: NO (no `ControlValueAccessor`, no `formControlName`, no `ngModel`). NgModule-declared, change detection `Eager`. Import `CkControlsModule`.
- **What it is:** A read-only value styled like a `ck-input`, with an optional lock icon, for values users can see but not change here.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `label` | `string` | `''` | Hidden when empty |
| `required` | `boolean` | `false` | Draws `*` only; nothing is validated |
| `value` | `string \| number \| null \| undefined` | `''` | Text shown (trimmed). `0` shows `0` |
| `placeholder` | `string` | `'—'` | Shown when the value is empty |
| `valueTitle` | `string` | `undefined` | Hover text; defaults to the value |
| `showLock` | `boolean` | `true` | |
| `lockTitle` | `string` | `'Read only'` | Hover text for the lock icon |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `hasMargin` | `boolean` | `true` | |

- **Outputs:** None.
- **Built-in validation:** None. It does not read or write a `FormControl`; `required` is cosmetic.
- **Usage in our projects:** Admin app (product form):
```html
<ck-locked-field label="Product Name" [required]="true" [value]="displayName"
    [hasMargin]="false"></ck-locked-field>
```
Other uses add `lockTitle="Managed in <external system>"` and `[showLock]="false"`.
- **When to use / when not to use:**
  - Use for system-managed values shown next to editable fields (for example an item code managed in an accounting system).
  - It is NOT part of the form model: add the value to the submit payload yourself.
  - For a read-only value that must stay in the form use `ck-input [readonly]="true"`. For a disabled editable control use `form.disable()`.
  - Single line only; long text is cut off and shown in the hover title.
- **Gotchas seen in practice:** In the admin product form `[required]="true"` on `ck-locked-field` draws a star but never validates. Required-ness is enforced elsewhere (`src/app/product/product-form/product-form.component.html`).
- **Unsure:** None found.

---

## `ck-multi-input` (alias `tag-input`): Tag input
- **Class and file:** `MultiInputComponent`, `src/lib/controls/ck-multi-input/ck-multi-input.component.ts`. Form control: yes (value is an array of ids; single id or `null` when `multiple` is false). NgModule-declared, change detection `Eager`. Import `CkControlsModule`. It injects `TagsService` (HTTP) from the same module.
- **What it is:** A tag field where the user types text and presses Enter, Tab or a comma to add a tag, or picks from a suggestion list.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `string` | `undefined` | |
| `label` | `string` | `undefined` | |
| `placeholder` | `string` | `undefined` | Shown only while there are no tags |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `id` / `name` | `string` | generated | |
| `type` | `'text' \| 'email'` | `'text'` | `email`: tags must look like an email; the tag gets id `0` |
| `tagField` | `string` | `'name'` | Property shown on the tag |
| `idField` | `string` | `'id'` | Property emitted to the form |
| `tags` | `any[]` (setter) | `[]` | Pick-list of existing tags |
| `source` | `Observable<any[]>` | `undefined` | Alternative to `tags`; subscribed in `ngOnInit` |
| `TagType` | `number` (setter) | `undefined` | Tag category for `TagsService`. In `api` mode, setting it loads tags over HTTP when `tags` is empty |
| `isSearchSelect` | `boolean` | `false` | Shows a suggestion list filtered by the typed text |
| `allowCreate` | `boolean` | `true` | Allow tags that are not in the list |
| `createMode` | `'api' \| 'local'` | `'api'` | `api`: new tags are saved through `TagsService.SaveTags`. `local`: added in memory with id = text |
| `multiple` | `boolean \| string` (setter) | `true` | `false`: single tag; a new tag replaces the old one |
| `required` | `boolean` (setter) | **`true`** | Draws `*` and adds `Validators.required` |
| `disabled` / `isDisabled` | `boolean` | `false` | Two inputs with the same effect |
| `readonly` | `boolean` (setter) | `false` | Tags cannot be added or removed |
| `hasMargin` | `boolean` | `true` | |
| `showCkLabel` | `boolean` | `true` | |
| `limitLabelLength` | `boolean` | `true` | |
| `errorCheck` | `boolean` | `false` | Declared, not used |
| `tabindex` | `string` | `undefined` | Host `tabindex` |

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `onTagAdd` | `{ tag: any; isNew: boolean }` | A tag is added (`isNew` true for created tags) |
| `onTagRemove` | `{ tag: any; index: number }` | A tag is removed (also when single mode replaces the tag) |
| `onTextChange` | `string` | Every keystroke in the text box |

- **Built-in validation:** Adds `Validators.required` when `required` is true (default), else nothing, via `CkManagedValidators`. Inline messages (own red line, not `ck-error`): "Invalid email address: x." (email type), "x already added.", "x was not found." (`allowCreate` false), and save failures. The component has a `validate()` method for duplicates, but the component does not register `NG_VALIDATORS`, so no `duplicateInput` error reaches the form (source reading).
- **Usage in our projects:** Admin app (customer popup, "Industries"):
```html
<ck-multi-input formControlName="industries" tagField="name" idField="id"
    [isSearchSelect]="true" [TagType]="industryTagType" [tags]="industryOptions"
    label="Industries" placeholder="Add Industries" [required]="false"></ck-multi-input>
```
The control starts as `[]`, with no TypeScript validators. The admin app imports `TagsService` from `@ck-core/ck-controls` as `CkTagsService`.
- **When to use / when not to use:**
  - Use for a short list of free-text or semi-controlled tags, keywords or email addresses (`type="email"`).
  - Default `createMode` is `api`. Typing an unknown tag calls the tags API (`TagsService`, needs the `ENVIRONMENT` token and a configured API). For an in-memory list set `createMode="local"` and pass `[tags]`. Set `[allowCreate]="false"` for a closed vocabulary.
  - The form value is the list of ids, not objects. With `createMode="local"` the id equals the text.
  - Do not use for long pick lists with search (`ck-multi-select-2`), or for single choices (`ck-multi-select-2` single mode, or `multiple="false"` here for a single free-text tag).
  - Set `[required]="false"` for optional tag fields (default is required).
- **Gotchas seen in practice:** Admin passes `[tags]` in 2 of 3 uses; the group popup omits it and relies on `TagType` (so the API supplies the list). Source: the dropdown is appended to `document.body`, so global CSS can affect it.
- **Unsure:** UNSURE: `TagsService` URLs are `{apiUrl}/tags` read from `ENVIRONMENT`; the admin app wires its own HTTP helper. Not verified for the website (it does not use this control).

---

## `ck-typehead`: Typeahead with optional prefix
- **Class and file:** `CkTypeheadComponent`, `src/lib/controls/ck-typehead/ck-typehead.component.ts`. Form control: yes. NgModule-declared, change detection `Eager`. Import `CkControlsModule` (also needs `NgbModule`, which the library module imports).
- **What it is:** A text field built on the ng-bootstrap typeahead, with an optional leading prefix (fixed text or a dropdown such as a phone country code).
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `label` | `string` | `undefined` | |
| `formControlName` | `any` | `undefined` | |
| `searchCallBack` | `(text$: Observable<string>, ...) => Observable<any[]>` | `undefined` | The ng-bootstrap `ngbTypeahead` search function |
| `inputFormatter` / `resultFormatter` | `(item) => string` | `undefined` | |
| `typehead` | `boolean` (setter) | `true` | `false`: plain input without the search dropdown |
| `selectKey` | `string` (setter) | `undefined` | Property of a selected item written to the form |
| `type` | `string` (setter) | `'text'` | `number` filters to digits; `mobile` is a number input with prefix-based max length |
| `prefix_data` | `any` (setter) | `undefined` | A string (fixed prefix) or an array of option objects (dropdown) |
| `prefix` | `any` (setter) | `{ id: 'code', text: 'code', icon: 'icon' }` | Property names inside prefix options |
| `prefixDefault` | `any` (setter) | `undefined` | |
| `required` | `boolean` (setter) | **`true`** | Draws `*` and adds `Validators.required` |
| `readonly` | `boolean` (setter) | `false` | |
| `placeholder` | `string` (setter) | `undefined` | |
| `description` | `string` (setter) | `undefined` | Help text shown while the control has no errors |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `searching` | `boolean` (setter) | `undefined` | Intended to show a spinner (see Unsure) |
| `min`, `max`, `minlength`, `maxlength` | `number` (setters) | `undefined` | `maxlength` truncates typed text only; no validators |

There is no `disabled` input. Disable through the form control.

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `selectItem` | the selected item | An item is chosen from the search results |
| `prefixChanged` | the selected prefix option | The prefix dropdown changes |

- **Built-in validation:** Only `Validators.required` when `required` is true (default), via `CkManagedValidators`. Everything else (`min`, `max`, lengths) is stored but not validated.
- **Usage in our projects:** Not used in our reference projects. The wiki examples for this control are generic boilerplate, so the following is adapted from the source and is untested:
```html
<form [formGroup]="form">
  <ck-typehead formControlName="company" label="Company" selectKey="name"
      [searchCallBack]="searchCompanies" [resultFormatter]="fmt" [inputFormatter]="fmt"
      [required]="true"></ck-typehead>
</form>
```
```ts
fmt = (c: { name: string }) => c.name;
searchCompanies = (text$: Observable<string>) =>
  text$.pipe(debounceTime(300), switchMap(t => this.api.search(t)));
```
- **When to use / when not to use:**
  - Use only when you need an ng-bootstrap typeahead result list with an optional prefix (for example a phone number with a country code).
  - For choosing from a known list use `ck-multi-select-2` with `[search]="true"`. For tags use `ck-multi-input`.
  - Set `[required]="false"` explicitly for optional fields.
  - The value written to the form is the typed text, or `prefixCode + value` when a prefix is used. Not an id.
- **Gotchas seen in practice:** None in our projects (unused). Source: the typeahead branch of the template hard-codes a second `placeholder="Search by Company Name or ABN"` attribute next to `[placeholder]="_placeholder"`.
- **Unsure:**
  - UNSURE: which placeholder wins (hard-coded text or `[placeholder]`). Treat the default text as possible and always pass `placeholder`.
  - UNSURE: the spinner is bound to `searching`, but the class only defines a setter (no getter), so the spinner appears to stay hidden. Not confirmed at runtime.
  - UNSURE: wiki page for this control is auto-generated boilerplate with no input table.

---

## `ck-multi-select-2`: Dropdown (single or multiple)
- **Class and file:** `CKMultiSelectComponent`, `src/lib/controls/ck-multi-select/ck-multi-select.component.ts` (note: the folder is `ck-multi-select`, the selector is `ck-multi-select-2`). Form control: yes. Single mode writes the selected id (or `null`); multiple writes an array of ids (`tableSelectView` writes `{ name, id, isTeamLead }[]`). NgModule-declared, change detection `OnPush`. Import `CkControlsModule`. Exported types: `CkSelect2Modal`, `displayType`, `multiSelectOption`.
- **What it is:** The only dropdown used in our projects: single or multi select with search, tags, checkboxes, custom templates and an optional "add new" button.
- **Inputs:**

Data and fields

| Input | Type | Default | Notes |
|---|---|---|---|
| `data` | `any[]` (setter) | `[]` | Objects or primitives (primitives become `{ id, name }` of the string). Re-setting keeps current selections by id. Value written to the form before `data` arrives is applied once data loads |
| `idField` | `string` (setter) | `'id'` | |
| `textField` | `string` (setter) | `'name'` | |
| `extraField` | `any` (setter) | `'name'` | Second text per option (with `showExtraField`); also a `labelField-<slug>` class |
| `showExtraField` | `boolean` (setter) | `false` | |
| `disabledField` | `string` (setter) | `'disabled'` | Option property that disables that option |
| `isRequireSort` | `boolean` | `true` | Sorts options by name; id `-1` stays first |
| `listSeparator` | `string` | `'\|'` | Between name and extra text |
| `multiple` | `boolean` (setter) | `false` | |
| `max-selected-items` | `number` (setter) | unlimited | Cap in multiple mode |

Label and state

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | The control is found only through `formControlName` (see Gotchas) |
| `label` | `any` (setter) | `''` | Also sets the placeholder text (see Unsure) |
| `placeholder` | `any` (setter) | `'Select Value'` | |
| `showCkLabel` | `boolean` | `true` | |
| `required` | `boolean` (setter) | **`false`** | Draws `*` and manages `Validators.required` |
| `disabled` | `boolean` (setter) | `false` | |
| `hint` | `string` | `undefined` | |
| `tooltip` | `string` | `''` | |
| `tooltip-placement` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | |
| `hasMargin` | `boolean` | `true` | |
| `modernStyle` | `boolean` | `false` | |
| `focus` | `boolean` | `false` | |
| `tabindex` | `string` | `undefined` | |
| `error-text` | `string` | computed (`"Please select <label>"`) | Not rendered |
| `custom-error` | `object` | `{}` | Map of error key to message; replaces the `ck-error` text when the first error key is present |

Display

| Input | Type | Default | Notes |
|---|---|---|---|
| `multiSelectOption` | `multiSelectOption` | `{ showCheckBox: false, showSelectAll: false, selectDisplayType: 'tag', selectAllText: 'Select All' }` | Merged over defaults. `selectDisplayType`: `'tag'`, `'comma'`, `'count'` |
| `showCount` | `boolean` | `false` | Hide tags beyond `limitShowCount` and show "+ N more" |
| `limitShowCount` | `number` | `3` | |
| `truncateLimit` | `number` | `10` | Characters per tag |
| `tagTemplate` | `TemplateRef` | `undefined` | Tag content |
| `listTemplate` | `TemplateRef` | `undefined` | Option content. Context `$implicit = { item, terms, type }`; `item.extraValue` holds the `extraField` value |
| `custom-tags` | `{ name: string; customClass?: string }[]` | `[]` | Extra read-only tags |
| `tableView` | `boolean` | `false` | |
| `tableSelectView` | `boolean` | `false` | Multi value becomes `{ name, id, isTeamLead }[]` |
| `ckSelectArrowUrl` | `string` | `undefined` | Custom arrow image |
| `max-height` | `number \| string` | `'160px'` | Number is px; `%` or `auto` use the viewport |
| `dropdown-width` | `number \| string \| null` | `null` | `null` = field width |
| `customText` | `string` | `'No Results Found'` | |
| `fetchLoader` | `boolean` | `false` | Shows `loadingFetchText` |
| `loadingFetchText` | `string` | `'Loading...'` | |

Search and behaviour

| Input | Type | Default | Notes |
|---|---|---|---|
| `search` | `boolean` (setter) | `false` | Search box in the panel (local filter on `name`) |
| `searchPlaceholder` | `any` (setter) | `'Search'` | |
| `searchSelect` | `boolean` (setter) | `false` | Combobox style: the search box is the field |
| `searchInputFilter` | `boolean` | `false` | No local filtering; emits `searchChange` so you fetch and reset `data` |
| `tagSelection` | `boolean` | `false` | |
| `selectOnKeyPress` | `boolean` (setter) | `true` | Single mode: arrow keys select as they move |
| `isOpen` | `boolean` | `false` | Open/close from code |
| `isDropdownOpen` | `boolean` (setter) | `false` | |
| `add-new` | `boolean` (setter) | `false` | Show the add-new button |
| `add-new-btn-label` / `add-new-btn-class` | `string` | `'+ Add New'` / `'btn btn-primary btn-sm'` | |
| `new-item-value` | `any` | empty Guid | Payload of `add-new-item` |
| `isPositionFixed`, `inputIsDisabled` | `boolean` | `false` | Declared, not read |

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `onSelect` | single: the id; multiple: array of ids (`tableSelectView`: objects); select-all: `true` | A pick or select-all changes the selection |
| `onDeselect` | multiple: array of ids after removal; select-all off: `false` | Multi mode deselect. NOT emitted in single mode |
| `added-item` | `CkSelect2Modal` | Multi: an item is added |
| `removed-item` | `CkSelect2Modal` | Multi: an item is removed (tag click, toggle) |
| `add-new-item` | `any` (`new-item-value`) | Add-new clicked (the dropdown then closes) |
| `searchChange` | `string` | With `searchInputFilter`: typed term; `''` on clear/close |
| `onOpen` / `onClose` | `true` | Dropdown opens / closes |
| `itemChanged` | selected items | Only emitted by `onItemToggleChange`, which the template never calls (see Unsure) |
| `globalToggleChanged` | `boolean` | Only from `onGlobalToggleChange`, which the template never calls |

- **Built-in validation:** Only `required`. It calls `removeValidators(Validators.required)` and then re-adds it only when `required` is true. Consequence: if your TypeScript sets `Validators.required` and the template does not say `[required]="true"`, the component REMOVES your validator. Errors come from `ck-error` once the control is touched and invalid, hidden while the dropdown is open. No min/max selection count (use `max-selected-items` to cap the count).
- **Usage in our projects:** Admin app (the website's `ck-multi-select-2` is a local copy, not this control). Reactive single select with search:
```html
<ck-multi-select-2 formControlName="emailTemplateId" label="Email Template"
    idField="id" textField="name" [data]="templateOptions" [multiple]="false"
    [search]="true" [focus]="true" [required]="true"
    placeholder="Select an email template"></ck-multi-select-2>
```
```ts
emailTemplateId: ['', [Validators.required]],
recipientGroupIds: [[]],   // multiple=true controls start as []
```
List-page header filter:
```html
<ck-multi-select-2 class="popoverSelect mb-0" formControlName="industryFilter"
    idField="value" textField="label" [data]="industryOptions" [multiple]="false"
    [search]="true" [isRequireSort]="false" [hasMargin]="false" [required]="false"
    placeholder="All Industries" (onSelect)="onIndustryChange($event)"></ck-multi-select-2>
```
Template-driven with a custom row template: `[ngModel]="n.templateId" (ngModelChange)="onTemplateChange(n, $event)"` plus `[listTemplate]="designRowTpl"` and `extraField="badge"`; inside a `[formGroup]` add `[ngModelOptions]="{ standalone: true }"`.
- **When to use / when not to use:**
  - Use for any list too long for radios: single pick, multi pick, filter dropdowns, searchable lists.
  - Default is SINGLE select (`[multiple]="false"`). Set `[multiple]="true"` explicitly for multi.
  - Bind with `formControlName`. `[formControl]` and `[(ngModel)]` read and write the value, but `required`, error display and touched tracking need `formControlName`.
  - Pair `Validators.required` in TypeScript with `[required]="true"` in the template (see validation above).
  - Use `[isRequireSort]="false"` when the supplied order matters (admin sets it on 19 of 19 filter uses).
  - For server-driven search set `searchInputFilter`, listen to `(searchChange)` and re-assign `data`.
  - Do not use for hierarchical data (`ck-tree-select`), free text with suggestions (`ck-typehead`, `ck-multi-input`), or 2 to 3 options (`app-ck-radio`).
  - Handle selection with `(onSelect)`. For multi mode also `(onDeselect)`, or read `control.valueChanges`.
- **Gotchas seen in practice:**
  - Admin binds the same handler to `(itemChanged)`, `(onSelect)` and `(onDeselect)` on 18 pairs (`src/app/edm/screens/contacts/edm-contacts.component.html`). By source only `onSelect` fires on selection in single mode; `itemChanged` never fires from user selection and `onDeselect` is not emitted in single mode. Handlers there are defensive (`parseSelectValue` accepts array, object, `''`, undefined).
  - Global CSS in the admin app (`src/ck-controls.scss`) sets `min-width: 165px` on selects and resets it in popups with `display: block; width: 100%; min-width: 0`.
  - `[search]="false"` is set explicitly on 10 short admin lists (default is already false).
  - `[ngModelOptions]="{ standalone: true }"` is needed when an `ngModel` select sits inside a `[formGroup]`.
- **Unsure:**
  - MISMATCH: usage (admin) treats `(itemChanged)` as a selection event. Source and wiki say it is declared but never emitted by the template. Source is right.
  - UNSURE: `label` and `placeholder` both write the same internal placeholder. If `placeholder` appears before `label` in the template, the label may overwrite it (input order not confirmed at runtime). Admin writes label first, then placeholder.
  - Resolved: `hint` exists in the installed 22.3.3 typings as well as in 22.3.4 (admin passes `[hint]`).

---

## `ck-tree-select`: Tree dropdown
- **Class and file:** `CkTreeSelectComponent`, `src/lib/controls/ck-tree-select/ck-tree-select.component.ts`. Form control: yes (value is an id, or an id array when `multiple`). NgModule-declared, change detection `OnPush`. Import `CkControlsModule`.
- **What it is:** A dropdown that shows nested options as a tree.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `data` | `any[]` (setter) | `[]` | Nested list. Mapped to `{ id, name, childrens }` using the field inputs |
| `idField` | `any` (setter) | `'id'` | |
| `textField` | `any` (setter) | `'name'` | |
| `childrenName` | `any` (setter) | `'childrens'` | Property holding child nodes (the default spelling is `childrens`) |
| `label` | `any` (setter) | `''` | |
| `placeholder` | `any` (setter) | `"Select  <label>"` | |
| `multiple` | `boolean` (setter) | `false` | Selected items show as removable badges |
| `parentSelect` | `boolean` (setter) | `false` | Allow selecting parent nodes, not only leaves |
| `required` | `boolean` (setter) | `false` | Draws `*` only |
| `control` | `FormControl` | `undefined` | The control used for the error line. Pass it yourself |
| `hint` | `string` | `undefined` | |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |
| `tabindex` | `string` | `undefined` | |

There is no `disabled` input; disable through the form control.

- **Outputs:** None.
- **Built-in validation:** None. `required` only draws `*`; the component adds no validators. It renders `ck-error` for the control you pass in `[control]`.
- **Usage in our projects:** Not used in our reference projects. The wiki page is generic boilerplate, so the example below is adapted from the source and is untested:
```html
<form [formGroup]="form">
  <ck-tree-select formControlName="categoryId" label="Category"
      [data]="categories" idField="id" textField="name" childrenName="children"
      [control]="form.controls.categoryId"></ck-tree-select>
</form>
```
- **When to use / when not to use:**
  - Use for category or location hierarchies with a modest number of nodes, where one or many nodes are picked.
  - Pass `[control]` explicitly if you want the error line. Add `Validators.required` in TypeScript yourself.
  - Set `data` before the form value is written. The component selects the stored value when the value is written, and does not re-apply it when `data` arrives later.
  - Not for flat lists (`ck-multi-select-2`). No search box, no lazy loading, no disabled nodes through this control (`selectable` is dropped when `data` is mapped).
- **Gotchas seen in practice:** None in our projects (unused). Source: nodes are matched by id OR by name when writing a value.
- **Unsure:** UNSURE: the wiki page has no input table; everything here is from source. UNSURE: older builds waited 1000 ms before applying a written value; the 22.3.4 source applies it synchronously. 22.3.2 and 22.3.3 behaviour not checked.

---

## `ck-tree-view`: Tree node (internal)
- **Class and file:** `CkTreeViewComponent`, `src/lib/controls/ck-tree-select/ck-tree-view/ck-tree-view.component.ts`. Form control: NO. NgModule-declared, change detection `OnPush`. It is declared in `CkControlsModule` but NOT exported, so it cannot be used in your templates; it exists for `ck-tree-select`.
- **What it is:** The recursive node component that `ck-tree-select` uses to draw each branch.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `item` | `TreeModel` | `undefined` | `{ id, name, selectable?, childrens? }` |
| `parentselect` | `boolean` | `undefined` | Lower case |
| `selectedValue` | `TreeModel[]` | `undefined` | |
| `mulitple` | `boolean` | `false` | Typo in the real name (`mulitple`) |

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `selected` | `TreeModel` | A selectable node is clicked |

- **Built-in validation:** None.
- **Usage in our projects:** Not used in our reference projects. Do not use directly; use `ck-tree-select`.
- **When to use / when not to use:** Do not use in pages. Writing `<ck-tree-view>` in a consumer module fails to compile because the component is not exported.
- **Gotchas seen in practice:** None (unused).
- **Unsure:** UNSURE: the wiki lists `ck-tree-view` as a control; source confirms it is internal.

---

## `ck-search` (alias `toggle-search`): Search box
- **Class and file:** `CkSearchComponent`, `src/lib/controls/ck-search/ck-search.component.ts`. Form control: NO (no `ControlValueAccessor`). NgModule-declared, change detection `Eager`. Import `CkControlsModule`.
- **What it is:** A debounced search box that can stay open or expand from an icon, with a clear button.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `value` | `string` | `''` | Current text. Updates from the parent after init; also two-way via `valueChange` |
| `placeholder` | `string` | `'Search'` | |
| `StaticSearch` | `boolean` | `false` | Always show the input (no icon toggle). Both admin variants set it to `true` |
| `isStatic` | `boolean` | `false` | Same effect as `StaticSearch` |
| `showInput` | `boolean` | `false` | Start expanded (non-static mode) |
| `debounce` | `number` (ms) | `350` | Read once in `ngOnInit`; later changes have no effect |
| `searchQueryLength` | `number` | `1` | Minimum length before `searchQuery` emits; an empty value always emits |
| `clearable` | `boolean` | `true` | Shows the clear button |
| `hideSearchBtn` | `boolean` | `true` | In static mode `false` shows a right-hand search icon button |
| `iconUrl` | `string` | `''` | Custom icon image |
| `className` | `string` | `''` | Extra class on the container |
| `disabled` | `any` (setter) | `false` | |
| `StaticPlaceholder` | `boolean` | `false` | Declared; not used by the template |
| `showSearchIconBox` | `boolean` | `true` | Declared; not used by the template |

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `searchQuery` | `string` (trimmed) | After the debounce, when the text length reaches `searchQueryLength` or the text is empty; also on clear |
| `valueChange` | `string` | Every keystroke, no debounce (enables `[(value)]`) |
| `showSearchInput` | `boolean` | The icon toggles the input open/closed |
| `onClear` | `void` | The clear button is used |

Methods usable through a template ref: `focus()`, `blur()`.

- **Built-in validation:** None. It is not a form control and shows no errors.
- **Usage in our projects:** Admin app (`ck-search` in the EDM area, `toggle-search` elsewhere):
```html
<ck-search title="Search First Name, Last Name, Email, Business Name, Source"
    [placeholder]="'Search'" [searchQueryLength]="1"
    class="toggle-search-wrapper staticSearchWrap"
    [StaticSearch]="true" [hideSearchBtn]="true" [clearable]="true" [debounce]="500"
    [value]="form.get('filter')?.value"
    (searchQuery)="handleSearch($event)"></ck-search>
```
Older minimal form:
```html
<toggle-search class="toggle-search-wrapper" placeholder="Search..."
    [StaticSearch]="true" [searchQueryLength]="1" [value]="searchText"
    (searchQuery)="onSearchChange($event)"></toggle-search>
```
- **When to use / when not to use:**
  - Use for list-page search and filters: bind `[value]` and handle `(searchQuery)` (debounced, trimmed).
  - Use `[StaticSearch]="true"` for an always-visible box. Without it the control starts as an icon that expands (the admin app never uses that mode).
  - Use `ck-search` in new code; `toggle-search` is the same control under an older name.
  - Use `ck-input` (with `label=""`) when the box must live inside a form, validate, or bind with `formControlName`. The admin app does this for category filters inside a form.
  - Do not expect `title="..."` to be an input: it is the native `title` attribute on the host (a tooltip).
- **Gotchas seen in practice:**
  - `placeholder` is a plain attribute on `toggle-search` and `[placeholder]` on `ck-search` in the admin app. Both work.
  - `[StaticPlaceholder]` and `[showSearchIconBox]` are bound in admin EDM templates but are not read by the component; they have no effect.
  - `class="toggle-search-wrapper"` is on all 26 admin uses (project styling hook).
- **Unsure:** UNSURE: the admin usage record asked what `StaticPlaceholder`, `showSearchIconBox` and `hideSearchBtn` mean. Source: the first two are unused; `hideSearchBtn` only affects the right-hand button in static mode.

---

## `ck-upload`: File upload
- **Class and file:** `CKFileUploadComponent` (capital `CK`), `src/lib/controls/ck-upload/ck-upload.component.ts` (config and helper types in `ck-upload.config.ts`). The working 22.3.x version is on `origin/dev`. Form control: yes. Server mode: stored path (`string`, `string[]` with `multiple`). Local mode: the `File` (or `File[]`). NgModule-declared, change detection `Eager`. Import `CkControlsModule`.
- **What it is:** A file picker with drag and drop, validation, progress, optional image compression, and several layouts (drop zone with file cards, box, tile, round avatar, legacy image preview, thumbnail gallery).
- **Inputs:**

Form

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | |
| `label` | `string` (setter) | `''` | |
| `showCkLabel` | `boolean` | `true` | `false` keeps the label for screen readers |
| `required` | `boolean \| string` (setter) | `false` | Adds `Validators.required` and `*` |
| `disabled` | `boolean \| string \| null` (setter) | `false` | |
| `readonly` | `boolean` | `false` | |
| `submitted` | `boolean` (setter) | `undefined` | `true` marks the control touched |
| `initialPath` | `string \| null` (setter) | `undefined` | Same as writing a value |
| `hasMargin` | `boolean` | `true` | |
| `hint` | `string` | auto text | Helper line under the drop zone |
| `tooltip` / `tooltip-placement` | `string` / `CkTooltipPlacement` | `undefined` / `'top'` | |

Files and upload

| Input | Type | Default | Notes |
|---|---|---|---|
| `accept` | `string` | `''` | For example `.pdf,.docx` or `image/*` |
| `maxSizeMB` | `number \| null` | `null` | |
| `maxFileSize` | `number \| null` | `null` | Bytes; wins over `maxSizeMB` |
| `multiple` | `boolean` | `false` | Value becomes an array; files upload one at a time |
| `blockedExtensions` | `string[]` | config, else `['exe','bat','dll','js','vbs','php','py']` | |
| `mode` | `'server' \| 'local'` | `'server'` | `local`: no request; the `File` is the value |
| `uploadHandler` | `CkUploadHandler \| null` | `null` | `(file, { folderName, containerName, kind, fileName }) => Observable` |
| `resolvePath` | `(response, file) => string` | config / default mapper | |
| `resolveUrl` | `(path) => string` | config / identity | |
| `folderName` / `containerName` | `string` | `''` | Passed to the handler |
| `compressImages` | `boolean` | `false` | Needs a `compress` hook (input or config) |
| `compress` | `(file, options) => Promise<File>` | config | |
| `compressMaxWidthOrHeight` | `number` | `1920` | |
| `errorDisplay` | `'inline' \| 'toast' \| 'both'` | config, else `'inline'` | |

Display

| Input | Type | Default | Notes |
|---|---|---|---|
| `view` | `'card' \| 'box' \| 'tile'` | `'card'` | |
| `tileText` | `string` | `'Add image'` | |
| `fileName` | `string` | `''` | |
| `hideFileName` | `boolean` | `false` | |
| `showFileList` | `boolean` | `true` | `false` hides the file cards |
| `dropText` | `string \| null` | `null` ("Drop file(s) here or") | |
| `buttonText` | `string` | `'click to browse'` | |
| `canRemove` | `boolean` | `false` | |
| `RemoveFileOnly` | `boolean` | `false` | |
| `isDragOver`, `isActiveTab`, `showIcon` | `boolean` | `false` | |
| `profileImage` / `profile` (setter) | `boolean` | `false` | Round avatar layout |
| `profileInitials` | `string \| null` | `null` | |
| `preview` | `string` (setter) | `''` | Legacy image layout with this default image URL |
| `renderHtml` | `boolean` (setter) | `false` | Projects `<ng-content>` as the drop zone text |

Gallery

| Input | Type | Default | Notes |
|---|---|---|---|
| `gallery` | `CkUploadGalleryItem[] \| null` | `null` | Thumbnail strip (`{ url, uploading?, progress?, label? }`). The page owns the list |
| `featuredIndex` | `number` | `-1` | |
| `featuredLabel` | `string` | `'Featured'` | |
| `galleryHint` | `string` | `''` | |
| `showGalleryAdd` | `boolean` | `false` | |
| `galleryAddLabel` / `galleryAddTitle` | `string` | `'From library'` / `'Choose from previously uploaded files'` | |
| `galleryEmptyText` | `string` | `'No images yet'` | |

- **Outputs:**

| Output | Payload | When it fires |
|---|---|---|
| `fileSelected` | `File` | A valid file is about to upload |
| `start` | `boolean` | An upload starts |
| `isFileUploading` | `boolean` | `true` per start, `false` when the queue is empty |
| `filesQueued` | `{ key, file }[]` | Multiple: files added to the queue |
| `uploadProgress` | `{ key, progress }` | 0 to 100 per file |
| `uploadComplete` | `{ key, path, raw? }` | Upload (or local accept) finished |
| `uploadFailed` | `{ key }` | A queued file failed |
| `uploaded` | `string` | Stored path of an uploaded file (server mode) |
| `complete` | `any` | New value of that file (path, or the `File` in local mode) |
| `fileName` | `string` | Original file name (class property `fileNameChange`) |
| `originalFileName` | `string` | Original file name |
| `fileSize` | `number` | Size in MB |
| `remove` / `removed` | `void` | The user removed a file |
| `error` | `CkUploadValidationError \| CkUploadRequestError` | Validation (`fileType`, `fileSize`, `blocked`) or request (`upload`) failure |
| `galleryReorder` | `{ previousIndex, currentIndex }` | Drag, or Alt + Left/Right on a thumbnail |
| `galleryRemove` / `galleryView` / `galleryFeatured` | `number` | Gallery action on thumbnail index |
| `galleryAdd` | `void` | "From library" clicked |

- **Built-in validation:** `Validators.required` (via `CkManagedValidators`) when `required` is true; default false. File checks run on selection: blocked extension, `accept` type, size (`maxFileSize`/`maxSizeMB`). Failures show as an inline message, a toast, or both (`errorDisplay`), and emit `error`. The control does not read `CK_VALIDATION_CONFIG` for these file messages. `blockedExtensions` is a client-side convenience, not security: validate on the server.
- **Request routing (first match wins):** the control's `[uploadHandler]`, then `CK_UPLOAD_CONFIG.uploadHandler`, then `StorageService` (`POST {apiUrl}/storage/`). If none is available the upload fails with "Upload is not configured for this field."
- **Usage in our projects:** Admin app (not used on the website). It sets `CK_UPLOAD_CONFIG` once in `src/app/helpers/ck-upload.config.ts` (handler, `resolvePath`, `resolveUrl`, `compress`, `errorDisplay: 'toast'`), so templates pass only folder and container names.
Single image, value held in the form by the page:
```html
<ck-upload [folderName]="imageFolder" [containerName]="mediaContainer"
    accept="image/*,image/svg+xml,.svg" dropText="Drop the logo here or"
    [required]="false" [hasMargin]="false"
    [initialPath]="form.get('imageUrl')?.value"
    [canRemove]="!!form.get('imageUrl')?.value"
    (uploaded)="onLogoUploaded($event)" (remove)="clearLogo()"></ck-upload>
```
The control is `imageUrl: ['', Validators.required]`, set in `onLogoUploaded`; the required error is a manual `<small>` under the picker.
Local CSV, no server upload:
```html
<ck-upload mode="local" accept=".csv" dropText="Drop a CSV file here or"
    hint="CSV (.csv) file with your contacts." [canRemove]="true"
    [readonly]="loading" [hasMargin]="false"
    (complete)="onFileChosen($event)" (remove)="reset()"></ck-upload>
```
Image gallery: `[multiple]="true" [maxSizeMB]="1" [compressImages]="true" [gallery]="mediaGallery" [featuredIndex]="thumbnailIndex" [showGalleryAdd]="true"` with `(filesQueued)`, `(uploadProgress)`, `(uploadComplete)`, `(uploadFailed)`, `(galleryReorder)`, `(galleryFeatured)`, `(galleryView)`, `(galleryRemove)`, `(galleryAdd)`.
- **When to use / when not to use:**
  - Use for documents, images, logos, avatars and galleries uploaded to your own API.
  - Always configure the request once per app (`CK_UPLOAD_CONFIG`) or pass `[uploadHandler]`; otherwise it posts to `{apiUrl}/storage/`.
  - Use `mode="local"` when you upload yourself on submit.
  - The stored value is a path, not a URL. Provide `resolveUrl` for previews.
  - Pick one finish output per page: `(uploaded)` for the path, `(uploadComplete)` for `{ key, path }`, `(complete)` for local mode. The admin app uses all three in different places.
  - Do not use for server-side image processing, resumable or chunked uploads, or a media browser (the gallery "From library" tile only emits `galleryAdd`).
  - Do not use `.js`/`.php` uploads without `[blockedExtensions]="[]"` and understanding the risk.
- **Gotchas seen in practice:**
  - Admin wraps `[initialPath]` in `$safeNavigationMigration(...)` in several templates (an automated migration artefact, not a CoreKit feature). Do not copy it.
  - Admin Variant A holds the value in the form outside the control (`(uploaded)` then `patchValue`), so the required error is written manually.
  - `[blockedExtensions]="[]"` appears once in the admin app (allows everything).
- **Unsure:**
  - UNSURE: whether every 22.3.2/22.3.3 default (for example `compressMaxWidthOrHeight` 1920) matches 22.3.4. The wiki (22.3.3) lists the same defaults.

---

## `[appInputMask]`: Digit mask directive
- **Class and file:** `InputMaskDirective`, `src/lib/controls/ck-input/input-mask.directive.ts`. Not a form control. NgModule-declared and exported by `CkControlsModule`. Import `CkControlsModule`.
- **What it is:** An attribute directive that formats the digits typed into a native input using a mask pattern.
- **Inputs:**

| Input | Type | Default | Notes |
|---|---|---|---|
| `appInputMask` | `string` | `undefined` | Mask pattern. `0` is a digit slot; any other character is copied literally. No mask means no change |

- **Outputs:** None.
- **Built-in validation:** None. On every `input` event it removes every non-digit from the field, then rebuilds the text from the mask (stopping when the digits run out, and dropping extra digits beyond the mask).
- **Usage in our projects:** Not used in our reference projects (`ck-input` uses it internally through its `mask` input, which neither project sets). From the library docs (wiki `ck-input.md`):
```html
<ck-input formControlName="abn" type="abn" label="ABN"
    mask="00 000 000 000" [required]="false"></ck-input>
```
- **When to use / when not to use:**
  - Use through `ck-input [mask]` for digit-only formats such as ABN or phone groupings.
  - Do not use for masks with letters (all non-digits are stripped).
  - It changes the DOM text only. The wiki says the masked text may not reach the form value, so read the control value after blur and keep masks digit-only. Combining a spaced mask with `type="abn"` is risky because the validator requires exactly 11 characters while the masked text has 14.
  - The admin app uses its own `appNumericOnly` directive with `maxlength="13"` instead.
- **Gotchas seen in practice:** None in our projects (unused).
- **Unsure:**
  - UNSURE: whether the form value receives the masked or unmasked text when used on `ck-input` (depends on listener order on the same `<input>`). The wiki says the form value is not masked.
  - UNSURE: using the directive on its own `<input>` outside `ck-input` is possible (it is exported) but is not documented or used anywhere in our projects.

---

# Part B: dates, buttons, feedback and dialogs


**Common setup for every NgModule-declared component here.** Import `CkControlsModule` (`import { CkControlsModule } from '@ck-core/ck-controls';`), normally as `CkControlsModule.forRoot(config)` in the root module, or just `CkControlsModule` in a shared module. Both reference projects use NgModules only and import no CoreKit component as standalone. Services (`ToastService`, `CkDialogService`) are `providedIn: 'root'`. Date, time and range controls are `ControlValueAccessor`s and work with `formControlName`, `[formControl]` and `[(ngModel)]`.

---

## `ck-date`: Single date field
- **Class and file:** `CkDateComponent`, `controls/ck-date/ck-date.component.ts`. Form control: yes (CVA). NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`.
- **What it is:** A typed date box with auto-inserted delimiters and a calendar popup (appended to `body`) that returns a date string and applies min/max limits.
- **Inputs:**

Label, layout and text

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `label` | `string` | `''` | Shown above the field. Also the base of the default error text. |
| `showCkLabel` | `boolean` | `true` | `false` hides the label. |
| `hint` | `string` | `undefined` | Muted help text under the field (renders `ck-hint`). |
| `tooltip` | `string` | `undefined` | Text for an info icon beside the label (renders `ck-info-tooltip`). |
| `tooltip-placement` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | Attribute name is hyphenated (alias of `tooltipPlacement`). |
| `hasMargin` | `boolean` | `true` | `false` adds `fg-no-margin`. |
| `modernStyle` | `boolean` | `false` | Adds `modern-view`, else `normal-view`. |
| `class` | `string` | `''` | Declared, but the template does not use it. Style via the host element. |
| `name` | `string` | `''` | Declared. The native input is always `name="dp"`. |
| `id` | `string` | new GUID | Input id. `err-<id>` and `hint-<id>` are derived from it. |
| `type` | `string` | `'date'` | Only used to decide the default error text. |
| `error-text` | `string` | `''` (becomes `Please enter <label>` when `type="date"`) | Declared, but the template never renders it. Messages come from `ck-error`. |
| `ckCalendarIconUrl` | `string` | `''` | No effect (icon markup is commented out in the template). |
| `acceptNull` | `boolean` | `false` | No effect (never read). |

State and value

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `formControlName` | `string` | `''` | Declared as an input so the component can find its control in the parent form. Binding via `[formControl]` or `ngModel` also works (control is resolved from the host `NgControl`). |
| `required` | `boolean` (setter) | **`true`** | On by default: shows `*` and adds `Validators.required`. `null`/`undefined` is ignored. Re-applies validators on change. |
| `disabled` | `boolean` (setter) | `false` | Disables input and calendar button. |
| `readonly` | `boolean` | `false` | Text is read-only. The calendar button stays enabled. |
| `value` | `string` (setter) | `undefined` | Initial value; calls `writeValue`. Only applied when truthy. |

Format, limits and timezone

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `InputDateFormat` | `string` | `'DD/MM/YYYY'` | Use a `CkDateFormatEnum` value (see below). Also the placeholder text. |
| `minDate` | `string \| Date \| Moment` (setter) | 1 Jan of (this year minus `minYearValue`) | `'today'`, an ISO string, a `Date` or a Moment. Falsy values are ignored. |
| `maxDate` | `string \| Date \| Moment` (setter) | 1 Jan of (this year plus `maxYearValue`) | Same shapes as `minDate`. Note the default max is 1 January, not 31 December. |
| `minYearValue` | `number` | `100` | Years back for the default min. |
| `maxYearValue` | `number` | `20` | Years forward for the default max. |
| `yearDropdownOrderBy` | `'asc' \| 'desc'` | `'desc'` | Order of the year list in the popup. |
| `timezone` | `string` | `'Australia/Sydney'` | Used only when `convertTimezone` is true. |
| `convertTimezone` | `boolean` | `false` | Converts to/from UTC for the emitted value. |
| `dateType` | `'startDate' \| 'endDate' \| 'normal'` | `'normal'` | With `convertTimezone`: start or end of the day in `timezone`, then to UTC. |
| `container` | `string` (setter) | `'body'` | Only `'body'` is accepted. Anything else is ignored (the default is already `'body'`). |

`CkDateFormatEnum` values: `DayFirstSlash 'DD/MM/YYYY'` (default), `MonthFirstSlash 'MM/DD/YYYY'`, `YearFirstSlash 'YYYY/MM/DD'`, `DayFirstDash 'DD-MM-YYYY'`, `MonthFirstDash 'MM-DD-YYYY'`, `YearFirstDash 'YYYY-MM-DD'`, `DayMonthNameYear 'DD MMM YYYY'`, `MonthNameDayYear 'MMM DD, YYYY'`, `DayFullMonthNameYear 'DD MMMM YYYY'`, `MonthFullNameDayYear 'MMMM DD, YYYY'`, `DayFirstSlashShortYear 'DD/MM/YY'`, `MonthFirstSlashShortYear 'MM/DD/YY'`, `DayMonthNameYearShort 'DD MMM YY'`.

- **Outputs:**

| Output | Payload | When it fires |
| --- | --- | --- |
| `onSelected` | `string`, format `YYYY-MM-DDTHH:mm:ss` (e.g. `2026-11-26T00:00:00`; UTC wall time when `convertTimezone`) | A date is chosen in the calendar, or a complete typed date (8 digits) passes the range check. Typing/clearing, programmatic `setValue` and invalid dates do not fire it. Use `control.valueChanges` to see every change. |

- **Built-in validation:** Adds validators to the bound FormControl (replaced, not stacked, on input change; consumer validators are kept). `Validators.required` when `required` is true (the default). `minDate` error `{ requiredMinDate, actualDate, reason }` ("Date cannot be before DD/MM/YYYY") and `maxDate` error (`reason`: "Date cannot be after ...") are always added, because min and max are never undefined (default 100 years back, 20 years forward). A complete typed date outside the range sets `{ invalidFormat: true, reason }` on the control and emits null. Typed input: `maxlength="10"`, delimiters auto-inserted only for numeric formats using `/` or `-`; a date is committed at exactly 8 digits and a strict moment parse. An empty box writes `''` when required, else `null`. Errors are shown by an internal `ck-error` (touched only) plus `minDate`/`maxDate` messages once touched. No weekday or blackout-date rules.
- **Usage in our projects:** Admin app (`src/app/edm/screens/email-distribution/create-distribution-popup/create-distribution-popup.component.html`), 1 use:
```html
<ck-date
    formControlName="scheduledDate"
    label="Scheduled Date"
    [minDate]="minScheduleDate"
    container="body"
    [required]="isScheduleOpen"
    placeholder="DD/MM/YYYY"
></ck-date>
```
```ts
scheduledDate: [null],
scheduledTime: [null],
// group-level: this.scheduleRequiredValidator returns { requireScheduledDate: true } only while the schedule section is open
```
Not used in the public website.
- **When to use / when not to use:** Use for one date per field (due date, start date, date of birth). Use `ck-date-range` for a from-to pair in one control. `ck-date` stores a date only; for date and time pair it with `ck-select-time-picker` or `ck-time` (admin pairs it with `ck-select-time-picker` in two `col-6` columns). Set `[minDate]="'today'"` for future-only dates. Because `required` defaults to true, a form control with no validators becomes required just by adding `ck-date`; pass `[required]="false"` for optional dates (and when the star must follow a flag, bind it like admin does). Numeric formats (`DD/MM/YYYY`, `YYYY-MM-DD`) are the only ones the typing helper supports fully; month-name formats are longer than the 10-character limit, so only choose them if users will pick from the calendar. Pass the value to your API as the string it emits, not as a `Date`. Keyboard users can type; the calendar button has `aria-label="Open date picker"`.
- **Gotchas seen in practice:**
  - Admin passes `placeholder="DD/MM/YYYY"`. `ck-date` has no `placeholder` input; the native input always shows `InputDateFormat`. The attribute does nothing (`.../create-distribution-popup.component.html`).
  - Admin passes `container="body"`. That is the only accepted value and also the default.
  - Admin does a past-date check outside the control (`isScheduleInPast` plus an alert) because `ck-date` only enforces min/max, not "not in the past" unless `minDate` is set. The control has `minDate` set to a Date there, but the extra alert is shown anyway.
  - The default max is 1 January of (year + 20), so a date later in the final year of the window is rejected.
  - `error-text`, `ckCalendarIconUrl`, `acceptNull` and `class` are declared but do nothing visible.
- **Unsure:**
  - UNSURE: Admin runs 22.3.3 and this source is 22.3.4. The `hint`, `tooltip` and `tooltip-placement` inputs match the wiki for 22.3.3, but were not seen in a 22.3.3 build.
  - UNSURE: `container="body"` and `placeholder` on the admin snippet look like leftovers; no source evidence they were ever supported.

---

## `ck-custom-datepicker`: Month and year navigator (internal to ck-date)
- **Class and file:** `CkCustomDatepickerComponent`, `controls/ck-date/ck-custom-datepicker/ck-custom-datepicker.component.ts`. Form control: no. NgModule-declared (`standalone: false`), `OnPush`. It is declared in `CkControlsModule` but NOT in its `exports` array, and it is not exported from `public-api.ts`. It cannot be used from an app template.
- **What it is:** The month and year dropdown strip that `ck-date` places on top of its calendar popup.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `date` | `NgbDateStruct` | none (required in practice) | Month being shown. |
| `minDate` | `NgbDateStruct \| null` | `null` | Disables earlier months and years. |
| `maxDate` | `NgbDateStruct \| null` | `null` | Disables later months and years. |
| `yearOrderBy` | `'asc' \| 'desc'` | `'desc'` | Order of the year list. |
| `navPlacement` | `'top' \| 'bottom'` | `'top'` | Placement of the strip. |

- **Outputs:**

| Output | Payload | When it fires |
| --- | --- | --- |
| `navigate` | `NgbDateStruct` (day always 1) | Previous/next month, a month or year is picked, or arrow keys inside an open dropdown. |

- **Built-in validation:** None. It only disables months and years outside `minDate`/`maxDate`. Year list runs from `minDate.year` (else today minus 100) to `maxDate.year` (else today plus 20).
- **Usage in our projects:** Not used in our reference projects. From the library docs: it is rendered only by `ck-date` through its content template, e.g. `<ck-custom-datepicker [date]="navigationDate" [minDate]="_minDate" [maxDate]="_maxDate" [yearOrderBy]="yearDropdownOrderBy" navPlacement="top" (navigate)="onNavigate($event)">`. Do not copy this into a page.
- **When to use / when not to use:** Never write this tag in a screen. Use `ck-date` (its year order is controlled with `yearDropdownOrderBy`). If you need a different calendar, use `ck-date` or `ck-date-range`.
- **Gotchas seen in practice:** None in usage (neither project uses it). Source: the dropdowns close on any document click outside the strip.
- **Unsure:** None found.

---

## `ck-date-range`: Date range picker
- **Class and file:** `CkDateRangeComponent`, `controls/ck-date-range/ck-date-range.component.ts` (only on `origin/dev`). Form control: yes (CVA, and also provides `NG_VALIDATORS`, so it validates itself). NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`. Exported helper types: `CkDateRangeValue` (`[string, string] | null`) and `CkDateRangeValueFormat` (`'utc' | 'local' | 'date'`).
- **What it is:** A range field with presets (Today, This Month, ...), a dual-calendar popover on desktop and a bottom sheet on phone and tablet (viewport under 992px).
- **Inputs:**

Label and text

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `label` | `string` | `''` | Shown above. Also used in error messages. |
| `placeholder` | `string` | `'Select dates'` | Text when nothing is chosen. |
| `hint` | `string` | `undefined` | Help text under the field. |
| `tooltip` | `string` | `undefined` | Info icon beside the label. |
| `tooltip-placement` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | |
| `limitLabelLength` | `boolean` | `true` | Passed to the inner `ck-error`; labels of 20+ characters become "This field". |
| `customRangeLabel` | `string` | `'Custom Range'` | Label of the manual-pick preset. |
| `locale` | `string` | `'en-AU'` | BCP 47 locale for month and weekday names and displayed dates. |
| `displayFormat` | `Intl.DateTimeFormatOptions` | `{ day: '2-digit', month: 'short', year: 'numeric' }` | How dates are shown in the field. |

Behaviour

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `alignDropdown` | `'left' \| 'right'` | `'left'` | Popover alignment. |
| `clearable` | `boolean` | `false` | Shows a clear button once a range is set. Clearing emits null. |
| `autoApply` | `boolean` | `true` | `false` adds Cancel and Apply buttons. |
| `alwaysShowCalendars` | `boolean` | `false` | Show calendars straight away, not only after "Custom Range". |
| `singleDatePicker` | `boolean` (setter) | `false` | One day only. The value is still `[start, end]` of that day. |
| `weekStartsOn` | `'monday' \| 'sunday' \| 0 \| 1` (setter) | monday | `'sunday'` or `0` gives Sunday, anything else Monday. |
| `isDateDisabled` | `(day: string) => boolean` | `undefined` | Return true for days that cannot be picked. A day is a `YYYY-MM-DD` string. |
| `disabled` | `boolean` (setter) | `false` | Closes the popup when set. |
| `required` | `boolean \| string` (setter) | `false` | Shows the marker and adds a `required` error when empty. `''` and `'true'` count as true. |

Presets and defaults

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `showLastRanges` | `boolean` (setter) | `false` | Adds Last 7 Days, Last 30 Days, Last 90 Days, Last 6 Months. |
| `showNextRanges` | `boolean` (setter) | `false` | Adds Next 30 Days. |
| `range` | `Record<string, [unknown, unknown]> \| null` (setter) | `null` | Custom presets replace the built-in ones. Any accepted date shape per end. |
| `defaultRange` | `string` (setter) | `undefined` | Preset name (case-insensitive) chosen and emitted on load when no value is bound. An unknown name is silently ignored (e.g. "Last 30 Days" without `showLastRanges`). |
| `hidePastDays` | `boolean` (setter) | `false` | Disallows days before today and removes past presets. |
| `hideFutureDays` | `boolean` (setter) | `false` | Disallows days after today. |
| `minDate` | `unknown` (setter) | `null` | Earliest selectable day, any accepted date shape. |
| `maxDate` | `unknown` (setter) | `null` | Latest selectable day. |

Value format and timezone

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `valueFormat` | `'utc' \| 'local' \| 'date'` (setter) | derived from `isUtc` | `utc`: ISO UTC instants covering whole days in the timezone, e.g. `2026-10-31T13:00:00Z` and `2026-11-30T12:59:59Z`. `local`: `2026-11-01T00:00:00` and `2026-11-30T23:59:59`. `date`: `2026-11-01`. Overrides `isUtc`. |
| `isUtc` | `boolean` (setter) | `true` | Shorthand: true gives `utc`, false gives `local`. |
| `timezone` | `string` (setter) | browser timezone (or `CK_DATE_TIME_CONFIG`) | IANA name. Invalid names are ignored. |

- **Outputs:**

| Output | Payload | When it fires |
| --- | --- | --- |
| `rangeClicked` | `[string, string] \| null` | The committed value (same value is sent to the form): a preset is chosen, a range is completed (with `autoApply`), Apply is pressed, the default preset is applied, or the clear button is used. |

- **Built-in validation:** It is its own validator. Error keys: `required` (both ends empty and `required`), `dateRangeIncomplete` ("Please select both a start and an end date"), `dateRangeInvalid` ("Please select a valid date range"), `dateRangeMin` ("Dates cannot be before ...", when the start is before `minDate` or today with `hidePastDays`), `dateRangeMax` ("Dates cannot be after ..."). A reversed value (end before start) is swapped, not rejected. Errors show through an inner `ck-error` once the control is touched (closing the popup marks it touched). No limit on range length, no time of day.
- **Usage in our projects:** Admin app (`src/app/edm/screens/dashboard/edm-dashboard.component.html`), 4 uses, all as filters:
```html
<ck-date-range
    defaultRange="This Month"
    alignDropdown="right"
    [isUtc]="false"
    [required]="false"
    [showLastRanges]="true"
    [hideFutureDays]="true"
    [(ngModel)]="dateRangeValue"
    (rangeClicked)="onRangeClicked($event)"
    (ngModelChange)="onDateRangeChange($event)"
></ck-date-range>
```
Two other admin uses are `formControlName="dateRange"` inside a `[formGroup]` filter form; the TypeScript imports the `CkDateRangeValue` type. Other admin uses add `placeholder="All dates"` (3 uses). Not used in the public website.
- **When to use / when not to use:** Use for report filters, booking periods and any from-to pair that should be one control. Use two `ck-date` controls when the dates are independent or each needs its own error. Use `singleDatePicker` for a one-day filter that should still send a start and end. It does not pick a time of day. For a UTC API send the default (`utc`); with `[isUtc]="false"` (admin) you get local wall-clock strings. When a filter should start with a value, use `defaultRange` and make sure the matching `show...Ranges` flag is on. It has no `formControlName` input; `formControlName`, `[formControl]` and `ngModel` all still work because Angular attaches the form directive to the element. It has no `hasMargin` input, so apply spacing through the host element or the surrounding layout.
- **Gotchas seen in practice:**
  - Admin binds both `[(ngModel)]` and `(ngModelChange)` on the same element in 2 places, so the handler is called in addition to the model update. Use one of them (`edm-dashboard.component.html`).
  - Admin's `defaultRange="Last 6 Months"` only works because `[showLastRanges]="true"` is also set. Without it the preset does not exist and the default is silently ignored.
  - The popup layer is moved into `<body>`, so parent `overflow` or `z-index` will not clip it.
  - `rangeClicked` fires through the same path as the form value change, so it also fires for the initial `defaultRange` after the view is ready.
- **Unsure:**
  - UNSURE: Admin runs 22.3.3. Whether `clearable`, `valueFormat`, `isDateDisabled` and `locale` exist in 22.3.3 is not confirmed (the wiki, written for 22.3.3, lists them).

---

## `ck-time`: Time of day (ngb-timepicker)
- **Class and file:** `CKTimeComponent` (note the capital K), `controls/ck-time/ck-time.component.ts`. Form control: yes (CVA). NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`.
- **What it is:** An hour and minute spinner box (wraps the ng-bootstrap timepicker) that writes a time string.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `label` | `string` | undefined | Shown above when set and `showCkLabel` is true. |
| `showCkLabel` | `boolean` | `true` | |
| `hint` | `string` | `undefined` | Help text under the field. |
| `tooltip` | `string` | `undefined` | Info icon beside the label. |
| `tooltip-placement` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | |
| `error-text` | `string` | `'Please enter <label>'` (set after a tick) | Shown (with `role="alert"`) only when the control is invalid and touched. |
| `required` | `boolean` (setter) | `true` | Shows the `*` only. It does not add a validator (see validation). `null`/`undefined` ignored. |
| `disabled` | `any` (setter) | `false` | `true`, `'true'` or `''` disables. |
| `meridian` | `boolean` (setter) | `true` | 12-hour clock with AM/PM. `false` gives 24-hour. |
| `spinners` | `boolean` (setter) | `true` | Up/down arrows. |
| `time` | `{ hour, minute } \| null` | `{ hour: null, minute: null }` | The internal model; normally set through the form. |
| `placeholder` | `any` (setter) | `''` | Stored but not used. The template placeholder is fixed `HH : MM`. |
| `focus` | `boolean` | `false` | Declared, no effect (the focus code is commented out). |
| `data` | `Array<any>` (setter) | `[]` | Stored, not used. |
| `value` | `any` (setter) | none | Stored in `_value`, not used. |

- **Outputs:** None (use the form control's `valueChanges`).
- **Built-in validation:** None. `required` only shows a star; it does not add `Validators.required`, so add `Validators.required` yourself if the field is mandatory. The value emitted is `HH:mm:00.000Z` (for example `09:30:00.000Z`) or `null` when cleared. `writeValue` expects a string containing `:`; empty values clear the box. The `error-text` appears only if some other validator made the control invalid.
- **Usage in our projects:** Not used in our reference projects. From the library docs:
```html
<ck-time formControlName="startTime" label="Start time"></ck-time>
```
- **When to use / when not to use:** Use when a spinner-style hour and minute input is acceptable and the API expects a time string. Prefer `ck-select-time-picker` for a dropdown of fixed slots (every 15 minutes, min and max limits, built-in `required`); the admin app uses that for schedules. `ck-time` has no min/max and no interval, and the emitted `Z` suffix suggests a UTC time, so check what your API expects before using it for local times. Not suited to durations or time ranges.
- **Gotchas seen in practice:** None in usage (not used). Source quirks: `required` defaults to true yet validates nothing; `placeholder`, `focus`, `data` and `value` do nothing.
- **Unsure:**
  - UNSURE: Whether the `Z` suffix is meant to mark UTC or is only a format. The source does no timezone conversion.

---

## `ck-select-time-picker`: Time dropdown with intervals and limits
- **Class and file:** `CkSelectTimePickerComponent`, `controls/ck-select-time-picker/ck-select-time-picker.component.ts`. Form control: yes (CVA, and provides `NG_VALIDATORS`). NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`. Also exports the interface `TimeOption`.
- **What it is:** A text-box-style dropdown listing times at a fixed interval, with optional min and max times and next-day support for end times.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `formControlName` | `any` | none | Needed so the component can find the control for error display (see gotchas). |
| `label` | `string` | none | Shown above. |
| `hint` | `string` | `undefined` | Help text under the field. |
| `tooltip` | `string` | `undefined` | Info icon beside the label. |
| `tooltip-placement` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | |
| `placeholder` | `string` | `'hh:mm'` | |
| `meridiemCase` | `'upper' \| 'lower'` | `'lower'` | `9:00am` or `9:00AM`. |
| `interval` | `number` (setter) | `15` | Minutes between options. Zero or negative falls back to 15. |
| `minTime` | `string` (setter) | `null` | `HH:mm:ss`, `HH:mm` or `hh:mma`. |
| `maxTime` | `string` (setter) | `null` | Same formats. |
| `minTimeInclusive` | `boolean` | `false` | When false the first option is `minTime` plus one interval. |
| `maxTimeInclusive` | `boolean` | `false` | When false the last option is `maxTime` minus one interval. |
| `isEndTime` | `boolean` | `false` | With `minTime`, options start one interval after it and show a duration hint such as `(30 mins)` or `(1h 30m)`. |
| `allowNextDay` | `boolean` | `false` | With `isEndTime` and `minTime`, the list runs past midnight. |
| `required` | `boolean \| string` (setter) | **`true`** | `''` and `'true'` are true. Anything else is false. |
| `disabled` | `any` (setter) | `false` | Any non-null truthy value disables (so the string `'false'` also disables). |

- **Outputs:**

| Output | Payload | When it fires |
| --- | --- | --- |
| `onSelected` | `string`, `HH:mm:ss` (e.g. `09:15:00`) | An option is chosen from the list. |
| `isNextDay` | `boolean` | An option is chosen; true when it is past midnight. |

- **Built-in validation:** It validates itself through `NG_VALIDATORS`. `{ noSlotsAvailable: true }` when `minTime`/`maxTime` leave no options. `{ required: true }` when `required` (default) and the value is empty. If `minTime` is set, a value at or before it (or before it, with `minTimeInclusive`) gives `errorValue: { requiredMin, isInvalidTime: true }` ("Time must be after 9:00am"). If `maxTime` is set, a value at or after it (or after, with `maxTimeInclusive`) gives `errorValue: { requiredMax, isInvalidTime: true }` ("Time must be before ..."). If the selection falls out of range after an input changes, it is cleared to `''`. Messages show when the control is invalid and touched or dirty; the `required` message comes from `ck-error` ("<label> is required").
- **Usage in our projects:** Admin app (`.../create-distribution-popup.component.html`), 1 use:
```html
<ck-select-time-picker
    formControlName="scheduledTime"
    label="Scheduled Time"
    placeholder="Select time"
    [interval]="15"
    [required]="isScheduleOpen"
></ck-select-time-picker>
```
Paired with `ck-date` (`scheduledDate`) in two `col-6` columns; the required rule is also checked by a group-level validator in the component. Not used in the public website.
- **When to use / when not to use:** Use for appointment, schedule and opening-hour times where fixed slots are fine. For an end time after a start time, set `[isEndTime]="true"` and `[minTime]` to the start value. Use `ck-time` when you need free hour and minute entry. Not for dates (use `ck-date`) or durations. The input is `readonly`, so users pick from the list; typing does not filter in practice. It declares `role="combobox"` with an associated listbox.
- **Gotchas seen in practice:**
  - Admin toggles `[required]="isScheduleOpen"`, the right way to make it optional while a section is closed, because the default is required (`.../create-distribution-popup.component.html`).
  - The control is only found through `formControlName` in a form group. With `[(ngModel)]` the internal `control` stays unset, so the on-screen error messages do not appear even though `validate()` still runs.
  - The list is built at init. A value written before the list exists is held and applied in `ngOnInit`.
  - Value emitted is a 24-hour `HH:mm:ss` string while the box shows `9:15am`.
- **Unsure:**
  - UNSURE: In the source the template input is both `readonly` and has an `(input)` filter handler. The filter code looks unreachable from the keyboard, but this was not tested in a browser.

---

## `ck-dayPicker`: Day-of-week toggle buttons
- **Class and file:** `CkDayPickerComponent`, `controls/ck-day-picker/ck-day-picker.component.ts`. The selector is camel-case: write `<ck-dayPicker>` exactly. Form control: yes (CVA). NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`. Helpers exported: enum `Days` (`Mon 0` to `Sun 6`) and interface `DaysPickerModel { id: string | number; name: string | number; disable?: boolean | null }`.
- **What it is:** A row of buttons (Mon to Sun by default) to pick one or several days.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `label` | `string` | `''` | Shown above. |
| `hint` | `string` | `undefined` | Help text under the field. |
| `tooltip` | `string` | `undefined` | Info icon beside the label. |
| `tooltip-placement` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | |
| `multiple` | `boolean` | `false` | `true` allows several days (value is an array). |
| `formControlName` | `string \| number \| null` | `null` | Also works with `[formControl]` or `ngModel`. |
| `hasMargin` | `boolean` | `true` | `false` adds `fg-no-margin`. |
| `required` | `boolean \| string` (setter) | `false` | Shows `*` and adds `Validators.required` to the control. |
| `days` | `DaysPickerModel[]` | Mon 0, Tue 1, Wed 2, Thu 3, Fri 4, Sat 5, Sun 6 | Replace to change names, ids or disable single days. |
| `value` | `string \| number \| Array` (setter) | none | Initial value. Ignored when `undefined`. |
| `disabled` | `boolean \| string` (setter) | `false` | |

- **Outputs:**

| Output | Payload | When it fires |
| --- | --- | --- |
| `added` | `string \| number` (the day id) | A day is switched on. |
| `removed` | `string \| number` | A day is switched off. |
| `patchValue` | the written value | Every time the form writes a value (`writeValue`), including resets. |

- **Built-in validation:** Only `required`: when `required` is true it adds `Validators.required` and shows `ck-error` once touched (the day buttons also get an error class). When `required` is false it removes `Validators.required` from the control. Value: single mode gives the day id or `null`; `multiple` gives an array of ids.
- **Usage in our projects:** Not used in our reference projects. From the library docs:
```html
<ck-dayPicker formControlName="days" label="Open days" [multiple]="true" [required]="true"></ck-dayPicker>
```
- **When to use / when not to use:** Use for a weekly pattern (opening days, repeat days). Use `ck-checkbox` per item if the options are not days, `ck-select` for a single day when space is tight. Pass your own `days` when ids must match the API (default ids are 0 to 6 with Monday as 0, not the JavaScript Sunday-is-0 convention). Each day is a `ck-button` with `aria-pressed`, inside a `role="group"` named by the label.
- **Gotchas seen in practice:** None in usage (not used). Source quirk: with the default `required` false the component calls `control.removeValidators(Validators.required)` on init, so a `Validators.required` that you set yourself on the FormControl is removed unless you also set `[required]="true"`.
- **Unsure:**
  - UNSURE: The `Days` enum and default ids start Monday at 0. Confirm with the API before sending the ids to a backend that uses Sunday as 0.

---

## `ck-button`: Button
- **Class and file:** `CkButtonComponent`, `controls/ck-button/ck-button.component.ts`. Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `OnPush`.
- **What it is:** A wrapper around a native `<button>` that adds a loading spinner, a disabled state and optional theme classes.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `type` | `string` | `'submit'` | `'submit'`, `'reset'` and `'button'` pass through to the native button. `'cancel'`, `'custom'`, `'default'`, `'upload'` or anything else becomes a native `button`. The value also picks the theme (see `noClass`). |
| `text` | `string` | `''` | Button text. If empty, projected content (`<ck-button>Save</ck-button>`) is shown. |
| `disabled` | `boolean \| string` (setter) | `false` | `true`, `'true'` or `''` disables. |
| `loading` | `boolean` | `false` | Shows a spinner, hides the text, disables the button, sets `aria-busy`. |
| `noClass` | `boolean` | **`true`** | While true, the inner button gets NO CoreKit classes at all. Set `[noClass]="false"` to get `ckBtn` styling. |
| `className` | `string` | `''` | Extra classes added when `noClass` is false. When set, the built-in colour theme is not applied. |
| `btnSize` | `'small' \| 'large' \| 'medium' \| 'fullWidth'` | `'small'` | Adds `small-btn`, `large-btn`, ... only when `noClass` is false. `fullWidth` also stretches the host. |
| `btnOutline` | `boolean \| string \| null` | `false` | Adds `btnOutline` when `noClass` is false. |
| `ariaLabel` | `string \| null` | `null` | Accessible name for icon-only buttons. |
| `ariaPressed` | `boolean \| null` | `null` | Sets `aria-pressed` for toggle-style buttons. |

Theme classes (only when `noClass` is false and no `className`): type `submit`/`upload` gives `btnPrimary`, `cancel` gives `btnDanger`, `button` gives `btnLight`, `default` gives `btnDefault`, others none.

- **Outputs:**

| Output | Payload | When it fires |
| --- | --- | --- |
| `ckClick` | `MouseEvent` | The inner button is clicked. Does not fire while disabled or loading. |

- **Built-in validation:** None. Disable it yourself with `[disabled]="form.invalid || saving"`. The host also gets `ck-btn-inactive` (pointer events off) while disabled or loading.
- **Usage in our projects:** Admin app (168 uses in 68 files), `src/app/admin-users/invite-admin-modal/invite-admin-modal.component.html`:
```html
<ck-button variant="secondary" (ckClick)="cancel()" [disabled]="submitting">Cancel</ck-button>
<ck-button
    variant="primary"
    (ckClick)="send()"
    [disabled]="form.invalid || submitting || rolesLoading"
    [loading]="submitting"
>Send</ck-button>
```
And the no-CoreKit-styling pattern used in all EDM modals (`src/app/edm/screens/contacts/customer-popup/customer-popup.component.html`):
```html
<ck-button [noClass]="true" class="btnSecondary" (ckClick)="close()" [disabled]="loading">Cancel</ck-button>
<ck-button [loading]="loading" [noClass]="true" class="btnPrimary"
    [class.greyBtn]="!canSave" [disabled]="!canSave" (ckClick)="saveCustomer()"
>{{ mode === 'add' ? 'Add Contact' : 'Save' }}</ck-button>
```
The public website does not use `ck-button` (it uses native buttons). The day picker and the CoreKit dialogs use it internally with `[noClass]="true"`.
- **When to use / when not to use:** Use for the primary and secondary actions of a CoreKit screen where loading state matters. Because `noClass` defaults to true, a bare `<ck-button>` has no CoreKit look: either set `[noClass]="false"` with `type` or `className`, or (as our admin app does) style it through `class="btnPrimary"` or the project's own theme. Always set `type="button"` unless the button must submit a `<form>`: with no `type` the inner button is `type="submit"`. Use `ck-add-button` for "+ Add" actions in page headers. Use a native `<a>` or `routerLink` for navigation, not a button. Icon-only buttons need `ariaLabel`.
- **Gotchas seen in practice:**
  - `(click)` and `(ckClick)` are used interchangeably in admin (99 vs 68). `(click)` is the native DOM click on the host element. Prefer `(ckClick)`: it is the library output and is blocked while disabled or loading.
  - `variant="primary|secondary|tertiary"` (116 uses) and `size="sm"` and `title` are used in admin templates. None of these is an input of `ck-button`. They are plain attributes with no effect from the library (the app's own CSS may key off them).
  - `[noClass]="true"` with `class="btnPrimary|btnSecondary"` is used 47 times and is the intended way to style it in that app; `variant` and `[noClass]` are never combined.
  - Stray attributes (`isDirty`, `formErrors`, `canSave`, `length`) copied onto `ck-button` in 3 templates do nothing.
  - `*ngIf` on `<ck-button>` appears 4 times next to the `@if` syntax used elsewhere.
- **Unsure:**
  - MISMATCH: Admin uses `variant`, `size` and `title` on `ck-button` 130+ times; neither the source (`origin/dev`) nor the wiki lists these inputs. Treat them as no-ops unless the project defines CSS for them. Do not generate them for a new project.
  - UNSURE: Whether `(click)` on `<ck-button>` fires while disabled in 22.3.3. In 22.3.4 the host has `pointer-events: none` for that case.

---

## `ck-add-button` (alias `add-button`): Add button
- **Class and file:** `CkAddButtonComponent`, `controls/ck-add-button/ck-add-button.component.ts`. Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Selector `ck-add-button, add-button`. Also exported under the alias class name `AddButtonComponent`. Change detection `Eager`. Exports the constant `CK_ADD_BUTTON_DEFAULT_LABEL = '+ Add New'`.
- **What it is:** A compact "add" action as a text button or an icon-only square button.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `label` | `string \| null` (setter) | `'+ Add New'` (when empty and nothing projected) | Text priority: `label`, then projected content, then the default. A blank string counts as not set. |
| `className` | `string` | `''` | Extra classes on the inner button. |
| `iconUrl` | `string` | `''` | Image/SVG URL. Makes the button icon-only. |
| `iconClass` | `string` | `''` | Icon-font class. Used if `iconUrl` is empty. Makes the button icon-only. |
| `type` | `'button' \| 'submit' \| 'reset'` | `'button'` | |
| `title` | `string` | `''` | Tooltip. For icon-only buttons the label is used when `title` is empty. |
| `ariaLabel` | `string` | `''` | Accessible name. Icon-only buttons fall back to the label, then `'Add'`. |
| `disabled` | `any` (setter) | `false` | `true`, `'true'` or `''`. |
| `loading` | `any` (setter) | `false` | Spinner and disables the button. |
| `addBtnLoading` | `any` (setter) | `false` | Older alias of `loading` (same field). |

- **Outputs:**

| Output | Payload | When it fires |
| --- | --- | --- |
| `clicked` | `MouseEvent \| void` | Click, unless disabled or loading. |
| `ckClick` | `MouseEvent \| void` | Same click, same moment. |

- **Built-in validation:** None. While disabled or loading, clicks are not emitted.
- **Usage in our projects:** Admin app (5 uses, list-page headers; `src/app/edm/screens/contact-groups/edm-contact-groups.component.html`):
```html
<h1 class="header-title">
    Contact Groups
    <ck-add-button label="+ Create" [disabled]="loading" (clicked)="openGroupPopup()"></ck-add-button>
</h1>
```
Convention: placed inside the page `<h1>` next to the heading. Always `label="+ Create"` and `(clicked)`. Not used in the public website.
- **When to use / when not to use:** Use for "add a record" in page headers and list toolbars. Use `ck-button` for every other action (save, cancel, send). Use `iconUrl` or `iconClass` for a square icon button and give it `label` or `ariaLabel`. Bind `(clicked)` or `(ckClick)`, not both: both fire on one click.
- **Gotchas seen in practice:** Admin sets `label` on every use. Source quirk: when `label` is set, projected content is ignored. Use either the attribute or content, not both.
- **Unsure:** None found.

---

## `ck-toasts` and `ToastService`: Toast messages
- **Class and file:** Component `ToastsContainerComponent` (selector `ck-toasts`), `controls/toast-global/toasts-container.component.ts`. Service `ToastService`, `controls/toast-global/toast.service.ts` (`providedIn: 'root'`, signal-backed). Form control: no. The component is NgModule-declared (`standalone: false`) and exported by `CkControlsModule`; the service needs no import except the class. `OnPush`.
- **What it is:** One global host component that renders the toast stack, and a service any code calls to add toasts.
- **Inputs (`ck-toasts`):**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `position` | `'top-right' \| 'top-left' \| 'bottom-right' \| 'bottom-left'` | `'top-right'` | Invalid values fall back to `'top-right'`. Offsets via CSS variables `--ck-toast-offset-top/-bottom/-left/-right` (default 1rem). |
| `defaultDelay` | `number` (ms) | `8000` | Auto-hide time when the toast has no `delay`. |
| `showToastImage` | `boolean` | `true` | Show the icon block. |
| `successToastIcon` | `string \| null` | `null` | Image URL. |
| `infoToastIcon` | `string \| null` | `null` | |
| `warningToastIcon` | `string \| null` | `null` | |
| `errorToastIcon` | `string \| null` | `null` | |
| `deleteToastIcon` | `string \| null` | `null` | Falls back to the toast's own `icon`. |
| `closeToastIcon` | `string \| null` | `null` | When null a "x" character is used. |
| `hasCloseButton` | `boolean` | `true` | |
| `showProgress` | `boolean` | `false` | Progress bar over the delay. |
| `convertIconsToSvg` | `boolean` | `true` | Inlines SVG icons via `appConvertToSvg`. |

- **Outputs:** None on `ck-toasts`.
- **`ToastService` methods:**

| Method | Parameters | Returns | Notes |
| --- | --- | --- | --- |
| `show` | `(textOrTpl: string \| TemplateRef, options?: CkToastOptions)` | `CkToast` | Default `classname: 'Info'`. Options: `classname`, `delay`, `imageUrl`, `icon`, `undoHandler`, `onComplete`. |
| `info` | `(str, delay?)` | `CkToast` | Class `Info`. |
| `success` | `(str, delay?)` | `CkToast` | Class `Success`. |
| `warn` | `(str, delay?)` | `CkToast` | Class `Warning`. |
| `error` | `(message: unknown)` | `CkToast` | Class `Error`. Accepts a string, an `Error` or an HTTP error object. Text may contain HTML; pass only trusted content. No delay argument. |
| `customToast` | `(str, classname, imageUrl?, delay?)` | `CkToast` | Custom class name. |
| `delete` | `(str, undoHandler?, onComplete?, icon?, delay = 5000)` | `CkToast` | Class `Delete` with an Undo button. Undo runs `undoHandler` and skips `onComplete`. Auto-hide or close runs `onComplete`. |
| `undo` | `(toast)` | `void` | Runs the toast's `undoHandler`. |
| `remove` | `(toast)` | `void` | Remove one. |
| `clear` | none | `void` | Remove all. |
| `toasts` | property | readonly signal of `CkToast[]` | `toastList` is a deprecated array getter. |

`error()` text rules: a string is used as is; `null` gives "An error occurred"; an `Error` or object with `message` (and no `status`) gives the message; HTTP status 0 gives "Unable to connect to server"; an HTTP error with an empty body gives "`<statusText or Request failed> (<status>)`"; a 400 ASP.NET validation problem becomes a `<ul>` list; a 400 array body gives "The below email(s) already exist." plus a list; otherwise the first non-empty of the body string, `error`, `message`, `detail` or `title`, else "An error occurred".

- **Built-in validation:** None. Error and warning toasts use `role="alert"` and `aria-live="assertive"`; others use `role="status"` and `aria-live="polite"`. Message text is bound with `[innerHTML]` (Angular sanitises it).
- **Usage in our projects:** Admin app, one host in the main layout (`src/app/shared/app-main-layout/app-main-layout.component.html`):
```html
<ck-toasts
    position="bottom-right" [defaultDelay]="5000"
    [successToastIcon]="'assets/toast/success-icon.svg'"
    [closeToastIcon]="'assets/toast/close-icon.svg'"
    [errorToastIcon]="'assets/toast/error-icon.svg'"
    [warningToastIcon]="'assets/toast/warning-icon.svg'"
    [infoToastIcon]="'assets/toast/info-icon.svg'"
></ck-toasts>
```
```ts
private toast = inject(ToastService);
this.toast.success(AppMessage(AppConstants.Success.Deleted, 'Brand'));
this.toast.error('You cannot delete your own account.');
```
Admin counts: `toast.error(` 351, `toast.success(` 109, `toast.info(` 17, `toast.warn(` 8, always one string. Public website: `<ck-toasts [defaultDelay]="3200" [convertIconsToSvg]="false" />` in a small wrapper component, and `ToastService` in about 24 files (`error(` 43, `warn(` 23, `success(` 18, `info(` 8, `show(` 2), for example `toast.show(message, { classname: 'Error', delay: 5000 })` in an HTTP interceptor (`src/app/core/interceptors/api-response.interceptor.ts`).
- **When to use / when not to use:** Use for short, non-blocking feedback after an action (saved, failed, deleted with undo). Place `<ck-toasts>` once in the root layout and call `ToastService` from anywhere. Use `CkDialogService` when the user must answer or the message must block. Use `ck-error` or `ck-hint` for field-level messages. The website also shows an inline `role="status"` message beside the toast so confirmation is not toast-only; do the same for important results. For an error from an HTTP call, pass the error object to `toast.error(err)`.
- **Gotchas seen in practice:**
  - Website: `toast.show(..., { classname: 'Error' })` is used instead of `toast.error(...)`. It works (the class name is capitalised, matching the helper) but is inconsistent.
  - Website: `ck-toasts` lives in its own wrapper component because importing `CkControlsModule` elsewhere would pull its providers (including `CkDialogService`) into the app shell and shadow an SSR-safe replacement (`app-toasts.component.ts`).
  - Admin passes `aria-live`, `aria-atomic` and `class="ngb-toasts"` attributes to `ck-toasts`. They are plain attributes and have no extra effect (the component sets its own live regions and host class).
  - Source quirk: `delay` of 0 counts as not set (`toast.delay || defaultDelay`). `ToastService.error` has no way to set a delay.
- **Unsure:**
  - Resolved: `position` exists in the installed 22.3.3 typings as well as in 22.3.4, so admin's `position="bottom-right"` is valid.

---

## `ck-error`: Validation message
- **Class and file:** `CKErrorComponent` (note the capital K), `controls/ck-error/ck-error.component.ts`. Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. `OnPush`.
- **What it is:** Shows one prioritised validation message for a form control, once the control is touched.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `control` | `AbstractControl \| null` | none | The control whose errors are shown. |
| `label` | `string` | `''` (message uses "This field") | Field name used in messages. A trailing bracketed hint, colon or asterisk is dropped. |
| `limitLabelLength` | `boolean \| string` | `true` | Labels of 20 or more characters become "This field". Set `false` to keep the full label. |
| `messages` | `CkValidationMessages \| null` | `null` | Per-instance message templates by error key. |
| `errorId` | `string` | `ck-error-<n>` | DOM id, for `aria-describedby`. |
| `forceVisible` | `boolean` | `false` | Show as soon as there is an error, even if untouched. |
| `type` | `string` | `''` | `'email'`, `'tel'`, `'password'` change the `pattern` message. |
| `prefix` | `string` | none | Its length is subtracted from length figures in `minlength`/`maxlength` messages. |

- **Outputs:** None.
- **Built-in validation:** It validates nothing; it only displays. Visible when the control is touched, or after submit when `CK_VALIDATION_CONFIG.showErrorsOnSubmit` is on (default off), or with `forceVisible`. Message priority: `required`, `minlength`, `maxlength`, `min`, `max`, `email`, `invalidFormat` with `reason`, `whitespace`, `mustMatch`, `confirmedValidator`, `invalidTFN`, `invalidABN`, `pattern`, `integer`, `decimal`, `phone`, `url`, `fileType`, `fileSize`, then any custom error that has a `message` string or a configured template. Default texts include "`<label>` is required", "Please enter valid email address", "`<label>` should contain at least N characters (currently M)" and "`<label>` field is invalid" (pattern). Override globally with `provideCkValidationConfig({ messages })` or per field with `[messages]`.
- **Usage in our projects:** Not used directly in our reference projects (the admin record lists it under "not used"; the CoreKit controls use it internally). From the library docs:
```html
<ck-error [control]="form.controls.name" label="Name"></ck-error>
```
- **When to use / when not to use:** Use under a custom or native field so its messages match CoreKit controls. Do not add it under `ck-input`, `ck-date`, `ck-select-time-picker` and similar; they already include one. For a custom validator, return an object with a `message` string (for example `{ clash: { message: 'Name already used' } }`) and it is shown. Use `ck-hint` for permanent help text; use a toast for server-side failures.
- **Gotchas seen in practice:** Not used in our projects. Source: error text is prefixed with `* `. Disabled controls have no errors, so nothing shows.
- **Unsure:**

---

## `ck-hint`: Help text under a field
- **Class and file:** `CkHintComponent`, `controls/ck-hint/ck-hint.component.ts` (only on `origin/dev`). Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. `OnPush`.
- **What it is:** Small muted help text shown under a field. Nothing is rendered when `text` is empty.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `text` | `string \| null \| undefined` | `undefined` | The hint. |
| `hintId` | `string` | `ck-hint-<n>` (auto) | DOM id, for `aria-describedby`. |

- **Outputs:** None.
- **Built-in validation:** None.
- **Usage in our projects:** Admin app, 1 use (`src/app/settings/settings-page/settings-page.component.html`), under an upload tile and only when the slot has a hint:
```html
@if (slot.hint) { <ck-hint [text]="slot.hint"></ck-hint> }
```
Not used in the public website.
- **When to use / when not to use:** Use beside a non-CoreKit field or a custom block. On CoreKit controls (`ck-date`, `ck-date-range`, `ck-time`, `ck-select-time-picker`, `ck-dayPicker` and others) use their own `hint` input instead; they render `ck-hint` for you. Use `ck-error` for validation messages, not `ck-hint`.
- **Gotchas seen in practice:** The `@if (slot.hint)` guard in admin is not needed, as the component renders nothing for empty text.
- **Unsure:**

---

## `ck-info-tooltip`: Info icon with tooltip
- **Class and file:** `CkInfoTooltipComponent`, `controls/ck-info-tooltip/ck-info-tooltip.component.ts` (only on `origin/dev`). Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Exports the type `CkTooltipPlacement = 'top' | 'bottom' | 'start' | 'end'`.
- **What it is:** An (i) icon that shows a tooltip on hover, focus or click. Nothing is rendered when `text` is empty.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `text` | `string \| null \| undefined` | `undefined` | The tooltip text. Also used as the icon's `aria-label`. |
| `placement` | `CkTooltipPlacement` | `'top'` | Where the tooltip opens. |

- **Outputs:** None. Clicks on the icon are stopped (`preventDefault` and `stopPropagation`) so a surrounding `<label>` does not focus its field.
- **Built-in validation:** None.
- **Usage in our projects:** Admin app, 1 direct use (`src/app/shared/cms-page/cms-page.component.html`), inside a hand-written label:
```html
<label class="hLabel">OG Image <ck-info-tooltip [text]="seoTooltips.ogImage"></ck-info-tooltip></label>
```
The same app passes tooltip copy to `[tooltip]` on `ck-input`, `ck-textarea` and `ck-toggle` (21 uses), with the texts in one constant (`src/app/shared/seo/seo-field-tooltips.ts`).
- **When to use / when not to use:** Use for a short explanation next to a label that is not on a CoreKit control. On CoreKit controls prefer their `tooltip` and `tooltip-placement` inputs. Do not hide essential instructions in a tooltip (touch users need a tap, and the text is not visible by default); use `hint` for that. Keep the text short; it is also the aria-label.
- **Gotchas seen in practice:** Non-CoreKit fields reuse `<label class="hLabel">` to match the CoreKit look (`cms-page.component.scss`).
- **Unsure:**

---

## `ck-dialog`: Alert dialog (info, success, warning, error)
- **Class and file:** `DialogComponent`, `dialogs/dialog/dialog.component.ts`. Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`. It uses `NgbActiveModal`, so it only works inside a modal.
- **What it is:** The alert body used by `CkDialogService.info`, `success`, `warn` and `error`: icon, title, message and one button.
- **Inputs** (normally set on `componentInstance` by the service, not as tag attributes):

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `message` | `string` | `''` | Rendered with `[innerHTML]` (Angular sanitises it). |
| `title` | `string` | `''` | The constructor fills it from `ENVIRONMENT.projectName`, else `document.title`; the service then sets it to the title passed in. |
| `variant` | `'info' \| 'error' \| 'success' \| 'warn'` | `'info'` | Icon and accent colour. |
| `buttonName` | `string` | `'Close'` | Label of the single footer button (the service does not change it). |
| `headerClass` | `string` | `''` | |
| `bodyClass` | `string` | `''` | |
| `footerClass` | `string` | `''` | |
| `headerTemplate` | `TemplateRef \| null` | `null` | When set, the component drops the frame and uses a free-form header, body and footer layout. |
| `bodyTemplate` | `TemplateRef \| null` | `null` | Replaces the message. |
| `footerTemplate` | `TemplateRef \| null` | `null` | Replaces the default button. |

- **Outputs:** None. Methods `close()` (`activeModal.close(true)`) and `dismiss()` (`activeModal.dismiss('cancel')`).
- **Built-in validation:** None.
- **Usage in our projects:** Not used directly in our reference projects. Admin uses its own confirm component with `CkDialogService.open`; the website only stubs the service for SSR. From the library docs (service call that opens it):
```ts
this.dialogs.success('Order placed');
this.dialogs.error(httpError);
```
- **When to use / when not to use:** Do not place `<ck-dialog>` in a template. It injects `NgbActiveModal`, which only exists inside an opened modal, so a plain tag fails at runtime (NullInjectorError). Always open it with `CkDialogService.info/success/warn/error`. For your own dialog content use `CkDialogService.open(YourComponent, options)` and build it with `ck-dialog-frame`. For non-blocking results use a toast.
- **Gotchas seen in practice:** None in usage. Source: a `headerTemplate` switches to a different layout, so a custom header loses the frame, icon and close button.
- **Unsure:**
  - UNSURE: "A plain tag fails with NullInjectorError" is inferred from the source (`NgbActiveModal` injected in the constructor) and from `NgbActiveModal` having no root provider in ng-bootstrap; no project places the tag so it was not run.

---

## `ck-dialog-frame`: Shared dialog layout
- **Class and file:** `CkDialogFrameComponent`, `dialogs/dialog-frame/dialog-frame.component.ts` (only on `origin/dev`). Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`. Does not need `NgbActiveModal`.
- **What it is:** The layout shell for every CoreKit dialog: icon, title and close button in the header, projected body, projected footer.
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `tone` | `'info' \| 'error' \| 'success' \| 'warn' \| 'confirm' \| 'delete'` | `'info'` | Icon and accent colour. Type `CkDialogTone`. |
| `title` | `string` | `''` | Header text. The `h2` has the fixed id `ck-dialog-title`. |
| `showIcon` | `boolean` | `true` | |
| `showClose` | `boolean` | `true` | Header close button. |
| `hasFooter` | `boolean` | `true` | `false` hides the footer slot; projected footer content is then not shown. |

- **Outputs:**

| Output | Payload | When it fires |
| --- | --- | --- |
| `closed` | `void` | The header close button is clicked. You must close the modal yourself. |

- **Built-in validation:** None.
- **Usage in our projects:** Not used in our reference projects (admin builds its own modal shell with a local `ck-modal-layout`; the website has hand-written modals). From the library docs (the source template of `ck-confirm-dialog`, trimmed):
```html
<ck-dialog-frame tone="confirm" [title]="title" (closed)="cancel()">
    <div class="message" [innerHTML]="message"></div>
    <div ckDialogFooter class="ck-dialog__actions d-flex">
        <button type="button" class="ck-dialog__btn ck-dialog__btn--secondary" (click)="cancel()">Cancel</button>
        <button type="button" class="ck-dialog__btn ck-dialog__btn--primary" (click)="confirm()">Confirm</button>
    </div>
</ck-dialog-frame>
```
- **When to use / when not to use:** Use as the template root of a component you open with `CkDialogService.open(..., { windowClass: 'ck-dialog-window' })` when you want the CoreKit dialog look. Put footer buttons in a `<div ckDialogFooter>`. Do not use it as a page layout or as a standalone panel. The fixed title id means only one CoreKit dialog should be open at a time (nested dialogs share the id).
- **Gotchas seen in practice:** None in usage. Source: `open()` does not add the `ck-dialog-window` class; add it through `windowClass` yourself.
- **Unsure:**
  - UNSURE: Whether the 22.3.3 package (used by admin) already has this component; the wiki says so. Admin does not use it.

---

## `ck-confirm-dialog`: Yes and no confirmation
- **Class and file:** `ConfirmDialogComponent`, `dialogs/confirm-dialog/confirm-dialog.component.ts`. Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`. Uses `NgbActiveModal`.
- **What it is:** A small confirmation body with a Cancel button and a primary confirm button, built on `ck-dialog-frame` (tone `confirm`).
- **Inputs** (set on `componentInstance` by the service):

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `message` | `string` | `''` | HTML via `[innerHTML]` (sanitised). |
| `title` | `string` | `''` | The service passes `projectName` or `document.title` unless you give one. |
| `buttonName` | `string` | `'Confirm'` | Primary button. Focused first. |
| `closeButtonName` | `string` | `'Cancel'` | |

- **Outputs:** None. `confirm()` closes the modal with `true`; `cancel()` (Cancel button, header close, Escape) dismisses it with `'cancel'`.
- **Built-in validation:** None.
- **Usage in our projects:** Not used in our reference projects. Admin writes its own `ConfirmDialogComponent` and opens it through `CkDialogService.open` (47 uses) instead of using this one. From the library docs:
```ts
if (await this.dialogs.confirmAsync('Send the invoice?', { buttonName: 'Send' })) { this.send(); }
```
- **When to use / when not to use:** Call `CkDialogService.confirm` or `confirmAsync`; do not place `<ck-confirm-dialog>` in a template, because it needs `NgbActiveModal` from an opened modal. Use `deleteAsync` for destructive actions and `beforeUnloadAsync` for unsaved changes. If the confirmation needs custom fields, build your own component and open it with `CkDialogService.open`, as admin does.
- **Gotchas seen in practice:** Admin avoids this dialog and writes a local one so it can add `confirmLabel` and `confirmVariant = 'danger'` (`src/app/shared/confirm-dialog/confirm-dialog.component.html`). The CoreKit one only has the four inputs above.
- **Unsure:** None found.

---

## `ck-delete-dialog`: Delete confirmation
- **Class and file:** `DeleteDialogComponent`, `dialogs/delete-dialog/delete-dialog.component.ts`. Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`. Uses `NgbActiveModal`.
- **What it is:** A destructive-action confirmation (tone `delete`) where focus starts on Cancel so Enter does not delete by accident.
- **Inputs** (set on `componentInstance` by the service):

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `message` | `string` | `''` | HTML via `[innerHTML]` (sanitised). |
| `title` | `string` | `'Delete'` | |
| `buttonName` | `string` | `'Delete'` | Primary (confirm) button. |
| `closeButtonName` | `string` | `'Cancel'` | Focused first. |

- **Outputs:** None. `confirm()` closes with `true`; `cancel()` dismisses with `'cancel'`.
- **Built-in validation:** None.
- **Usage in our projects:** Not used in our reference projects (admin uses its own confirm component for deletes, with title "Delete Admin" and `confirmVariant = 'danger'`). From the library docs:
```ts
if (await this.dialogs.deleteAsync(`Delete ${item.name}?`, { title: 'Delete product' })) { this.api.delete(item.id); }
```
- **When to use / when not to use:** Use `CkDialogService.delete` or `deleteAsync` for any delete. Do not place the tag in a template. For a delete that can be undone, a `ToastService.delete(...)` toast with Undo is friendlier than a dialog. Keep the message specific, naming what is deleted.
- **Gotchas seen in practice:** Admin never uses the CoreKit delete dialog (all delete confirms go through its own component, `src/app/admin-users/admin-users.component.ts`). That means projects built from this catalogue will differ from admin here.
- **Unsure:** None found.

---

## `ck-before-unload-dialog`: Discard changes
- **Class and file:** `BeforeUnloadDialogComponent`, `dialogs/before-unload-dialog/before-unload-dialog.component.ts`. Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`. Uses `NgbActiveModal`. Exports `BeforeUnloadConfirmResult = 'discard'`.
- **What it is:** A "Discard changes?" confirmation (tone `warn`) for unsaved work. Focus starts on Cancel.
- **Inputs** (set on `componentInstance` by the service):

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `message` | `string` | `''` | HTML via `[innerHTML]` (sanitised). |
| `title` | `string` | `'Discard Changes?'` | |
| `buttonName` | `string` | `'Discard'` | Confirm button. |
| `closeButtonName` | `string` | `'Cancel'` | Stay on the page. |

- **Outputs:** None. `confirm()` closes with the result `'discard'`; `cancel()` dismisses with `'cancel'`.
- **Built-in validation:** None. It does not detect dirty state; your guard decides when to open it.
- **Usage in our projects:** Not used in our reference projects. Admin has its own helper (`confirmPopupDismiss` in `src/app/edm/helpers/ck-compat.ts`, a comment says it is the app's own and not CoreKit's) that shows the app's "Discard Changes?" dialog and is used as a modal `beforeDismiss` and in a `canDeactivate` guard. From the library docs:
```ts
canDeactivate(): Promise<boolean> | boolean {
  return this.form.dirty ? this.dialogs.beforeUnloadAsync('You have unsaved changes.') : true;
}
```
- **When to use / when not to use:** Use `CkDialogService.beforeUnload` or `beforeUnloadAsync` in route guards and modal `beforeDismiss` when a form is dirty. Do not place the tag. The dialog opens with `keyboard: false`, so Escape does not dismiss it. `beforeUnload`'s `yesFn` receives `'discard'`. This only covers in-app navigation; it does not hook the browser's own tab-close prompt (`beforeunload` window event).
- **Gotchas seen in practice:** Admin's popups pass a `beforeDismiss` function to `CkDialogService.open` that returns the popup's `canDeactivate()`, so Escape or a backdrop click triggers the discard prompt (`confirmPopupDismiss`, `src/app/edm/helpers/ck-compat.ts`).
- **Unsure:** None found.

---

## `CkDialogService`: Open dialogs from code
- **Class and file:** `CkDialogService`, `dialogs/dialog.service.ts`. `providedIn: 'root'`; also listed in the `CkControlsModule` providers. Form control: no. Wraps `NgbModal` (so `NgbModule` is needed; `CkControlsModule` includes it). Optional `ENVIRONMENT` token: its `projectName` is the default title; otherwise `document.title` when `document` exists; otherwise `'App'`. Import `import { CkDialogService } from '@ck-core/ck-controls';` and inject it.
- **What it is:** The service that opens every CoreKit dialog (confirm, delete, discard, alerts) and any custom component or template in a modal.
- **Methods:**

| Method | Parameters (defaults) | Returns | Notes |
| --- | --- | --- | --- |
| `confirm` | `(message, yesFn?, noFn?, title = default title, buttonName = 'Confirm', closeButtonName = 'Cancel')` | `NgbModalRef` | Small (`size: 'sm'`) confirm dialog. `yesFn` runs on close (confirm), `noFn` on dismiss. |
| `confirmAsync` | `(message, options?: CkConfirmDialogOptions)` | `Promise<boolean>` | `true` on confirm, `false` on dismiss. Options: `title`, `buttonName`, `closeButtonName`, `yesFn`, `noFn`. |
| `delete` | `(message, yesFn?, noFn?, title = 'Delete', buttonName = 'Delete', closeButtonName = 'Cancel')` | `NgbModalRef` | Delete-styled; focus on Cancel. |
| `deleteAsync` | `(message, options?)` | `Promise<boolean>` | Promise form of `delete`. |
| `beforeUnload` | `(message, yesFn?: (res: string) => void, noFn?, title = 'Discard Changes?', buttonName = 'Discard', closeButtonName = 'Cancel')` | `NgbModalRef` | `keyboard: false`. `yesFn` receives `'discard'`. |
| `beforeUnloadAsync` | `(message, options?)` | `Promise<boolean>` | Also calls `options.yesFn` / `options.noFn`. |
| `open` | `(content: any, options: NgbModalOptions = {})` | `NgbModalRef` | Any component or template. Defaults `centered: true`, `scrollable: true`, `keyboard: true`, `backdrop: 'static'`; your options override them. Does not add `ck-dialog-window`. |
| `info` | `(message, title = default title, callback?, autoclose = false, autoCloseMs = 3000)` | `NgbModalRef` | Info alert. |
| `success` | `(message, title = 'Success', callback?, autoclose = false, autoCloseMs = 3000)` | `NgbModalRef` | |
| `warn` | `(message, title = 'Warning', callback?)` | `NgbModalRef` | No auto-close. |
| `error` | `(message: unknown, title = 'Error', callback?, autoClose = false, autoCloseMs = 3000)` | `NgbModalRef` | Accepts a string, `Error` or HTTP error object; a title from the server overrides `title`. |
| `dismissAll` | `(reason?)` | `void` | Dismisses every open modal. |

How they are opened: the built-in dialogs use `backdrop: 'static'`, `centered: true`, `ariaLabelledBy: 'ck-dialog-title'` and window class `ck-dialog-window <variant>`. The returned `NgbModalRef` has `componentInstance`, `result` (a promise: resolved on `close`, rejected on `dismiss`), `close()` and `dismiss()`. Alerts run the single `callback` on both close and dismiss. Components opened with `open` get `NgbActiveModal` injected and call `activeModal.close(value)` or `.dismiss()`.

- **Outputs:** None (use the returned `NgbModalRef.result`).
- **Built-in validation:** None.
- **Usage in our projects:** Admin app (113 references, `src/app/admin-users/admin-users.component.ts`): a custom confirm component opened through `open`:
```ts
const modal = this.dialogSvc.open(ConfirmDialogComponent, {
    centered: true, backdrop: 'static', windowClass: 'confirm-dialog-modal',
});
modal.componentInstance.title = 'Delete Admin';
modal.componentInstance.message = 'Are you sure you want to delete this admin user?';
modal.componentInstance.confirmLabel = 'Delete';
modal.result.then((confirmed: boolean) => { if (confirmed) { /* delete */ } });
```
Popups use `open(PopupComponent, { size: 'lg', windowClass: 'openModal edm-modal', beforeDismiss })`, set inputs on `componentInstance`, then `modal.result.then(() => this.getGroups()).catch(() => this.getGroups())`; the popup injects `NgbActiveModal` and calls `activeModal.close(true)`. Admin counts: 54 `dialogSvc.open(` plus 23 `dialog.open(`, none of `confirm`, `delete`, `info`, `error`. Public website: used only as an SSR stub (see below); no dialog is opened in the browser build.
- **When to use / when not to use:** Use the service for every dialog. Do not put `<ck-dialog>`, `<ck-confirm-dialog>`, `<ck-delete-dialog>` or `<ck-before-unload-dialog>` tags in a template: they depend on `NgbActiveModal`, which only exists in an opened modal. Choose by need: confirm, `confirmAsync`; delete, `deleteAsync`; unsaved changes, `beforeUnloadAsync`; message, `info`, `success`, `warn`, `error`; your own form or content, `open`. Prefer the `*Async` methods in async code. If an `await` result of `false` is the "no" path, you need no `try/catch`; with `ref.result` always add a rejection handler (`.then(ok, () => {})`), because a dismissed dialog rejects. Use a toast for non-blocking feedback.
- **SSR caveat:** The public website (server-rendered) replaces the service on the server with a no-op stub (`{ provide: CkDialogService, useClass: SsrCkDialogService }` in `app.config.server.ts`), because its comment says the library's `CkDialogService` read `document.title` in a field initializer, which crashes Angular SSR. The stub implements `confirm`, `delete`, `beforeUnload`, `open` (returns `{ result: Promise.resolve(), close, dismiss, componentInstance: {} }`), `info`, `error`, `success` and `warn`. It also keeps `CkControlsModule` providers out of the app shell (the module also provides the service) and sets `ENVIRONMENT` only on the form-module injector. The library guards `typeof document` in 22.3.3 (checked in an installed 22.3.3 build) and in 22.3.4, so this stub is only needed on 22.3.2 and older. For an SSR project on 22.3.3 or newer, `CkDialogService` can be used as it is.
- **Gotchas seen in practice:**
  - Admin shares one modal stack: popups opened by `CkDialogService` are closed with ng-bootstrap's `NgbActiveModal`, not a CoreKit type.
  - Admin's unit tests stub `dialogSvc.open` to return `{ componentInstance, result }` (`src/app/feedback/feedback-list/feedback-list.component.spec.ts`).
  - Admin passes `beforeDismiss: () => boolean | Promise<boolean>` for dirty popups (a standard `NgbModalOptions` field).
  - `confirm`, `delete` and `beforeUnload` use `backdrop: 'static'`; clicking outside does nothing. Alerts with `autoclose = true` close after `autoCloseMs` and clear their timer if closed earlier.
  - The message argument is HTML bound with `[innerHTML]`; Angular sanitises it, so do not pass untrusted markup expecting it to run.
- **Unsure:**
  - Resolved: the library guards `typeof document` in both 22.3.3 (checked in an installed build) and 22.3.4. The website runs 22.3.2, which is where its comment and stub apply.
  - UNSURE: The wiki says defaults come from `ENVIRONMENT.projectName`, which the website provides on a form-module injector rather than the root injector; behaviour when the token is on a child injector only was not checked.

---

## `cy-history`: Created and modified stamp
- **Class and file:** `HistoryComponent` (selector `cy-history`, not `ck-history`), `controls/history/history.component.ts`. Form control: no. NgModule-declared (`standalone: false`), exported by `CkControlsModule`. Change detection `Eager`. Exports the interface `CkHistoryModel`.
- **What it is:** A read-only audit line pair: "Created by X on date" and "Last updated by Y on date".
- **Inputs:**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `model` | `CkHistoryModel \| null` (setter) | `null` | `{ CreatedOn, CreatedByName, ModifiedOn, ModifiedByName }`. `CreatedOn` and `ModifiedOn` are treated as UTC and converted to local `Date`s on a copy (the object you pass is not changed in 22.3.4). With no model nothing is rendered. |

- **Outputs:** None.
- **Built-in validation:** None. Dates are shown as `dd/MM/yyyy hh:mm a` in the browser's local time.
- **Usage in our projects:** Not used in our reference projects. From the library docs:
```html
<cy-history [model]="record"></cy-history>
```
```ts
record = { CreatedOn: '2026-11-01T02:00:00Z', CreatedByName: 'Acme Admin', ModifiedOn: '2026-11-20T05:30:00Z', ModifiedByName: 'Acme Admin' };
```
- **When to use / when not to use:** Use at the bottom of an edit form to show who created and last changed a record, when your API returns those four property names (PascalCase). Do not use it if your API uses camelCase or other names; map the data first. It is not an audit log (one row only). The labels are fixed English text and the date format is fixed.
- **Gotchas seen in practice:** None in usage. Source: if `ModifiedOn` is empty the second line still prints "Last updated by ... on" with a blank date.
- **Unsure:**

---

# Part C: setup, layout, services, validators and conventions

Evidence tags used below.

- **SRC** = verified in the CoreKit dev-branch source, version 22.3.4 (the library `src/lib`; paths below are relative to `src/lib`). This is the truth for this file.
- **WIKI** = the maintainers' own wiki in that repo (`wiki`), checked against SRC. Where SRC and WIKI agree, only SRC is cited.
- **USE** = seen in the two reference projects (admin app on 22.3.3, public website on 22.3.2). Because both are older than 22.3.4, a USE-only behaviour is noted as such.


---

## Setting the library up in an app

- **Package:** `@ck-core/ck-controls`, from the CoreKit feed (`publishConfig.registry`). The developer's own `.npmrc` holds the credentials; never copy them into a project.
- **Library style:** every component, directive and pipe is `standalone: false` and declared in the NgModule `CkControlsModule` (`ck-controls.module.ts`). There are no standalone components to import one by one. Side navigation is a second module, `SideNavModule`, which is not part of `CkControlsModule`. A standalone component imports the module in its `imports` array (website: `imports: [CkControlsModule]` in its toasts wrapper).
- **Peer dependencies (SRC `package.json`):** Angular `^22.3.0`, `@ng-bootstrap/ng-bootstrap ^21`, `@popperjs/core`, `bootstrap ^5.3.8`, `bootstrap-icons ^1.13.2`, `font-awesome`, `angular-font-awesome`, `angular-moment`, `moment`, `moment-timezone ^0.6.0`, `dayjs`, `guid-typescript`, `crypto-js`, `ngx-daterangepicker-material ^22.6.1`, `@ck-core/ck-auth`, `rxjs ^7.8`, `zone.js`. Bootstrap Icons CSS is needed for the side-nav toggle and arrows (WIKI).

### What `CkControlsModule` does (SRC `ck-controls.module.ts`)

- **Declares and exports** all controls, dialogs (including `CkDialogFrameComponent`), toasts, history, `ClickOutsideDirective`, `InputMaskDirective`, `ConvertToSvgDirective`, `InlineSvgDirective`, `AnimateNumberDirective`, and the pipes `TruncatePipe`, `SafeHTMLPipe`, `InitialMakerPipe`, `UtcToLocalTimePipe`. Declared but not exported (internal): `CkCustomDatepickerComponent`, `CkTreeViewComponent`.
- **Imports** `CommonModule`, `FormsModule`, `NgbModule`, `ReactiveFormsModule` but does not re-export the two forms modules. The app (or its `SharedModule`) must import `ReactiveFormsModule`/`FormsModule` itself to use `[formGroup]` or `[(ngModel)]`. The admin `SharedModule` exports `CkControlsModule`, `FormsModule`, `ReactiveFormsModule` and `NgbModule` together (USE).
- **Providers in the module:** `Helpers`, `StorageService`, `CkDialogService`, `SvgService`, `DateService`, `DateHelper`, `DatePipe`.
- **Providers NOT in the module (all `providedIn: 'root'`):** `ToastService`, `ViewportService`, `TagsService`, `NavService`, `CkDateTimeService`, `DateFormatService`; the tokens `CK_DATE_TIME_CONFIG` and `CK_VALIDATION_CONFIG` have root factories with defaults.
- `NgbDateCustomParserFormatter` is `@Injectable()` with no `providedIn`. `ck-date` provides it itself (in the component's own `providers`, as the `NgbDateParserFormatter`), so an app does not need to provide it.

### Two ways to import

```ts
// 1. Root module, once: also provides the ENVIRONMENT token
@NgModule({
  imports: [
    CkControlsModule.forRoot({
      apiUrl: environment.apiUrl,
      defaultImage: { profile: '', default: '' },
      projectName: 'Acme',
      apiAuthentication: { header: 'Authorization', key: '' },
    }),
    SideNavModule,   // only for ck-side-nav / app-side-nav-item
  ],
})
export class AppModule {}

// 2. Feature or shared module
@NgModule({ imports: [CkControlsModule], exports: [CkControlsModule] })
export class SharedModule {}
```

The admin app uses form 2 (83 files, via `SharedModule`) and provides the token directly in `app.module.ts` providers: `{ provide: ENVIRONMENT, useValue: environment }`, next to `{ provide: CK_AUTH_CONFIG, useValue: environment }` (USE). So `forRoot` is not required; any provider for `ENVIRONMENT` works.

### ENVIRONMENT token and config

| Item | Detail | Source |
| --- | --- | --- |
| `ENVIRONMENT` | `InjectionToken<any>`, no default; nothing provides it except `forRoot(config)` or your own provider | `environment/environment.token.ts` |
| `CkControlsConfig` | `apiUrl: string`, `defaultImage: { profile; default }`, `projectName: string`, `apiAuthentication: { header: string; key: String }`, all required | `environment/CKControlsConfig.modal.ts` |
| `CkBlobConfig` | Interface only: `{ BlobConfig: { privateContainer, publicContainer, accountName, blobApiUrl } }`. Nothing in SRC injects it | `environment/CKBlobConfig.modal.ts` |
| `ValidationRule` | `{ Postcode: 4, Email: 255, Mobile: 13 }` (legacy limits used by `ck-input`) | `config/config.ts` |
| `ValidationError` | Default message templates for `ck-error` (see validation config below) | `config/config.ts` |

Who needs `ENVIRONMENT` (SRC):

| Consumer | Needs it? |
| --- | --- |
| `StorageService` | Yes, `@Inject(ENVIRONMENT)` not optional. It is in the module's `providers`, so it is created only when something injects it. `ck-upload` injects it with `{ optional: true }` in 22.3.4, so a missing token only breaks uploads that fall back to it |
| `CkDialogService` | No (`@Optional`): `projectName`, else `document.title` (guarded by `typeof document`), else `'App'` |
| `TagsService` | No (`@Optional`): fallback config when `TAGS_CONFIG` is absent |

### Config tokens (SRC)

| Token | What it does |
| --- | --- |
| `CK_VALIDATION_CONFIG`, `provideCkValidationConfig({ constraints, messages, showErrorsOnSubmit })` | Default length/range limits per field kind and message templates for `ck-error`. See "Validation config" below |
| `CK_DATE_TIME_CONFIG`, `provideCkDateTimeConfig({ timezone })` | App-wide default IANA timezone for date controls and `CkDateTimeService`. Default `{}` (browser zone) |
| `CK_UPLOAD_CONFIG`, `CkUploadConfig` | App-wide `ck-upload` wiring. See "Upload config" below |
| `TAGS_CONFIG`, `TAGS_HTTP` | Config and HTTP client for `TagsService` |
| `CK_AUTH_CONFIG` (not this library) | `@ck-core/ck-auth`; admin provides `environment` for it |

### Global styles and theme variables

SRC ships these style assets (`ng-package.json`): `ck-theme.scss`, `ck-typography.scss`, `ck-spacing.scss`, `ck-dropdown.scss`, `ck-dropdown-global.scss`, `ck-date-picker-global.scss`, `ck-field-icon.scss`, `_ck-variables.scss`, `_ck-mixins.scss`.

- `ck-theme.scss` is a `:root { ... }` block of `--ck-control-*` variables (border colour `#f2f2f2`, border width `1px`, radius `10px`, font size `14px`, height `40px`, label colour/size, focus border, disabled background, error border `#dd6b6a`, bottom margin `15px`, plus `--ck-control-dropdown-*` and `--ck-control-calendar-*` families). Override them on `:root` or an ancestor; never edit `node_modules`.
- WIKI typical import:

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss';
@use '@ck-core/ck-controls/src/lib/styles/ck-dropdown-global.scss';
@use '@ck-core/ck-controls/src/lib/styles/ck-date-picker-global.scss';
```

  **Checked:** the wiki's short form (`@ck-core/ck-controls/ck-theme.scss`) does not exist in the installed package. The installed 22.3.3 package ships the files at `src/lib/styles/` (`ck-theme.scss`, `ck-dropdown-global.scss`, `ck-date-picker-global.scss`, `ck-typography.scss`, `ck-spacing.scss`, `ck-field-icon.scss`, and the partials `_ck-variables.scss` and `_ck-mixins.scss`), and a project that builds with it uses the `@use` lines above. Use those paths.
- Side-nav theming uses `--ck-side-nav-*` and `--ck-nav-*` variables (WIKI lists them). Admin sets `--ck-nav-icon-size`, `--ck-nav-padding-x`, `--ck-nav-indent`, `--ck-nav-guide-x`, `--ck-nav-guide-active` in `src/ck-controls.scss` (USE).
- Real projects layer their own overrides: admin `src/ck-controls.scss`; website `src/styles/ck-controls.scss` (sets `--input-border-color`, `--input-height`, `--ckLabel-font-size`, `--ckError-border-color`, `--SubMenu*`, forces `display: block; width: 100%`, resets `.form-group { margin-bottom: 0 }`). Both use `::ng-deep` and some `!important`.

### One-time app pieces

- `<ck-toasts>` once in the main layout, plus `ToastService` anywhere.
- `HttpClient` must be provided for `ck-upload`, `StorageService`, `SvgService` (url icons) and `TagsService`.
- A Router must exist: `NavService`, `SideNavItemComponent` and `Helpers` inject it.
- Admin app also registers app-wide in `app.module.ts`: the upload config (`provideAcmeCkUpload()`), the grid providers (`provideCkResponsiveGrid`, `provideCkGridLayoutChanges`, `provideCkGridPerformance`, all from `@ck-core/ck-grid`), `CK_AUTH_CONFIG`.

### SSR caveats (USE, website)

1. **Keep `CkControlsModule` out of the app shell.** The website imports controls only on form routes through a local `CkFormModule` (`src/app/shared/ck/ck-form.module.ts`) that re-exports `CkInputComponent`, `CkPasswordComponent`, `CkCheckboxComponent` plus two local components. Its comment: "Import only on form routes, not the app shell, so SSR homepage stays lean. ENVIRONMENT is provided here (not in app.config) because ck-controls' own services (StorageService, CkDialogService via CkControlsModule) resolve it from this injector." It provides `{ provide: ENVIRONMENT, useValue: environment }`. UNSURE how the module composes its `imports` (the record does not show it).
2. **Toasts in a lazy wrapper.** `app-toasts` (`src/app/shared/components/toasts/app-toasts.component.ts`) is standalone, `imports: [CkControlsModule]`, template `<ck-toasts [defaultDelay]="3200" [convertIconsToSvg]="false" />`. Reason in its comment: `ck-toasts` is only exported through `CkControlsModule`, whose providers (`CkDialogService`, `StorageService`) would otherwise land in the shell injector and shadow the SSR-safe `CkDialogService` from `app.config.server`. It renders in the browser only.
3. **No-op dialog stub on the server.** `src/app/shared/ck/ssr-ck-dialog.service.ts` implements `confirm`, `delete`, `beforeUnload`, `open` (returns `{ result: Promise.resolve(), close, dismiss, componentInstance: {} }`), `info`, `error`, `success`, `warn` as no-ops; `app.config.server.ts` provides `{ provide: CkDialogService, useClass: SsrCkDialogService }`. Reason in code: "ck-controls CkDialogService reads `document.title` in a field initializer, which crashes Angular SSR."
   - Changed by the source switch: 22.3.4 SRC guards this (`typeof document !== 'undefined'`, `dialogs/dialog.service.ts`), so the crash was a 22.3.2 problem. The stub is harmless on 22.3.4; only keep it if the project stays on 22.3.2.
   - The real service also has `confirmAsync`, `deleteAsync`, `beforeUnloadAsync`, `dismissAll`; a stub that must satisfy the type needs them too.
4. **Browser-only APIs in SRC:** `ViewportService` guards `typeof window === 'undefined'`. `SideNavItemComponent` uses the injected `DOCUMENT` and its `defaultView`, and the nav flyouts use the Popover API, `visualViewport` and `matchMedia`. `Helpers.DownloadFile` uses `document` directly. Side-nav on the server is untested in the reference projects (website does not use it). UNSURE: SSR support for side-nav.
5. **No CoreKit responsive features** on the website; it switches components with `viewport.isMobile()` (grid to card list, select to bottom sheet). Controls are not disabled during submit; buttons use `[disabled]="submitting()"`.

---

## `ck-side-nav`: Side navigation shell
- **Class and file:** `CkSideNavComponent`, `side-nav/ck-side-nav/ck-side-nav.component.ts`, `standalone: false`, `OnPush`, signal inputs. Import `SideNavModule` (declares and exports both side-nav components; imports `CkControlsModule`).
- **What it is:** a collapsible sidebar that renders a tree of `NavItem`s: an icon rail on desktop, an off-canvas drawer on phone and tablet.
- **Inputs (SRC):**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `items` | `readonly NavItem[]` | required | Top-level items |
| `collapsed` | `boolean` (two-way `model`) | `false` | Rail: true = icons only. Drawer: true = closed. Use `[(collapsed)]` |
| `layout` | `'auto' \| 'rail' \| 'drawer'` (`CkSideNavLayout`) | `'auto'` | `auto` = drawer below 992px, else rail |
| `ariaLabel` | `string` | `'Main navigation'` | |
| `showToggle` | `boolean` | `true` | Built-in collapse/menu button |
| `closeOnNavigate` | `boolean` | `true` | Drawer closes after a leaf is chosen |

  Content slots: `[ckSideNavHeader]`, `[ckSideNavFooter]`.
- **Outputs (SRC):** `select` (`NavItem`: a leaf with route `'#'` or empty was activated, bubbles from nested items), `collapsedChange` (`boolean`, the two-way model).
- **Built-in validation:** None.
- **Usage in our projects:** Not used in our reference projects (admin builds its own shell and uses `app-side-nav-item`; website has no side nav). From the library docs (source doc comment):

```html
<ck-side-nav [items]="navItems" [(collapsed)]="navCollapsed" layout="auto">
  <div ckSideNavHeader>Logo</div>
  <div ckSideNavFooter>v1.0</div>
</ck-side-nav>
```

- **When to use / when not to use:** Use it for the shell of a new app on 22.3.4 or later; it handles rail, drawer, active highlighting, accordion groups and flyouts. Do not add it to an app that already has its own sidebar (follow the admin pattern with `app-side-nav-item`). Not for tabs or breadcrumbs. `NavItem.permission` is not read; gate with `canShow`.
- **Gotchas seen in practice:** switching between rail and drawer resets `collapsed` (entering drawer = closed). Needs the Router and Bootstrap Icons CSS.
- **Unsure:** None found. (The admin app is on 22.3.3 and does not use it; the wiki says 22.3.3 documents it.)

## `app-side-nav-item`: Navigation item (recursive)
- **Class and file:** `SideNavItemComponent`, `side-nav/side-nav-item/side-nav-item.component.ts`, `standalone: false`, `OnPush`, signal inputs. Import `SideNavModule`.
- **What it is:** one navigation entry and its children; used inside `ck-side-nav`, or alone for a custom sidebar or a hover-open top menu.
- **Inputs (SRC):**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `item` | `NavItem` | required | |
| `parent` | `NavItem \| null` | `null` | Set automatically for nested items |
| `siblings` | `readonly NavItem[]` | `[]` | Pass the top-level array so opening one group closes the others and the most specific active route wins |
| `depth` | `number` | `0` | Set automatically |
| `collapsed` | `boolean` | `false` | Icon rail mode (top level becomes a flyout) |
| `onHover` | `boolean` | `false` | Open submenus on hover |
| `isTopNav` | `boolean` | `false` | Close the open submenu on outside click |

- **Outputs (SRC):** `select` (`NavItem`) for leaves with route `'#'` or empty, bubbling from children.
- **Behaviour (SRC):** `callback` runs instead of navigating; arrays go to `router.navigate`, strings to `router.navigateByUrl`; absolute URLs open with `window.open(route, target, 'noopener' when _blank)`; expanding goes through `NavService.setExpanded`; Escape closes a flyout; active matching uses `isNavItemActive` (see the NavItem section).
- **Built-in validation:** None.
- **Usage in our projects:** admin (USE): `NavItem[]` built in `src/app/core/sidebar-nav.builder.ts` with `iconType: iconTypeEnum.html` and sprite markup as `iconName`, rendered as `<app-side-nav-item [item] [onHover] [siblings] [collapsed]>` inside a local `<ng-template>`. Comments in the app: "Sidebar icon as sprite <use> markup instead of a URL: ck-controls would otherwise fetch every icon file." and "Sidebar expand state goes through NavService so the OnPush nav items re-render at once." Not used in the website.
- **When to use / when not to use:** Use for a project's own sidebar shell, or a top menu (`[onHover]="true" [isTopNav]="true" [siblings]="navItems"`). For a brand new shell prefer `ck-side-nav`. Pass stable `NavItem` objects (the component mutates `expanded` and `active`).
- **Gotchas seen in practice:** in 22.3.4 `iconTypeEnum.html` is sanitised by Angular and strips `<svg>`; to show SVG markup use `iconTypeEnum.svg`. The admin app passes sprite markup with `html` on 22.3.3; check that an `<svg><use>` icon still renders after any upgrade.
- **Unsure:** None found.

## `NavItem`, `iconTypeEnum`, nav helpers and `NavService`: Navigation model and service
- **Class and file:** `side-nav/model/nav-item.ts` (`NavItem`, `iconTypeEnum`, types `NavItemTarget`, `NavSubmenuMode`, `NavAddIcon`), `side-nav/model/nav-item.utils.ts` (`isExternalRoute`, `navItemMatchScore`, `isNavItemActive`), `side-nav/service/nav.service.ts` (`NavService`, `NavDrawer`; `providedIn: 'root'`). All exported.
- **`iconTypeEnum`** (numeric enum, order matters): `icon` (0, CSS classes, default), `url` (1, image URL; `.svg` fetched, cached, inlined), `html` (2, Angular-sanitised HTML, strips `<svg>`), `svg` (3, raw SVG markup via the sanitising `SvgService`).
- **`NavItem` fields (SRC):**

| Field | Type | Notes |
| --- | --- | --- |
| `displayName` | `string` | Required |
| `iconName` | `string` | Required; meaning depends on `iconType`; empty string = no icon |
| `iconType` | `iconTypeEnum` | Optional, default `icon` |
| `index` | `number` | Required |
| `description` | `string` | Tip text. Collapsed rail: shown with the name in the flyout; expanded: shown alone on hover |
| `tooltip` | `string` | Fallback tip |
| `route` | `string \| any[]` | `'/products?type=a'`, `['/products', id]`, an absolute URL, or `'#'` (emits `select`) |
| `target` | `'_self' \| '_blank'` | For absolute URLs, default `_blank` |
| `childRoute` | `string[]` | Extra routes that also mark the item active |
| `children` | `NavItem[]` | Any depth |
| `hasChildren` | `boolean` | Deprecated; derived from `children`; `false` forces leaf behaviour |
| `callback` | `() => void` | Runs instead of navigating |
| `submenu` | `'inline' \| 'flyout'` | Top-level groups: accordion (default) or floating panel |
| `group` | `string` | Section heading inside a flyout |
| `addRoute`, `addLabel`, `addIcon` | route, string, `'plus' \| 'invite'` | Shortcut button at the end of the row; gate on permissions before building the item |
| `disabled`, `comingSoon` | `boolean` | |
| `canShow` | `() => boolean` | Evaluated when bound; `false` hides |
| `permission` | `string` | Declared, not read |
| `expanded`, `active` | `boolean` | UI state set by the component |
| `onHover` | `boolean` | Deprecated; use the input |

- **Helpers:** `isExternalRoute(route)`; `navItemMatchScore(item, url)` (-1 = no match; longer path, then more query params, then exact beats prefix); `isNavItemActive(item, url, siblings = [])` (true if the item, a `childRoute` or a descendant matches and no sibling matches more specifically; a route with a query only matches when those params are present).
- **`NavService` members (SRC):**

| Member | Type | Notes |
| --- | --- | --- |
| `currentUrl` | `BehaviorSubject<string>` | Router URL (path + query); updated on `NavigationStart` and `NavigationEnd` (urlAfterRedirects); restored on cancel or error |
| `url` | `Signal<string>` | Signal view of `currentUrl` |
| `revision` | readonly `Signal<number>` | Bumped on every expand/collapse |
| `appDrawer` | `NavDrawer \| null` | Optional `{ open(); close() }` (e.g. a `MatSidenav`) |
| `setExpanded(item, expanded, siblings = [])` | `void` | Expanding closes open siblings (accordion) |
| `openNav()`, `closeNav()` | `void` | Call `appDrawer.open()` or `.close()` if set |
| `collapseAll`, `markAllasInactive` | `EventEmitter<boolean>` | Deprecated, unused |

- **Built-in validation:** None.
- **Usage in our projects:** admin only: `NavService.setExpanded(item, bool)`, `NavItem`, `iconTypeEnum` (9 refs), items built in a builder. Not used in the website.
- **When to use / when not to use:** Build the `NavItem[]` once in a builder or service, use `canShow` for permissions, write `iconType: iconTypeEnum.svg` (not a string). Do not invent `NavItem` fields beyond this table. Use `NavService.setExpanded` rather than writing `item.expanded` directly if the items are OnPush (admin comment).
- **Gotchas seen in practice:** route matching is path-segment based in 22.3.4 (`/products` does not match `/products-archive`). Items are mutated, so keep them stable.
- **Unsure:** None found.

## `ck-modal-layout`: NOT a library component (project code)
- **Resolution:** it does not exist in `@ck-core/ck-controls` 22.3.4 (grep of the whole dev source and wiki finds no `ck-modal-layout`). In the admin app it is a project component: `ModalLayoutComponent`, selector `ck-modal-layout`, `src/app/shared/modal-layout/modal-layout.component.ts`, declared and exported in the admin `SharedModule`. The website has its own local copy (`src/app/shared/ck/ck-modal-layout/`, "Shared modal shell opened through `CkDialogService`", unused there).
- **What it is:** a popup shell with a header (title, optional right slot), an optional middle slot, a body and an optional footer, used inside a dialog opened from `CkDialogService.open(...)`.
- **Inputs / Outputs (read from the admin component):**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `title` | `string` | none | Shown as an `h1` in the header |
| `smallTitle` | `string` | none | Shown as an `h4` |
| `bodyTemplate` | `TemplateRef<any>` | required in practice | Rendered in `.modal-body` |
| `middleTemplate` | `TemplateRef<any>` | none | Rendered between header and body |
| `rightTemplate` | `TemplateRef<any>` | none | Header right slot (admin uses it for a close icon) |
| `footerTemplate` | `TemplateRef<any>` | none | Footer, rendered only when set |
| `customClass` | `string` | `''` | Added to `.modal-container` and `.modal-body` |

| Output | Payload | When it fires |
| --- | --- | --- |
| `close` | `boolean` | Declared; the template never emits it (no built-in close button) |

- **Built-in validation:** None.
- **Usage in our projects:** admin (12 tags in 12 files), `src/app/edm/screens/contact-groups/group-popup/group-popup.component.html`:

```html
<ck-modal-layout [bodyTemplate]="content" [title]="title" [rightTemplate]="right"
    [customClass]="'edm-modal-layout'" [footerTemplate]="footer"></ck-modal-layout>
<ng-template #right><span class="close-icon" [class.disabled]="loading" (click)="!loading && close()"></span></ng-template>
<ng-template #content><form [formGroup]="form"> ... </form></ng-template>
<ng-template #footer><div class="d-flex justify-content-end g-10 w-100"> ck-buttons </div></ng-template>
```

- **When to use / when not to use:** Use only in a project that already has this component (search the project's own `src` for a `ck-modal-layout` selector). Never import it from `@ck-core/ck-controls`: it will not compile. In a project without it, write the popup as a component and use `CkDialogService.open(Component, options)`, or the library's `ck-dialog-frame` (dialog part of the catalogue).
- **Gotchas seen in practice:** the close "x" is hand-made; popups inject `NgbActiveModal` and call `close(true)`.
- **Unsure:** None found.

## `[ckAutofocus]`: attribute with no known implementation
- **Resolution:** not in `@ck-core/ck-controls` 22.3.4 source or wiki. In the admin app it appears 5 times as a bare attribute (`<form class="header-buttons ..." [formGroup]="form" ckAutofocus>` in EDM list headers and distribution-details, plus two multi-line elements in `edm-distribution-logs` and `edm-email-distribution`). No directive with that name is declared anywhere in the admin `src` (searched `.ts` files). Angular ignores unknown plain attributes, so it compiles and most likely does nothing. (The usage record counted 7.)
- **Inputs / Outputs:** none.
- **When to use / when not to use:** Do not write it. For focus use `[focus]="true"` on `ck-input` and `ck-multi-select-2` (admin uses it), `ngbAutofocus` inside dialogs, or `[disableAutoFocus]` on `ck-otp` to switch focus off.
- **Unsure:** None. Checked: no `ckAutofocus` is declared in the installed `ck-controls` 22.3.3, `ck-grid` 22.3.5 or `ck-auth` packages, in the 22.3.4 source, or in the admin app. It is not a CoreKit directive.

## `[ckGridResize]`: grid package, not this library
Declared by `@ck-core/ck-grid` (admin comments in `app.module.ts` and `shared.module.ts`: "Grid pieces now come from CoreKit: `<app-responsive-grid>`, `[ckGridResize]` and the scroll-performance directive"). Used as `[ckGridResize]="gridApi"` on `app-responsive-grid` (27 uses) to refit columns when the sidebar collapses, together with `provideCkGridLayoutChanges(() => inject(SidebarService).collapsed$)`. Not in `ck-controls` SRC; document it in the grid part. `app-responsive-grid` is likewise from `ck-grid`.

## `[ck-clickOutside]`: Click outside directive
- **Class and file:** `ClickOutsideDirective`, `directive/click-outside.directive.ts`, `standalone: false`, exported by `CkControlsModule`. Selector `[ck-clickOutside]`.
- **What it is:** emits when a document click lands outside the host.
- **Inputs:** none.
- **Outputs:** `clickOutside`, payload `MouseEvent` (the click event); fires on every `document:click` whose target is outside the host.
- **Built-in validation:** None.
- **Usage in our projects:** Not used in our reference projects. From the library docs: `<div ck-clickOutside (clickOutside)="menuOpen = false">...</div>`.
- **When to use / when not to use:** closing a custom popover or menu you wrote. Not for CoreKit dropdowns (they close themselves) or modals.
- **Gotchas seen in practice:** one document click listener per instance; use sparingly in long lists. Write it as the plain attribute `ck-clickOutside`.
- **Unsure:** None found.

## `[ckInlineSvg]`: Inline SVG directive
- **Class and file:** `InlineSvgDirective`, `directive/inline-svg.directive.ts`, `standalone: false`, exported by `CkControlsModule`.
- **What it is:** renders raw SVG markup inside the host, sanitised and cached by `SvgService`, so the SVG can use `currentColor`. It replaces the host's children on every change.
- **Inputs:** `ckInlineSvg` (alias, **required**), `string | null | undefined`, the SVG markup; null or invalid markup leaves the host empty.
- **Outputs:** none.
- **Built-in validation:** None. `SvgService` strips script-like elements, `on*` attributes and `javascript:` or non-image `data:` URLs.
- **Usage in our projects:** Not used in our reference projects. From the library docs: `<span [ckInlineSvg]="'<svg viewBox=&quot;0 0 24 24&quot;>…</svg>'"></span>`.
- **When to use / when not to use:** small icons that must follow text colour. Not for large images. `iconTypeEnum.svg` in nav items uses the same service.
- **Gotchas seen in practice:** in an HTML attribute the quotes inside the markup must be escaped; bind a TypeScript string instead.
- **Unsure:** None found.

## `[appConvertToSvg]`: Convert image to inline SVG
- **Class and file:** `ConvertToSvgDirective`, `controls/ck-multi-select/convert-to-svg.directive.ts`, `standalone: false`, exported by `CkControlsModule`.
- **What it is:** on an `<img>`, fetches the URL and replaces the element with the inline `<svg>`.
- **Inputs / Outputs:** none.
- **Behaviour (SRC):** runs in `ngAfterViewInit`, does nothing unless the host is an `<img>`. `SvgService.convertImgToSvg` fetches the URL once (cached per URL), sanitises the SVG, copies `id` and classes (adds `replaced-svg`), and replaces the img. If the fetch or parse fails, or the img is detached, the original `<img>` is kept.
- **Built-in validation:** None.
- **Usage in our projects:** Not used. From the library docs: `<img appConvertToSvg class="dashicon" src="assets/icons/box.svg" />`.
- **When to use / when not to use:** recolouring an SVG file by CSS. Not for PNG/JPG (no `<svg>` found, the img stays). Needs the file to be same-origin or CORS-allowed.
- **Gotchas seen in practice:** bindings on the original `<img>` stop working once it is replaced.
- **Unsure:** None found.

## `[animateNumber]`: Count-up number animation
- **Class and file:** `AnimateNumberDirective`, `directive/milestone-directive.ts`, `standalone: false`, exported by `CkControlsModule`.
- **What it is:** animates the host's text from the value it shows now to a new number.
- **Inputs (SRC):**

| Input | Type | Default | Notes |
| --- | --- | --- | --- |
| `animateNumber` | `number` | `0` | Target (alias of `newValue`); non-finite becomes 0 |
| `duration` | `number` | `500` | Milliseconds; 0 or less jumps straight to the value |
| `showDecimal` | `boolean` | `true` | `true` = `toFixed(2)`; `false` = rounded integer |

- **Outputs:** none.
- **Built-in validation:** None.
- **Usage in our projects:** Not used. From the library docs: `<span [animateNumber]="total" [duration]="800" [showDecimal]="false"></span>`.
- **When to use / when not to use:** dashboard counters. Not for non-numeric text or formatted currency (it writes plain `toFixed(2)` or an integer, no thousands separator or symbol), and not for text that must be present before JavaScript runs.
- **Gotchas seen in practice:** default is two decimals, so a count shows `1250.00` unless `[showDecimal]="false"`. It runs outside the Angular zone, continues from the current value, cancels the previous frame, and jumps to the final value under `prefers-reduced-motion`.
- **Unsure:** None found.

## Pipes (`standalone: false`, in `CkControlsModule`, `pipe/`)

| Pipe name | Class, file | Signature | What it does | Use / do not use |
| --- | --- | --- | --- | --- |
| `initialMaker` | `InitialMakerPipe`, `initial-maker.pipe.ts` | `transform(value: string \| null \| undefined): string` | Trims and splits on whitespace. Two or more words: first letter of the first two words. One word: its first two letters. Empty, null or undefined: `'-'`. Case is kept | Avatar initials; add `\| uppercase` if wanted. Null-safe in 22.3.4. Not used in our projects |
| `safeHtml` | `SafeHTMLPipe`, `safeHtml.pipe.ts` | `transform(value: string \| null \| undefined, _args?): SafeHtml` | `bypassSecurityTrustHtml(value ?? '')`: turns Angular's HTML sanitising off | Only for HTML you control. Never for user input or API text. For anything else bind `[innerHTML]` directly (sanitised). Not used in our projects |
| `truncate` | `TruncatePipe`, `truncateLength.pipe.ts` | `transform(value: string, limit = 20, trail = '…'): string` | `''` for empty; if longer than `limit`, the first `limit` characters plus `trail` | Table cells and chips: `{{ text \| truncate:40 }}`; pair with `[title]` for the full text. Not for HTML. The pipe name is `truncate`, not `truncateLength` |
| `utcToLocalTime` | `UtcToLocalTimePipe`, `utc-to-local-time.pipe.ts` | `transform(value: string \| Date \| null \| undefined, format = 'YYYY-MM-DD HH:mm:ss', timeZone = 'Australia/Sydney'): string` | Parses as UTC, converts to the zone, formats with moment tokens. Empty is returned as is; an unparsable value is returned as text, not "Invalid date" | API UTC timestamps: `{{ row.createdAt \| utcToLocalTime:'DD MMM YYYY h:mm a' }}`. Default zone is Sydney, not the browser's. Use moment tokens, not Angular `date` tokens. Not used in our projects (admin converts in grid helpers and with moment) |

- **Gotchas seen in practice:** `utcToLocalTime` does not read `CK_DATE_TIME_CONFIG`; it always defaults to Sydney. Needs `moment-timezone`.
- **Unsure:** None found.

## `DateService`: Date and timezone helper
- **Class and file:** `DateService`, `service/date.service.ts`, `providedIn: 'root'` (and in the module providers). Uses `moment` and `moment-timezone`. Default zone `'Australia/Sydney'` (does not read `CK_DATE_TIME_CONFIG`).
- **What it is:** helpers to convert between zone-local and UTC strings and to format dates.
- **Methods (SRC):**

| Method | Parameters | Returns | Notes |
| --- | --- | --- | --- |
| `LocalTimeZone` | `timeZone?` | `string` | `timeZone` or `'Australia/Sydney'` |
| `LocalToUTC` | `date: Date \| string \| Moment, type: 'start-date' \| 'end-date' \| 'normal' = 'start-date', timeZone?` | `string` `YYYY-MM-DDTHH:mm:ss` (UTC, no `Z`) | `start-date` snaps to start of day, `end-date` to end of day |
| `localToUTCMoment` | `dateTime: string, timeZone: string` | `string` same format | |
| `uTCToLocalMoment` | `utcDateTime: string, timeZone: string` | `string` | |
| `UTCToLocal` | `utcDate: Date \| string \| Moment, timeZone?` | `Moment` | |
| `CustomStringToLocal` | `dateStr: string, timeZone?` | `Moment \| null` | Strict parse of `M/D/YYYY h:mm:ss A` or ISO 8601, read as UTC |
| `CurrentTime` | `timeZone?` | `Moment` | |
| `diffDays` | `date: string \| Moment, timeZone?` | `number` | Negative for past dates |
| `LocalToUTCTime` | `time: string, timeZone?` | `string` `HH:mm:ss` | Returns input if invalid |
| `UTCToLocalTime` | `time: string, fromTimeZone = false, timeZone?` | `string` | `HH:mm:ss`, or `hh:mm A` when the second argument is true (misleading name) |
| `formatDate` | `dateString` | `string` | `MMMM D, YYYY` |
| `formatDateTime` | `dateString: string \| Moment, isDefault = false` | `string` | `DD/MM/YYYY`; with time (`DD/MM/YYYY HH:mm`) when `isDefault` is true (misleading name) |
| `formatMonthYear` | `date: Date` | `string` | `en-US` |
| `formatTime` | `time: string` | `string` | `HH:mm:ss` in, `hh:mm A` out |
| `setPageNumber` / `getPageNumber` | `page` / none | `void` / `number` | Shared page number; `currentPage$` observable |

- **Built-in validation:** None.
- **Usage in our projects:** admin (12 refs, EDM date helpers). Not used in the website.
- **When to use / when not to use:** sending a picked local date to an API that expects UTC (`LocalToUTC(date, 'end-date')`). For new code prefer `CkDateTimeService` (below), which is DST-safe and respects the app timezone. Do not use for display of values already in browser time.
- **Gotchas seen in practice:** no `Z` suffix on outputs; always Sydney by default; two misleadingly named parameters noted above.
- **Unsure:** None found.

## `CkDateTimeService` and the `ck-date-time` helpers: Timezone-safe dates
- **Class and file:** `CkDateTimeService` (`providedIn: 'root'`) and pure functions in `service/ck-date-time.ts`; all exported. Types `CkDay` (`YYYY-MM-DD`), `CkDateTimeConfig { timezone?: string | null }`, `CkParseDayOptions`.
- **What it is:** central date handling. Date-only values (`YYYY-MM-DD`) are calendar days and are never zone-converted; timestamps are instants converted with DST-safe arithmetic. Timezone priority: explicit timezone input, then an offset inside the value, then `CK_DATE_TIME_CONFIG.timezone`, then the browser zone, then UTC.
- **`CkDateTimeService` methods:**

| Method | Parameters | Returns | Notes |
| --- | --- | --- | --- |
| `resolveTimezone` | `explicit?: string \| null` | `string` | Explicit, then config, then browser |
| `parseDay` | `value: unknown, options?: Partial<CkParseDayOptions> & { explicitTimezone? }` | `CkDay \| null` | Accepts `YYYY-MM-DD`, ISO strings, `Date`, epoch ms, moment/dayjs/luxon-like objects |
| `toUtcRange` | `start: CkDay, end: CkDay, explicitTimezone?` | `[string, string]` | ISO UTC instants covering both whole days |
| `today` | `explicitTimezone?` | `CkDay` | |

- **Pure functions:** `isCkDateOnly`, `ckHasZone`, `isCkValidTimezone`, `ckBrowserTimezone`, `resolveCkTimezone(...candidates)`, `ckToDay(y, m0, d)`, `ckDayParts`, `ckAddDays`, `ckDaysBetween`, `ckDayInZone(ms, zone)`, `ckZonedToUtc(day, h, m, s, zone)`, `ckToUtcIso(ms)`, `ckDayStartUtc`, `ckDayEndUtc`, `ckParseDay(value, options)`, constant `CK_DAY_PATTERN`.
- **Built-in validation:** None.
- **Usage in our projects:** Not used (admin and website use moment in components and `DateService`). Source doc example: `providers: [provideCkDateTimeConfig({ timezone: 'Australia/Sydney' })]`.
- **When to use / when not to use:** new date-range or "start and end of day in the user's zone" logic. Do not mix with `DateService` on the same value without checking which zone each assumes.
- **Unsure:** None found.

## `DateFormatService`, `CkDateUtils`, `DateHelper`, `NgbDateCustomParserFormatter`, `CkDateFormatEnum`: date helper classes
Exported from the `ck-date` folder; they serve `ck-date` but are plain helpers.

| Name | Kind | What it does |
| --- | --- | --- |
| `DateFormatService` | `providedIn: 'root'` | One field, `format = 'dd/MM/yyyy'`, read by the ngb parser |
| `NgbDateCustomParserFormatter` | `@Injectable()` (not root), extends `NgbDateParserFormatter` | Parses and formats `NgbDateStruct` with `/` as the delimiter, day-first by default; year-first or month-first by the service's `format` |
| `CkDateUtils` | static class | `setDateLimit(value, apiFmt, auFmt, inputFmt, calendar)`, `toNgbDateStruct(value, format)`, `formatDateValue(value, inputFormat, timezone?, convertTimezone?)` (adds delimiters while typing), `isDateWithinRange(...)` returning `{ isValid, reason? }` |
| `DateHelper` | `providedIn: 'root'` | `minDateValidator(minStruct, inputFormat, timezone, convertTimezone)` and `maxDateValidator(...)` returning validators with error keys `minDate` and `maxDate` (`{ requiredMinDate, actualDate, reason }`) |
| `CkDateFormatEnum` | enum | Format strings: `DayFirstSlash 'DD/MM/YYYY'`, `MonthFirstSlash`, `YearFirstSlash`, `DayFirstDash`, `MonthFirstDash`, `YearFirstDash 'YYYY-MM-DD'`, `DayMonthNameYear 'DD MMM YYYY'`, `MonthNameDayYear`, `DayFullMonthNameYear`, `MonthFullNameDayYear`, `DayFirstSlashShortYear`, `MonthFirstSlashShortYear`, `DayMonthNameYearShort` |

- **Usage in our projects:** not used directly. **When to use:** `CkDateFormatEnum` when a `ck-date` input takes a format; the rest only when writing a custom date control. Control inputs are in the controls part.

## `StorageService`: Default file upload
- **Class and file:** `StorageService`, `service/storage.service.ts`, `@Injectable()` with no `providedIn`; provided by `CkControlsModule`. Needs `HttpClient` and `ENVIRONMENT`.
- **What it is:** posts one file to `${apiUrl}storage/` as multipart (`file`, `type` = `'.' + extension`) with the `apiAuthentication` header.
- **Methods (SRC):**

| Method | Parameters | Returns | Notes |
| --- | --- | --- | --- |
| `uploadFile` | `file: File` | `Observable<Object>` | |
| `uploadFileWithProgress` | `file: File` | `Observable<HttpEvent<any>>` | Same request with `reportProgress` |

  A trailing slash on `apiUrl` is optional. The auth header is sent only when both `header` and `key` are set.
- **Built-in validation:** None.
- **Usage in our projects:** not called directly. Admin replaces the default with `CK_UPLOAD_CONFIG.uploadHandler`.
- **When to use / when not to use:** do not call from page code; it is `ck-upload`'s fallback when no handler or config exists. If the project has a media API, configure the upload token.
- **Unsure:** None found.

## Upload config (`CK_UPLOAD_CONFIG`)
- **Class and file:** `controls/ck-upload/ck-upload.config.ts`, exported. `CK_UPLOAD_CONFIG = new InjectionToken<CkUploadConfig>('CK_UPLOAD_CONFIG')` (no default value).
- **`CkUploadConfig` fields (SRC):**

| Field | Type | Notes |
| --- | --- | --- |
| `uploadHandler` | `(file, ctx: CkUploadContext) => Observable<any>` | Default upload request. Without it, `StorageService` is used. May return the response, `HttpEvent`s (for progress), or `{ path, raw }` |
| `resolvePath` | `(response, file) => string` | Maps the response to the value stored in the form |
| `resolveUrl` | `(path) => string` | Maps a stored path to a URL for `<img src>` |
| `compress` | `(file, options: CkUploadCompressOptions) => Promise<File>` | Client-side image compression hook |
| `openPicker` | `(input: HTMLInputElement) => void` | Hook for custom picker guards |
| `blockedExtensions` | `string[]` | Always rejected |
| `errorDisplay` | `'inline' \| 'toast' \| 'both'` | Default `inline` |

  `CkUploadContext`: `folderName`, `containerName`, `kind: CkUploadFileKind` (`'image' | 'video' | 'audio' | 'document' | 'other'`), `fileName`. `CkUploadCompressOptions`: `maxSizeMB`, `maxWidthOrHeight`, `onProgress?`.
- **Exported helpers:** `CK_UPLOAD_DEFAULT_BLOCKED_EXTENSIONS` (`exe, bat, dll, js, vbs, php, py`), `ckDefaultResolvePath(response)` (understands `"name"`, `{ path | blobPath | url | fileName | files[0].url }`, optionally inside `{ data }`), `ckUploadFileKind(file)`, `ckAvatarColor(text)`, `ckFileNameFromPath(path)`, `ckAcceptHint(accept)`.
- **Usage in our projects:** admin, `src/app/helpers/ck-upload.config.ts`, provided in `app.module.ts` via `provideAcmeCkUpload()`: `uploadHandler` calls the media API with progress, `resolvePath` maps to a public blob URL, `compress` wraps `browser-image-compression`, `errorDisplay: 'toast'`. Templates then pass only `[folderName]` and `[containerName]` to `ck-upload`.
- **When to use / when not to use:** provide it once per app when the project has its own upload API; do not invent other fields. Not used in the website.
- **Unsure:** None found.

## `SvgService`: Safe SVG loading
- **Class and file:** `SvgService`, `service/svg.service.ts`, `providedIn: 'root'`, needs `HttpClient`.
- **What it is:** the engine behind `[appConvertToSvg]`, `[ckInlineSvg]` and side-nav `url` and `svg` icons. It sanitises: removes `script`, `foreignObject`, `iframe`, `object`, `embed`, `audio`, `video` elements, all `on*` attributes, and `javascript:`, `vbscript:` and non-image `data:` URLs; adds missing `xmlns` declarations.
- **Methods (SRC):**

| Method | Parameters | Returns | Notes |
| --- | --- | --- | --- |
| `convertImgToSvg` | `imgElement: HTMLImageElement` | `void` | Fetch (cached per URL), sanitise, replace the img; keeps the img on failure |
| `createSvgElement` | `markup: string \| null \| undefined` | `SVGSVGElement \| null` | Sanitised clone of parsed markup (cached) |
| `parseSafeSvg` | `svgData: string` | `SVGSVGElement \| null` | Null if not valid SVG or no `DOMParser` |

- **Built-in validation:** None.
- **Usage in our projects:** not called directly. **When to use:** only from custom code; otherwise use the directives. It is browser-only (uses `DOMParser` and `document`).
- **Unsure:** None found.

## `TagsService`: Tags API helper
- **Class and file:** `TagsService`, `service/tags.service.ts`, `providedIn: 'root'`; tokens `TAGS_CONFIG` and `TAGS_HTTP` (both `InjectionToken<any>`) in the same file.
- **What it is:** loads and saves tag lists for `ck-multi-input`.
- **Methods (SRC):**

| Method | Parameters | Returns | Notes |
| --- | --- | --- | --- |
| `GetTags` | `type: any` | `Observable<any>` | `GET {query}/tags?type={type}` |
| `SaveTags` | `tagType: any, data: any` | `Observable<any>` | `POST {command}/tags/{tagType}` |

  `query` = `queryUrl` or `apiUrl` from `TAGS_CONFIG` (else `ENVIRONMENT`); `command` = `commandUrl` or `apiUrl`; with no base the path is `tags`. Transport order: `TAGS_HTTP` (object with `get`/`post`); an injector entry whose class is named `HttpHelper`; else `HttpClient` with `apiAuthentication` header plus `Authorization: Bearer` and `x-tenant-id` read from `localStorage` keys `ck_auth_data` or `user`. With no transport it throws `'HttpClient or HttpHelper not available'`.
- **Built-in validation:** None.
- **Usage in our projects:** admin: imported as `CkTagsService` for industry tags, via `ck-multi-input [TagType]`. The admin `ck-compat.ts` also exports a local `TagsService`; check which one a file imports.
- **When to use / when not to use:** only behind `ck-multi-input`. Provide `TAGS_HTTP` explicitly (for example `useExisting` of the app's HTTP wrapper) rather than rely on the `HttpHelper` class-name lookup.
- **Unsure:** None found.

## `ViewportService` and `CK_BREAKPOINT` / `CK_MEDIA`: Breakpoints
- **Class and file:** `ViewportService`, `service/viewport.service.ts`, `providedIn: 'root'`; constants in `service/ck-breakpoints.ts`.
- **Breakpoints (SRC):** `CK_BREAKPOINT = { mobile: 576, tablet: 768, desktop: 992, wide: 1200 }` (Bootstrap-aligned). `CK_MEDIA`: `mobile` `(max-width: 767.98px)`, `tablet`, `desktop` `(min-width: 992px)`, `handset` `(max-width: 991.98px)`, `canHover`, `coarsePointer`. Type `CkBreakpointName`.
- **`ViewportService` members (readonly signals):**

| Member | Type | Value |
| --- | --- | --- |
| `size` | `'mobile' \| 'tablet' \| 'desktop'` | mobile < 768, tablet 768 to 991, desktop 992 and up |
| `width` | `number` | `visualViewport.width` when available, else `innerWidth` |
| `isMobile`, `isTablet`, `isDesktop` | `boolean` | by the ranges above |
| `isHandset` | `boolean` | < 992 |
| `isCoarsePointer` | `boolean` | `(pointer: coarse)` |
| `canHover` | `boolean` | `(hover: hover) and (pointer: fine)` |

  Listeners on `resize`, `visualViewport` resize and the pointer media queries are never removed. With no `window` it keeps defaults (desktop, can hover).
- **Built-in validation:** None.
- **Usage in our projects:** website uses `viewport.isMobile()` to swap grid for cards and select for a bottom sheet (the record does not say whether this is the library service or a project one). Admin does not use it.
- **When to use / when not to use:** layout switching in code (`@if (viewport.isMobile())`); use CSS media queries for plain styling.
- **Unsure:** None found.

## `ckFormatErrorMessage`: HTTP error to text
- **File:** `service/ck-error-message.ts`, exported. `ckFormatErrorMessage(message: unknown): CkErrorMessage` (`{ text, title? }`), plus `ckErrorBodyText(body)` and `ckEscapeHtml(value)`. Shared by `CkDialogService.error` and `ToastService.error`.
- **Behaviour:** string passes through; `null` gives `'An error occurred'`; a plain `Error` gives its message; status 0 gives `'Unable to connect to server'`; an HTTP error with no body gives `"<statusText> (<status>)"` (or `Request failed (n)`); an ASP.NET 400 validation problem (`title` "One or more validation errors occurred.") gives an escaped `<ul><li>` list and the server title; a 400 array body gives "The below email(s) already exist." plus a list; anything else uses the body's `error`, `message`, `detail` or `title` text, else `'An error occurred'`.
- **When to use:** call it when showing API errors in your own UI; otherwise pass the error to `toast.error(err)` or `dialog.error(err)`. The text may contain simple HTML, so bind it with `[innerHTML]` only.

## `Helpers`: Shared helper service
- **Class and file:** `Helpers`, `controls/helper.ts`, `providedIn: 'root'` and in the module providers; injects `Router`, `DatePipe`, `CkDialogService`.
- **What it is:** formatting helpers, constants and validator factories.
- **Members and methods (SRC):**

| Member | Type or signature | Notes |
| --- | --- | --- |
| `Messages.beforeunload` | string | `'Your changes have not been saved. Discard changes?'` |
| `GuidEmpty`, `RoleId` | strings | all-zero GUID; a fixed library-internal GUID (do not use) |
| `PasswordPattern` | `RegExp` | one digit, lower, upper and one of `@$!%*#?&^_-` |
| `auDateFormat`, `auDateTimeFormat`, `apiDateFormat` | strings | `dd/MM/yyyy`, `dd/MM/yyyy HH:mm`, `yyyy-MM-ddTHH:mm:ss` |
| `ngbSQLMinDate`, `ngbSQLMaxDate` | `{day, month, year}` | 1 Jan 1753, 31 Dec 9999 |
| `isURL(string)` | `boolean` | loose regex |
| `randomString(length = 5, prefix = '')` | `string` | |
| `replaceAll(str, find, replace)` | `string` | literal |
| `convertToTomorrow()`, `getDayAfterTomorrow(start)` | `string` `dd/MM/yyyy` | the second adds three days |
| `formatDate(value, format = auDateTimeFormat)` | `string` | `'-'` when empty or invalid |
| `dateDiff(start, end)` | `number` | whole days |
| `convertUtcToLocal(utcDate, timezone = guess)` | `moment.Moment` | |
| `TimezoneOffsetGet()` | `number` | minutes, sign flipped |
| `navigateByUrl(url)` | `void` | |
| `onBeforeUnload(modal?, title, buttonName, closeButtonName)` | `Observable<boolean>` | opens the discard dialog |
| `canClose(form, modal?, ...)` | `Observable<boolean>` | `of(true)` unless `form.dirty` |
| `DownloadFile(blob, fileName)` | `void` | |
| `IsUndefined`, `IsNull`, `IsEmpty`, `IsENU` | `boolean` | |
| `formatCurrency(value)` | `string` | AUD, 2 decimals |
| `CustomValidators` | factories | below |

`Helpers.CustomValidators` (each returns `ValidatorFn[]` except `ConfirmMatch`; spread into a control's validators):

| Factory | Parameters (defaults) | Checks |
| --- | --- | --- |
| `Postcode` | `required = true, length = 4` | min and max length, `^\d+$`, required |
| `Text` | `required = true, isAllowAlphabets = false, minLength?, maxLength?` | required, optional lengths, letters and spaces only when `isAllowAlphabets` |
| `Number` | `required = true, minLength?, maxLength?, allowDecimal = false, decimalPlaces = 2` | required, lengths, digits only or digits with up to N decimals |
| `Mobile` | `required = true, minLength = 10, maxLength = 15` | lengths, `^[\d\s+\-()]+$` |
| `Email` | `required = true, maxLength = 100` | maxLength, an email regex, required |
| `Password` | `required = true, minLength = 8, maxLength = 15, pattern = PasswordPattern` | maxLength, pattern; minLength and required only when `required` |
| `ConfirmMatch` | `(controlName, matchingControlName)`, returns a group `ValidatorFn` | sets `mustMatch` on the matching control and returns `{ mustMatch: true }` |

Example: `postcode: ['', this.helpers.CustomValidators.Postcode()]`.

- **Usage in our projects:** not used from the library. Admin has its own `src/app/helpers/Helpers.ts` (`Helper.CustomValidators.Mobile(false, 10)`, `Postcode`, `Email`), a project copy provided as `Helper` in `app.module.ts`.
- **When to use / when not to use:** use the factories when the project has no helper of its own; otherwise follow the project's. `Password` caps at 15 by default: pass `maxLength` explicitly.
- **Gotchas seen in practice:** `formatDate` shifts the value by the browser offset when the format equals `auDateTimeFormat`.
- **Unsure:** None found.

## `CkDialogService`, `ToastService`, `SavableFormComponent`: dialogs, toasts, form base class
Detail belongs to the dialog and toast parts; the facts that matter for conventions are here.

- **`CkDialogService`** (`dialogs/dialog.service.ts`, root): `confirm`, `confirmAsync`, `delete`, `deleteAsync`, `beforeUnload` (`keyboard: false`), `beforeUnloadAsync`, `open(content, options)` (defaults `centered`, `scrollable`, `keyboard`, `backdrop: 'static'`, overridable), `info`, `success`, `error`, `warn` (`(message, title, callback, autoclose, autoCloseMs = 3000)`; `warn` has no auto-close), `dismissAll`. Types `CkConfirmDialogOptions`, `CkAlertDialogOptions` (`dialogs/dialog.service.ts`), `CkDialogVariant`, `CkDialogTone` (`dialogs/dialog.types.ts`). `error()` formats through `ckFormatErrorMessage`, and a server title overrides `title`.
- **`ToastService`** (`controls/toast-global/toast.service.ts`, root): `show(textOrTpl, { classname = 'Info', delay, imageUrl, icon, undoHandler, onComplete })`, `info`, `success`, `warn` (`(str, delay?)`), `error(message: unknown)`, `customToast`, `delete(str, undoHandler?, onComplete?, icon?, delay = 5000)`, `undo`, `remove`, `clear`; readonly signal `toasts`. `classname` values `'Success' | 'Info' | 'Warning' | 'Error' | 'Delete'` or any string. Error text may contain HTML; pass only trusted content.
- **`SavableFormComponent`** (`forms/savable-form.component.ts`, abstract): inject-based base class. Members: `loading = false`, abstract `form: FormGroup`, getter `canSave` (`form.dirty && form.valid && !loading`), `isDirty()`, `canDeactivate()` (returns `Helpers.canClose(form)`), `beginSave()` (sets `loading`, disables the form), `endSave(markPristine = false)`. Not used in either reference project (they hand-write the pattern). Use only if the project already extends it.
- **Usage in our projects:** admin: `ToastService` 180 refs (`error` 351 calls, `success` 109, `info` 17, `warn` 8, one string each); `CkDialogService` 113 refs, mostly `open(...)`. Website: `ToastService` in about 24 files (`error` 43, `warn` 23, `success` 18, `info` 8, `show` 2); `CkDialogService` only as an SSR stub.
- **Unsure:** None found.

## Validators: `ABN`, `TFN`, `Guid`, `CkValidators`, `CkCommonValidators`
- **Class and file:** plain functions and objects, not injectables. `validator/abn.validator.ts`, `tfn.validator.ts`, `guid.validator.ts`, `ck-validators.ts`, `ck-common.validators.ts`, all exported. Import by name from `@ck-core/ck-controls`.
- **Collections (SRC):** `CkValidators = { Guid, TFN, ABN, ...CkCommonValidators }` (use this). `CKValidatiors = { Guid, TFN, ABN }` is the misspelt, deprecated name; do not write it in new code.
- **Rule for all `CkCommonValidators`:** every one returns `null` for empty values (null, undefined, `''`, empty array), so pair with `Validators.required` for mandatory fields.

| Validator | Signature | What it checks (SRC) | Error key | Example |
| --- | --- | --- | --- | --- |
| `ABN` | `(control): ValidationErrors \| null` | Empty passes. Must be exactly 11 digits, then the ABN checksum (subtract 1 from the first digit, weights 10,1,3,5,7,9,11,13,15,17,19, sum divisible by 89). Spaces are not accepted | `{ invalidABN: true }` | `abn: ['', [Validators.required, CkValidators.ABN]]` |
| `TFN` | `(control): ValidationErrors \| null` | Empty passes. Multiplies the first 9 characters by 1,4,3,7,5,8,6,9,10; sum must be divisible by 11. No explicit length check: fewer than 9 characters or non-digits give `NaN` and fail, characters past the ninth are ignored | `{ invalidTFN: true }` | `tfn: ['', [Validators.required, CkValidators.TFN]]` |
| `Guid` | `(control)` | Length 0 fails; length 36 must pass `guid-typescript` `isGuid`; any other length, including null, fails | `{ invalidRequired: true }` (empty or a bad 36-char value) or `{ invalid: true }` (other lengths) | `id: ['', CkValidators.Guid]` |
| `noWhitespace` | `ValidatorFn` | Non-empty value made only of whitespace | `{ whitespace: true }` | `name: ['', [Validators.required, CkValidators.noWhitespace]]` |
| `email` | `ValidatorFn` | Matches `CK_EMAIL_PATTERN` after trimming | `{ email: true }` | `email: ['', CkValidators.email]` |
| `url` | `ValidatorFn` | Absolute `http(s)` URL with a real-looking host (at least two labels and a 2 to 63 letter TLD, three labels after `www.`; `localhost` and full dotted IPv4 allowed) | `{ url: true }` | `site: ['', CkValidators.url]` |
| `phone` | `ValidatorFn` | Only digits, spaces, `+ - ( )` | `{ phone: true }` | `tel: ['', CkValidators.phone]` |
| `integer(allowNegative = false)` | factory | Whole numbers only | `{ integer: true }` | `qty: ['', CkValidators.integer()]` |
| `decimal(places = 2, allowNegative = false)` | factory | Number with at most `places` decimals | `{ decimal: { maxDecimalPlaces, actualValue } }` | `price: ['', CkValidators.decimal(2)]` |
| `fileType(accept)` | factory | `File`, `File[]` or `FileList` values must match `accept` (extensions, MIME types or `type/*`) | `{ fileType: { allowed, actual } }` | `doc: [null, CkValidators.fileType('.pdf,image/*')]` |
| `fileSize(maxBytes)` | factory | No file larger than `maxBytes` | `{ fileSize: { maxBytes, actualBytes, maxSize } }` | `doc: [null, CkValidators.fileSize(5 * 1024 * 1024)]` |

- **Related exported helpers (`ck-common.validators.ts`):** `CK_EMAIL_PATTERN`, `CK_PHONE_PATTERN`, `CK_PASSWORD_PATTERN` (lower, upper, digit, special, 8 or more), `isCkHttpUrl(value)`, `ckEnsureUrlScheme(raw)` (adds `https://` while typing), `ckNormalizeUrl(raw)` (on blur), `isCkEmptyValue`, `formatCkFileSize(bytes)`, `parseCkAccept`, `isCkFileTypeAccepted(file, accept)`.
- **Slug validator (`controls/ck-slug-input/ck-slug.utils.ts`, exported):** `ckSlugValidator(control)` passes empty; otherwise the value, normalised with `ckSlugify`, must match `CK_SLUG_PATTERN` (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`); error key `pattern` with `{ requiredPattern, actualValue }`. Also `ckSlugify(value)` (lowercase, dashes for spaces, symbols dropped) and type `CkSlugStatus = 'idle' | 'checking' | 'available' | 'taken'`. Example: `slug: ['', [Validators.required, ckSlugValidator]]`. `ck-slug-input` does not add it for you (WIKI: add it yourself).
- **Built-in validation (what controls add on their own):** `ck-input type="abn"` and `type="tfn"` attach `ABN` and `TFN` themselves; `type="url"` uses `CkCommonValidators.url`; `type="email"` and `tel` use the email and phone patterns. Details are on the `ck-input` page of the controls part; do not duplicate those validators on the same control.
- **Message text:** `ValidationError.abn` `'Invalid ABN number'`, `.tfn` `'Invalid Tax file number'`, plus `.email`, `.phone`, `.url`, `.whitespace`, `.integer`, `.decimal`, `.fileType`, `.fileSize` (see Validation config). No message for the `Guid` keys.
- **Usage in our projects:** website: `abnValidator` in the customer request form (`abn: ['', [Validators.required, abnValidator]]`); it is the project's own function (`src/app/core/validators/abn.validator.ts`, with its own `normalizeAbn` and digit-count helpers), not the library's `ABN` validator. Admin uses Angular `Validators`, a project slug validator (`slugFormatValidator`) and the `ck-input type="url"` built-in.
- **When to use / when not to use:** Use `ABN`/`TFN` on Australian business and tax fields, with `Validators.required` if mandatory. Do not use `Guid` on an optional field, it fails when empty. Do not use `CKValidatiors`. Do not repeat a validator a `ck-input type` already adds.
- **Gotchas seen in practice:** `ckSlugValidator` normalises before testing, so a value with a trailing space passes though the stored value still has it.

## Validation config (`CK_VALIDATION_CONFIG`) and managed validators
- **Files:** `validator/ck-validation.config.ts`, `validator/ck-managed-validators.ts`, `config/config.ts`, all exported.
- **What it is:** app-wide limits and messages for `ck-input`, `ck-password`, `ck-textarea`, and the message templates `ck-error` shows.
- **Types:** `CkFieldKind = 'text' | 'name' | 'email' | 'tel' | 'url' | 'postcode' | 'abn' | 'number' | 'password' | 'textarea'`; `CkFieldConstraints { minLength?, maxLength?, min?, max? }`; `CkValidationConfig { constraints, messages, showErrorsOnSubmit }`.
- **Defaults (`CK_LEGACY_FIELD_CONSTRAINTS`, no new limits):** email max 255, tel 10 to 13, postcode 4 to 4, abn 11 to 11, password min 8. `showErrorsOnSubmit` false (errors show when touched only).
- **Recommended preset (`CK_RECOMMENDED_FIELD_CONSTRAINTS`, opt-in):** text 255, name 2 to 100, email 254, tel 10 to 13, url 2048, postcode 4, abn 11, password 8 to 128, textarea 2000, number 0 to `MAX_SAFE_INTEGER`.
- **Use:**

```ts
providers: [provideCkValidationConfig({
  constraints: CK_RECOMMENDED_FIELD_CONSTRAINTS,
  messages: { required: '{label} is mandatory' },
  showErrorsOnSubmit: true,
})]
```

  `mergeCkValidationConfig(overrides, base?)` merges per kind. `resolveCkFieldConstraints(config, kind, explicit)` lets explicit component inputs win over configured defaults.
- **Messages (`ValidationError`):** keys `required`, `email`, `minlength`, `maxlength`, `confirmPassword`, `min`, `max`, `tfn`, `default`, `abn`, `dob`, `pattern`, `phone`, `url`, `password`, `whitespace`, `integer`, `decimal`, `fileType`, `fileSize`. Placeholders `{label}`, `{length}`, `{actual}`, `{value}`, `{allowed}`, `{maxSize}`. Example: `required: '{label} is required'`, `minlength: '{label} should contain at least {length} characters (currently {actual})'`. Type `CkValidationMessageKey`.
- **`CkManagedValidators`** (class): `apply(control, validators, options?)` adds validators a CoreKit control owns, removing only its previous ones and never validators the consumer set; `clear(control)`; `current`. This is why validators you put on a `FormControl` survive when `ck-input` inputs change.
- **`resolveCkFormControl(injector, container, formControlName)`** (`controls/ck-form-control.util.ts`): finds the `FormControl` for a CoreKit control via `formControlName`, or `[formControl]`/`ngModel`; call from `ngOnInit` or later. Only for writing a custom control.
- **Usage in our projects:** neither project provides `CK_VALIDATION_CONFIG`; both set `[required]` and Angular `Validators` per field. **When to use:** set it once if the project wants consistent limits (`CK_RECOMMENDED_FIELD_CONSTRAINTS`) or branded messages; there is no per-field message override on `ck-input` (see the `ck-input` page).

---

## Conventions in our projects

Tags: **both** = admin and website; **admin only**; **website only**. "Admin" is the large admin app (22.3.3), "website" is the public storefront (22.3.2).

### Imports and modules
- **Both:** one project-level import point for CoreKit. Admin: `SharedModule` exports `CkControlsModule`, `CkGridModule`, `CkEditorModule`, `FormsModule`, `ReactiveFormsModule`, `NgbModule`. Website: `CkFormModule` re-exports the controls it uses.
- **Admin only:** NgModule style throughout; nothing is imported as a standalone component. `SideNavModule` is imported in `shared.module.ts`. `ENVIRONMENT` and `CK_AUTH_CONFIG` are provided in `app.module.ts` along with the upload config and the grid providers.
- **Website only:** standalone components import `CkFormModule` and `ReactiveFormsModule`; `CkControlsModule` itself only for toasts. `ENVIRONMENT` is provided inside the form module, not in `app.config`.

### Form structure
- **Both:** reactive forms with `FormBuilder` (`fb.group` in admin, `fb.nonNullable.group` in website); each field one `ck-*` with `formControlName`.
- **Both:** `[hasMargin]="false"` on almost every control; the page's own grid gives spacing. Admin: Bootstrap `row` with `col-12 col-md-6` (or `col-lg-6` on the ck element in EDM modals). Website: a host class per field (`cr-field`, `checkout-field`) inside project-owned flex or grid wrappers. A host `class` on the ck element is normal.
- **Admin only:** `[(ngModel)]` for filters and search boxes, with `[ngModelOptions]="{ standalone: true }"` when inside a `[formGroup]`.
- **Admin only:** read-only mode disables the form (`this.form.disable({ emitEvent: false })` when `!canEdit`), `[disabled]="!canEdit"` on `ngModel` controls, `[readonly]="!canEdit"` on upload and editor.
- **Website only:** `novalidate` on every `<form>` with `(ngSubmit)`; the project handles errors and submit itself.
- **Both:** `ck-checkbox` is sometimes value-bound (`[isChecked]` plus `(checkedChange)`) instead of a form control (admin always; website for table row selection).

### Labels and required
- **Both:** `label="..."` for visible labels; a placeholder-only look is `label=""` (admin: 90 ck-inputs, for search and filters; website: with `[showCkLabel]="false"` on the home contact form, an accessibility trade-off).
- **Both:** `[required]` is written explicitly on nearly every control, usually `false` (admin: 155 of 174 `ck-input`s). A website comment says `[required]="true"` also adds `Validators.required` to the bound control; real rules are still set with Angular `Validators` in the group. Keep `[required]` in step with the validators.
- **Admin only:** tooltip copy in one constant object (`seo-field-tooltips.ts`) passed to `[tooltip]` on ck-input, ck-textarea and ck-toggle; `ck-info-tooltip` where a bare label is needed.
- **Website only:** `autocomplete` tokens always set (`given-name`, `email`, `new-password`, `cc-name` and so on).

### Errors
- **Admin only:** no error-message input is passed. Where the page needs its own text: `<small class="bf-error">{{ errorFor('x') }}</small>` under the field plus `[class.is-invalid]` on the host (`errorFor` returns `'* This field is required.'` once touched or dirty). Submit: `if (this.form.invalid) { this.form.markAllAsTouched(); return; }`.
- **Website only:** inline `error-text="..."` strings per field (static, or `[error-text]="method()"` returning the first error's `.message`), toasts for server errors, `role="status" aria-live="polite"` for submit confirmation, `role="alert"` for a password mismatch. Check the `ck-input` page for whether `error-text` is an input in 22.3.4 before copying it.
- **Both:** cross-field checks are group validators (`atLeastOneRecipientValidator`, `passwordsMismatch`).

### Buttons
- **Admin only:** `ck-button` with `variant` (`primary` save, `secondary` cancel, `tertiary` on blog and news create), `[disabled]` and `[loading]` bound to the same flag (`saving`, `submitting`, `form.invalid || submitting`), text as projected content. Permission gating: `@if (canEdit) { <ck-button> }`. Page-header buttons go in `<ng-template #right>` passed to the local `dashboard-layout`.
- **Admin only:** inconsistencies not to copy: `(click)` (99) and `(ckClick)` (68) both used; `[noClass]="true"` with `class="btnPrimary|btnSecondary"` (47) bypasses `variant`; `variant` and `[noClass]` are never combined. Match the neighbouring file.
- **Admin only:** list-page create is `<ck-add-button label="+ Create" [disabled]="loading" (clicked)="open()">` inside the page `<h1>`.
- **Website only:** no `ck-button`; native buttons with `[disabled]="submitting()"` and a text swap ("Signing in…").

### Dialogs and confirms
- **Admin only:** confirm and delete go through `CkDialogService.open(ConfirmDialogComponent, { centered: true, backdrop: 'static', windowClass: 'confirm-dialog-modal' })` using the app's own `ConfirmDialogComponent` (47 uses), setting `title`, `message`, `confirmLabel`, `confirmVariant`, `cancelLabel` on `componentInstance`, then `modal.result.then(confirmed => ...)`. Never the `ck-confirm-dialog`, `ck-delete-dialog` or `ck-dialog` tags, and not the library's `confirm()`/`delete()` helpers either.
- **Admin only:** popups are components wrapped in the project's `ck-modal-layout`, opened with `{ size: 'lg', windowClass: 'openModal edm-modal', beforeDismiss }`, closed with `NgbActiveModal.close(true)`; the caller refreshes on `modal.result`. Dirty close: `beforeDismiss` returns the popup's `canDeactivate()` (the app's own `confirmPopupDismiss`, not the library's discard dialog).
- **Website only:** no dialog opened through CoreKit; modals hand-written. `CkDialogService` only as an SSR stub.
- **Admin only:** unit tests stub `dialogSvc.open` returning `{ componentInstance, result }`.

### Toasts
- **Both:** `ToastService` with one string argument (`toast.success('...')`, `toast.error('...')`). Admin builds success text with `AppMessage(AppConstants.Success.Deleted, 'Brand')`; the website uses an HTTP interceptor to turn API errors and successes into toasts.
- **Both:** `<ck-toasts>` exactly once. Admin: in `app-main-layout` with `position="bottom-right" [defaultDelay]="5000"` and the icon inputs (`successToastIcon`, `closeToastIcon`, `warningToastIcon`, `errorToastIcon`, `infoToastIcon`, `deleteToastIcon`). Website: in a wrapper (`[defaultDelay]="3200" [convertIconsToSvg]="false"`).
- **Website only:** `toast.show(..., { classname: 'Error', delay: 5000 })` in the interceptor although `toast.error()` exists.
- **Admin only:** `ck-upload` set globally to `errorDisplay: 'toast'`.

### Loading and empty states
- **Both:** `[loading]` on buttons and grids. Admin adds a local `<app-loading-overlay [visible]="loading" message="Please wait…">`; the website keeps controls enabled and swaps button text.
- **Admin only:** empty state is the grid `noRowsTpl` (`GRID_NO_ROWS_TPL`, optional `[noRowsMessage]`), loading is `loadingTpl` (`GRID_LOADING_TPL`); no CoreKit empty-state component.
- **Website only:** the grid is desktop only; mobile shows project cards (`app-mobile-data-list`).

### Layout
- **Admin only:** every page uses the local `<dashboard-layout [headerLeftTemplate]="title" [headerRightTemplate]="right" [template]="body" ...>` (50 uses) with three `<ng-template>`s (`#title` with an `h1`, `#right` toolbar, `#body`); a local `main-layout` holds the sidebar and the single `ck-toasts`. Lists use `app-responsive-grid` (from `@ck-core/ck-grid`, 29 tags) with `[showHeader]="false"`, `[pagination]="'custom'"`, `(goto)`, `[RowGap]="false"`.
- **Website only:** no CoreKit responsive features; `viewport.isMobile()` swaps components.

### Permissions and dirty state
- **Admin only:** `PermissionActionService.canWrite(permissionId)` gives `canEdit` (about 278 template uses): `[disabled]="!canEdit"`, `@if (canEdit)` around actions. Dirty tracking via `(ngModelChange)="markDirty()"` and a `canDeactivate` guard. Save: validate, `markAllAsTouched()`, set `saving`, on success `form.markAsPristine()` and navigate back.

### Styling overrides
- **Both:** project SCSS (`src/ck-controls.scss` in admin, `src/styles/ck-controls.scss` in website) sets CSS variables and uses `::ng-deep`. Admin examples: `ck-toggle` forced `display: inline-flex` with `!important` heights, `.ck-input-affix`, `.ck2select`, `.fg-no-margin`, and a global `min-width: 165px` on selects that popups reset. Prefer the `--ck-control-*` variables; use `::ng-deep` only when no variable exists.

---

## Things that look like CoreKit but are not

| Name | Where | What it really is | Evidence |
| --- | --- | --- | --- |
| `ck-modal-layout` | admin `src/app/shared/modal-layout/`; website `src/app/shared/ck/ck-modal-layout/` | Project components (admin `ModalLayoutComponent`, declared in its `SharedModule`). Not in `@ck-core/ck-controls` 22.3.4 | grep of dev source and wiki finds none; admin file read |
| `ckAutofocus` | admin (bare attributes) | No declaring directive found in the admin source or `ck-controls`; inert: also checked in the installed ck-controls 22.3.3, ck-grid 22.3.5 and ck-auth packages | grep |
| `ck-textarea` (website) | website `src/app/shared/ck/ck-textarea/` | LOCAL standalone SSR-safe control (inputs `label`, `placeholder`, `[rows]`, `[maxLength]`, `[showCkLabel]`, `[hasMargin]`, `[required]`, `[id]`, `[autocomplete]`, `errorText` default "This field is required."), shows the "required" text for any error. Its comment "ck-controls has no ck-textarea" is out of date: `CkTextareaComponent` exists in 22.3.4 and admin uses the real one (22.3.3). Do not copy `errorText` into a project using the library version | SRC `ck-textarea`, admin record |
| `ck-multi-select-2` (website) | website `src/app/shared/ck/ck-multi-select/` | LOCAL standalone OnPush copy from a sibling app ("not the ck-controls select"), keeping CoreKit input names (`[data]`, `idField`, `textField`, `disabledField`, `[multiple]`, `[search]`, ...). Value may be an id, object or array, so the site has `ckSelectIds()`, `ckSelectValue()`, `ckSelectOptions()`. The real library control has the same selector (`CKMultiSelectComponent`) and admin uses it | Website record, SRC module |
| `app-toasts`, `CkFormModule`, `SsrCkDialogService` | website | Project wrappers (see SSR caveats) | Website record |
| `ConfirmDialogComponent` (admin) | admin `src/app/shared/confirm-dialog/` | The app's own confirm dialog (`confirmLabel`, `confirmVariant`, `cancelLabel`, `title`, `message`). The library also exports a class named `ConfirmDialogComponent` (selector `ck-confirm-dialog`, `message`, `title`, `buttonName`, `closeButtonName`); they are different | Admin record, SRC |
| `dashboard-layout`, `main-layout`, `app-loading-overlay` | admin | Local layout components | Admin record |
| `app-responsive-grid`, `ck-grid`, `[ckGridResize]`, `provideCkResponsiveGrid`, `provideCkGridLayoutChanges`, `provideCkGridPerformance`, column helpers (`buildDateColumn`, ...), `BtnCellRendererComponent` | admin, website | `@ck-core/ck-grid`, not `ck-controls` | Admin `app.module.ts` comments |
| `app-mobile-data-list`, `sheet-select` | website | Project components | Website record |
| `ck-editor` | admin | `@ck-core/ck-editor` (`CkEditorModule`) | Admin record |
| `CKAuthService`, `HttpHelper`, `CK_AUTH_CONFIG`, `PasswordService`, `CKAesCryptoHelper` | admin | `@ck-core/ck-auth`; `TagsService` finds `HttpHelper` by class name | Admin record, SRC |
| `src/app/edm/helpers/ck-compat.ts` | admin | Project file that monkey-patches `CkInputComponent.prototype` (`syncViewValue`, `writeValue`), re-exports a local `TagsService`, defines `confirmPopupDismiss`. It alters `ck-input` in that app; not library behaviour | Admin record |
| `Helper` / `src/app/helpers/Helpers.ts` | admin | Project copy of helpers and `CustomValidators` (Mobile, Postcode, Email); not the library `Helpers` | Admin record |
| `provideAcmeCkUpload()`, `ck-upload.config.ts` | admin | Project wiring that provides the library's `CK_UPLOAD_CONFIG` | Admin record |
| `appNumericOnly`, `appGoogleAddressAutocomplete`, `app-social-sign-in` | admin, website | Project directives and components (the library's own is `[appInputMask]`) | Both records |
| `$safeNavigationMigration(...)` | admin | Automated Angular migration artefact; do not write it | Admin record |
| Native `<input class="ui-input">` card fields | website | Plain inputs with their own label and error span | Website record |

Real library selectors now confirmed in 22.3.4 SRC (earlier drafts could not verify them): `ck-side-nav`, `ck-slug-input`, `ck-locked-field`, `ck-hint`, `ck-info-tooltip`, `ck-date-range` (class `CkDateRangeComponent`), `ck-dialog-frame`, `[ckInlineSvg]`.

## Unsure and mismatch summary for this part

- UNSURE: SSR support for side-nav (Popover API, `visualViewport`); never exercised in the reference projects.
- UNSURE: how the website's `CkFormModule` composes its imports; the record does not show it.
- MISMATCH (version): the reference projects are on 22.3.2 and 22.3.3 while the source is 22.3.4. Behaviour seen only in them (website's SSR dialog stub, local `ck-textarea`, `errorText`) was true for those versions and may be fixed in 22.3.4.

---

---

# Everything flagged unsure or mismatched

29 items marked UNSURE and 4 marked MISMATCH, collected from the entries above so they can be reviewed in one place. Each one is also in its entry. Items that could be settled by reading the source or an installed package were resolved and removed. Resolve the rest when you can run the library or ask the maintainers, then remove the flag.

### ck-input: Single-line input

- MISMATCH: wiki/source say `error-text` is not rendered; the website treats it as the visible error text (usage record, `ck-input` Usage 1 and 3). Source and wiki agree; the website's assumption is wrong.
- UNSURE: whether 22.3.2 (website) already used `CkManagedValidators`. In older builds `AddValidator` called `setValidators` and replaced TypeScript validators.
- UNSURE: `[type]="ckInputType(field)"` (dynamic type, website CMS form) works only if the value is set before `ngOnInit`.

### ck-textarea: Multi-line text

- UNSURE: whether 22.3.2 shipped `ck-textarea` (website author believed not). The wiki and `origin/dev` source have it at 22.3.3/22.3.4.

### ck-password: Password field

- UNSURE: the website was on 22.3.2 and uses none of `mode`, `confirmFor`, `showRules`. They exist in `origin/dev` (22.3.4) and the 22.3.3 wiki. Check the installed version before using `mode` in a 22.3.2 project.

### ck-toggle: Switch

- UNSURE: whether `[ngModel]` plus `(onToggleChange)` fires the handler once or twice per click (admin usage record could not confirm). In source `applyChecked` calls `onChange` and then emits once.

### ck-slug-input: URL slug field

- UNSURE: the 22.3.3 admin app compiled against this control, so it exists in 22.3.3. Source here is 22.3.4; assume the same API.

### ck-multi-input (alias tag-input): Tag input

- UNSURE: `TagsService` URLs are `{apiUrl}/tags` read from `ENVIRONMENT`; the admin app wires its own HTTP helper. Not verified for the website (it does not use this control).

### ck-typehead: Typeahead with optional prefix

- UNSURE: which placeholder wins (hard-coded text or `[placeholder]`). Treat the default text as possible and always pass `placeholder`.
- UNSURE: the spinner is bound to `searching`, but the class only defines a setter (no getter), so the spinner appears to stay hidden. Not confirmed at runtime.
- UNSURE: wiki page for this control is auto-generated boilerplate with no input table.

### ck-multi-select-2: Dropdown (single or multiple)

- MISMATCH: usage (admin) treats `(itemChanged)` as a selection event. Source and wiki say it is declared but never emitted by the template. Source is right.
- UNSURE: `label` and `placeholder` both write the same internal placeholder. If `placeholder` appears before `label` in the template, the label may overwrite it (input order not confirmed at runtime). Admin writes label first, then placeholder.

### ck-tree-select: Tree dropdown

- UNSURE: the wiki page has no input table; everything here is from source. UNSURE: older builds waited 1000 ms before applying a written value; the 22.3.4 source applies it synchronously. 22.3.2 and 22.3.3 behaviour not checked.

### ck-tree-view: Tree node (internal)

- UNSURE: the wiki lists `ck-tree-view` as a control; source confirms it is internal.

### ck-search (alias toggle-search): Search box

- UNSURE: the admin usage record asked what `StaticPlaceholder`, `showSearchIconBox` and `hideSearchBtn` mean. Source: the first two are unused; `hideSearchBtn` only affects the right-hand button in static mode.

### ck-upload: File upload

- UNSURE: whether every 22.3.2/22.3.3 default (for example `compressMaxWidthOrHeight` 1920) matches 22.3.4. The wiki (22.3.3) lists the same defaults.

### [appInputMask]: Digit mask directive

- UNSURE: whether the form value receives the masked or unmasked text when used on `ck-input` (depends on listener order on the same `<input>`). The wiki says the form value is not masked.
- UNSURE: using the directive on its own `<input>` outside `ck-input` is possible (it is exported) but is not documented or used anywhere in our projects.

### ck-date: Single date field

- UNSURE: Admin runs 22.3.3 and this source is 22.3.4. The `hint`, `tooltip` and `tooltip-placement` inputs match the wiki for 22.3.3, but were not seen in a 22.3.3 build.
- UNSURE: `container="body"` and `placeholder` on the admin snippet look like leftovers; no source evidence they were ever supported.

### ck-date-range: Date range picker

- UNSURE: Admin runs 22.3.3. Whether `clearable`, `valueFormat`, `isDateDisabled` and `locale` exist in 22.3.3 is not confirmed (the wiki, written for 22.3.3, lists them).

### ck-time: Time of day (ngb-timepicker)

- UNSURE: Whether the `Z` suffix is meant to mark UTC or is only a format. The source does no timezone conversion.

### ck-select-time-picker: Time dropdown with intervals and limits

- UNSURE: In the source the template input is both `readonly` and has an `(input)` filter handler. The filter code looks unreachable from the keyboard, but this was not tested in a browser.

### ck-dayPicker: Day-of-week toggle buttons

- UNSURE: The `Days` enum and default ids start Monday at 0. Confirm with the API before sending the ids to a backend that uses Sunday as 0.

### ck-button: Button

- MISMATCH: Admin uses `variant`, `size` and `title` on `ck-button` 130+ times; neither the source (`origin/dev`) nor the wiki lists these inputs. Treat them as no-ops unless the project defines CSS for them. Do not generate them for a new project.
- UNSURE: Whether `(click)` on `<ck-button>` fires while disabled in 22.3.3. In 22.3.4 the host has `pointer-events: none` for that case.

### ck-error: Validation message


### ck-hint: Help text under a field


### ck-info-tooltip: Info icon with tooltip


### ck-dialog: Alert dialog (info, success, warning, error)

- UNSURE: "A plain tag fails with NullInjectorError" is inferred from the source (`NgbActiveModal` injected in the constructor) and from `NgbActiveModal` having no root provider in ng-bootstrap; no project places the tag so it was not run.

### ck-dialog-frame: Shared dialog layout

- UNSURE: Whether the 22.3.3 package (used by admin) already has this component; the wiki says so. Admin does not use it.

### CkDialogService: Open dialogs from code

- UNSURE: The wiki says defaults come from `ENVIRONMENT.projectName`, which the website provides on a form-module injector rather than the root injector; behaviour when the token is on a child injector only was not checked.

### Unsure and mismatch summary for this part

- UNSURE: SSR support for side-nav (Popover API, `visualViewport`); never exercised in the reference projects.
- UNSURE: how the website's `CkFormModule` composes its imports; the record does not show it.
- MISMATCH (version): the reference projects are on 22.3.2 and 22.3.3 while the source is 22.3.4. Behaviour seen only in them (website's SSR dialog stub, local `ck-textarea`, `errorText`) was true for those versions and may be fixed in 22.3.4.
