# ck-slug-input

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-slug-input/ck-slug-input.component.ts` (+ `.html`, `.scss`, `ck-slug.utils.ts`)

## A. Overview

| | |
|---|---|
| **Selector** | `ck-slug-input` |
| **Class** | `CkSlugInputComponent` |
| **Forms** | `ControlValueAccessor` — value is a `string` |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |
| **Helpers** (exported from `ck-slug.utils.ts`) | `CK_SLUG_PATTERN`, `ckSlugify(value)`, `ckSlugValidator`, type `CkSlugStatus` |

### Purpose

URL slug field: `[read-only prefix][slug input][Auto button]`, an optional "view page" eye button beside the label, an availability line (checking / available / taken) and the standard validation message.

The **parent owns the slug rules and the availability check**; the control only displays them.

### When to use

- Page / product / category URL slugs, with a base URL shown as a prefix and an "Auto" button to regenerate from a title.

### When not to use

| Need | Use instead |
|---|---|
| Any other text | [`ck-input`](./ck-input.md) |
| Server-side uniqueness lookup | **Not supported** by the control — call your API and bind the result to `status` |

### Not supported

Built-in uniqueness check, automatic slug validation (add `ckSlugValidator` yourself), live slugify while typing (only on blur with `normalizeOnBlur`), min length.

---

## B. Installation and setup

```ts
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule, ckSlugValidator, ckSlugify, CkSlugStatus } from '@ck-core/ck-controls';

@NgModule({ imports: [ReactiveFormsModule, CkControlsModule] })   // `.forRoot(...)` once in the root module
export class PagesModule {}
```

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

---

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | Parent `ControlContainer`; else host `NgControl` |
| `label` | `string` | `'URL Slug'` | |
| `showCkLabel` | `boolean` | `true` | |
| `prefix` | `string` | `''` | Read-only text before the input (hidden when empty), e.g. `https://site.com/products/` |
| `placeholder` | `string` | `''` | Falls back to `label` |
| `hint` | `string` | `undefined` | |
| `tooltip` | `string` | `undefined` | |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `id` / `name` | `string` | `undefined` | `id` → `'slug' + uid`; `name` → input id |
| `required` | `boolean` (setter) | **`true`** | On by default; adds `Validators.required` and the `*` |
| `maxLength` | `number` (setter) | `undefined` | `Validators.maxLength` + native `maxlength` |
| `disabled` | `any` (setter) | `false` | Also disables/enables the bound control |
| `readonly` | `boolean` | `false` | Hides the **Auto** button too |
| `hasMargin` | `boolean` | `true` | |
| `viewUrl` | `string \| null` | `''` | Eye button opens it in a new tab (`noopener,noreferrer`). No URL → no button |
| `showView` | `boolean` | `true` | Needs a `viewUrl` as well |
| `viewTitle` | `string` | `'View page'` | Button title / aria text |
| `showAuto` | `boolean` | `false` | Shows the Auto button (hidden when disabled/readonly) |
| `autoLabel` | `string` | `'Auto'` | |
| `status` | `'idle' \| 'checking' \| 'available' \| 'taken'` | `'idle'` | Availability line; visible only if there is a non-empty value and status ≠ `idle`. `taken` also turns the border red and hides other messages |
| `checkingMessage` | `string` | `'Checking availability…'` | |
| `availableMessage` | `string` | `'Slug is available'` | |
| `takenMessage` | `string \| null` | `'This slug is already taken. Please modify the slug.'` | Falls back to that default when empty |
| `normalizeOnBlur` | `boolean` | `false` | On blur run `ckSlugify` (else only `trim`) |
| `messages` | `CkValidationMessages` | `{ pattern: '{label} can only use lowercase letters, numbers and hyphens' }` | Merged over the defaults; keyed by error name |
| `error` | `string \| null` | not set | Takes over the validation line with your own text (`null`/`''` shows nothing). Prefer `messages`. Hidden while `status === 'taken'` |
| `invalid` | `boolean \| null` | `null` | Force the red border. Default: `taken`, or control invalid and (touched or dirty) |

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `auto` | `void` | **Auto** clicked (only when `showAuto` and not disabled/readonly). Regenerate the slug in the handler |
| `blur` | `void` | Slug input blurs (after trimming / optional normalising) |

---

## E. Validation and patterns

| Rule | Source |
|---|---|
| `required` | Automatic (default on) |
| `maxLength` | Automatic when set |
| **Slug format** | **Not applied automatically.** Add `ckSlugValidator` to the `FormControl` |

`ckSlugValidator`: empty passes; otherwise the value is slugified (`ckSlugify`) and tested with `CK_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/`. Failure key is `pattern` (so the default "can only use lowercase letters, numbers and hyphens" message is used).

`ckSlugify('  Blue Masking Tape – 48mm ')` → `'blue-masking-tape-48mm'` (lowercase, trim, fancy dashes → `-`, spaces/underscores → `-`, other symbols dropped, no doubled or edge hyphens).

Message priority: custom `error` (if bound) → standard `ck-error` text (using `messages`) → hidden while `status = 'taken'` (availability line explains). The error appears when the control is touched or the border is invalid (`forceVisible`).

---

## F. Examples

### 1. Product slug with availability check

```ts
import { ckSlugValidator, ckSlugify, CkSlugStatus } from '@ck-core/ck-controls';

form = this.fb.group({
  title: ['', Validators.required],
  slug: ['', [ckSlugValidator]],
});
slugStatus: CkSlugStatus = 'idle';

regenerateSlug() {
  this.form.controls.slug.setValue(ckSlugify(this.form.controls.title.value));
  this.checkSlug();
}

checkSlug() {
  const slug = this.form.controls.slug.value;
  if (!slug || this.form.controls.slug.invalid) { this.slugStatus = 'idle'; return; }
  this.slugStatus = 'checking';
  this.api.slugExists(slug).subscribe(exists => (this.slugStatus = exists ? 'taken' : 'available'));
}
```

```html
<form [formGroup]="form">
  <ck-slug-input
    formControlName="slug"
    label="URL Slug"
    [prefix]="websiteUrl + '/products/'"
    [viewUrl]="publicUrl"
    [showView]="isPublished"
    [showAuto]="canEdit"
    [status]="slugStatus"
    [normalizeOnBlur]="true"
    (auto)="regenerateSlug()"
    (blur)="checkSlug()"
  ></ck-slug-input>
</form>
```

### 2. Optional slug with limit

```html
<ck-slug-input formControlName="slug" [required]="false" [maxLength]="60" hint="Leave empty to auto-generate"></ck-slug-input>
```

### 3. Custom wording

```html
<ck-slug-input formControlName="slug" [messages]="{ required: 'Please add a URL', pattern: 'Use a-z, 0-9 and hyphens only' }"></ck-slug-input>
```

### 4. Template-driven

```html
<ck-slug-input name="slug" [(ngModel)]="slug" [prefix]="'https://site.com/'" [required]="false"></ck-slug-input>
```

### 5. Read-only / disabled

```html
<ck-slug-input formControlName="slug" [readonly]="true" [prefix]="baseUrl"></ck-slug-input>
```

---

## G. Styling

| Variable | Used for |
|---|---|
| `--ck-slug-addon-bg` (`#f4f7fb`), `--ck-slug-addon-color`, `--ck-slug-addon-font-size` | Prefix chrome |
| `--ck-slug-focus-border-color` | Focus border |
| `--ck-slug-auto-color`, `--ck-slug-auto-hover-bg` (`#e8f1fb`) | Auto button |
| `--ck-slug-view-hover-bg` (`#eef2f7`) | Eye button hover |
| `--ck-slug-available-color`, `--ck-slug-checking-color`, `--ck-slug-taken-color` | Status line colours |
| `--ck-control-padding-x`, `--ck-control-placeholder-color`, `--ck-control-placeholder-opacity`, `--input-font-size` | Shared control tokens |

Classes: `.ck-slug__field` (`--invalid`, `--disabled`), `.ck-slug__prefix`, `.ck-slug__input`, `.ck-slug__auto`, `.ck-slug__view`, `.ck-slug__status--<status>`, `.ck-slug__error`.

Accessibility: `aria-label`, `aria-required`, `aria-invalid`, `aria-describedby` (status, error, hint); the status line is `aria-live="polite"`; the eye button has a title and aria text.

---

## H. Technical behaviour

- Typing writes the **raw** value on every keystroke; trimming/normalising happens on blur.
- `openView` uses `window.open(..., '_blank', 'noopener,noreferrer')` and is guarded for non-browser environments.
- `Auto` only emits; it never changes the value.
- Validators go through `CkManagedValidators`, so your own validators are preserved.
- Value type is always `string`.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| Uppercase / spaces accepted | Slug pattern is not automatic | Add `ckSlugValidator` and/or `[normalizeOnBlur]="true"` |
| Status line not visible | Value empty or `status="idle"` | Set a status after the lookup |
| Eye button missing | No `viewUrl` or `showView=false` | Provide both |
| Auto button missing | `showAuto` defaults to `false` | `[showAuto]="true"` (and not readonly/disabled) |
| Optional field marked required | `required` defaults to `true` | `[required]="false"` |

### Suggested tests

1. Blur with `normalizeOnBlur` converts `' Hello World '` to `hello-world`.
2. `ckSlugValidator`: `''` passes; `'Hello World'` passes (valid once normalised); `'!!!'` returns a `pattern` error (nothing is left after slugify).
3. `(auto)` emits when `showAuto` and enabled.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
