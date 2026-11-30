# CoreKit Controls Wiki

**Package:** [`@ck-core/ck-controls`](https://pkgs.dev.azure.com/microknot/CoreKit/_packaging/CoreKit/npm/registry/) **22.3.3**  
**Audience:** freshers, juniors, seniors, and other project teams  
**Rule:** document only verified source behaviour — never invent APIs

This wiki explains how to install CoreKit, choose the right control, and configure inputs, validation, and styling **without** reading library source for day-to-day work.

---

## Contents

1. [Introduction](#introduction)
2. [Installation and setup](#installation-and-setup)
3. [Peer dependencies](#peer-dependencies)
4. [Styles and assets](#styles-and-assets)
5. [Control index](#control-index)
6. [Shared guides](#shared-guides)
7. [Naming mismatches / out of scope](#naming-mismatches--out-of-scope)

---

## Introduction

CoreKit Controls is an Angular **NgModule** library (`standalone: false`) of reusable form fields, selects, date/time pickers, upload, dialogs, toasts, and side navigation.

| Item | Value |
|---|---|
| npm name | `@ck-core/ck-controls` |
| Version documented | **22.3.3** |
| Angular peers | `^22.3.0` |
| Main module | `CkControlsModule` |
| Side nav module | `SideNavModule` (separate import) |
| Forms | Most fields implement `ControlValueAccessor` (CVA) |
| UI stack | Bootstrap 5, ng-bootstrap 21, Popper |

Local demo: `projects/ck-controls-demo` → `npm run serve-demo` (port **4600**).

Each control has its **own** Markdown file under [`controls/`](./controls/) using the same A–I template (Overview → Troubleshooting).

---

## Installation and setup

### 1. Install the package

```bash
npm install @ck-core/ck-controls
```

Use your org’s Azure Artifacts npm feed for `@ck-core/*` packages when required.

### 2. Import modules

```ts
import { NgModule } from '@angular/core';
import { CkControlsModule, SideNavModule } from '@ck-core/ck-controls';
import { environment } from '../environments/environment';

@NgModule({
  imports: [
    CkControlsModule.forRoot({
      apiUrl: environment.apiUrl,
      defaultImage: {
        profile: '',
        default: '',
      },
      projectName: 'MyApp',
      apiAuthentication: {
        header: 'Authorization',
        key: '',
      },
    }),
    SideNavModule, // only if you use ck-side-nav / app-side-nav-item
  ],
})
export class AppModule {}
```

`forRoot` provides the `ENVIRONMENT` token with `CkControlsConfig`.

### 3. Toast host (recommended once per app)

```html
<ck-toasts></ck-toasts>
```

Use `ToastService` and `CkDialogService` from `@ck-core/ck-controls` — see [services.md](./services.md).

### 4. Forms

`CkControlsModule` already imports `FormsModule` and `ReactiveFormsModule`. Bind CVA controls with `formControlName` or `[(ngModel)]` as shown on each control page.

---

## Peer dependencies

From `package.json` (install what your app needs):

| Package | Range |
|---|---|
| `@angular/animations` … `@angular/router` | `^22.3.0` |
| `@ck-core/ck-auth` | `^22.0.1 \|\| ^22.0.2-beta.17` (peer — **not** documented in this wiki) |
| `@ng-bootstrap/ng-bootstrap` | `^21.0.0` |
| `@popperjs/core` | `^2.11.8` |
| `bootstrap` | `^5.3.8` |
| `bootstrap-icons` | `^1.13.2` |
| `font-awesome` / `angular-font-awesome` | `^4.7.0` / `^3.1.2` |
| `dayjs`, `moment`, `moment-timezone`, `angular-moment` | see `package.json` |
| `guid-typescript`, `crypto-js` | see `package.json` |
| `ngx-daterangepicker-material` | `^22.6.1` |
| `rxjs` | `^7.8.0` |
| `zone.js` | `~0.15.0 \|\| ~0.16.0` |

---

## Styles and assets

Published with the library (`ng-package.json` assets):

- `ck-theme.scss` — primary CSS variables (`--ck-control-*`)
- `ck-dropdown-global.scss`
- `ck-date-picker-global.scss`
- `ck-field-icon.scss`, `ck-typography.scss`, `ck-spacing.scss`, `ck-dropdown.scss`
- `_ck-variables.scss`, `_ck-mixins.scss`

**Typical app styles (matches the demo):**

```scss
@use '@ck-core/ck-controls/ck-theme.scss';
@use '@ck-core/ck-controls/ck-dropdown-global.scss';
@use '@ck-core/ck-controls/ck-date-picker-global.scss';
```

> Exact `@use` paths depend on how the package is published/linked. Resolve from `node_modules/@ck-core/ck-controls` after install.

Override tokens safely in your app — see [conventions.md](./conventions.md#css-theming).

---

## Control index

### Text and common fields

| Control | Selector | CVA | Page |
|---|---|---|---|
| Input | `ck-input` | Yes | [ck-input.md](./controls/ck-input.md) |
| Textarea | `ck-textarea` | Yes | [ck-textarea.md](./controls/ck-textarea.md) |
| Password | `ck-password` | Yes | [ck-password.md](./controls/ck-password.md) |
| Checkbox | `ck-checkbox` | Yes | [ck-checkbox.md](./controls/ck-checkbox.md) |
| Radio | `app-ck-radio` | Yes | [app-ck-radio.md](./controls/app-ck-radio.md) |
| Toggle | `ck-toggle` | Yes | [ck-toggle.md](./controls/ck-toggle.md) |
| OTP | `ck-otp` | Yes | [ck-otp.md](./controls/ck-otp.md) |
| Slug | `ck-slug-input` | Yes | [ck-slug-input.md](./controls/ck-slug-input.md) |
| Locked field | `ck-locked-field` | No | [ck-locked-field.md](./controls/ck-locked-field.md) |
| Multi / tags | `ck-multi-input`, `tag-input` | Yes | [ck-multi-input.md](./controls/ck-multi-input.md) |
| Typeahead | `ck-typehead` | Yes | [ck-typehead.md](./controls/ck-typehead.md) |

### Buttons and search

| Control | Selector | CVA | Page |
|---|---|---|---|
| Button | `ck-button` | No | [ck-button.md](./controls/ck-button.md) |
| Add button | `ck-add-button`, `add-button` | No | [ck-add-button.md](./controls/ck-add-button.md) |
| Search | `ck-search`, `toggle-search` | No | [ck-search.md](./controls/ck-search.md) |

### Select and tree

| Control | Selector | CVA | Page |
|---|---|---|---|
| Multi-select | `ck-multi-select-2` | Yes | [ck-multi-select-2.md](./controls/ck-multi-select-2.md) |
| Tree select | `ck-tree-select` | Yes | [ck-tree-select.md](./controls/ck-tree-select.md) |
| Tree view | `ck-tree-view` | No | [ck-tree-view.md](./controls/ck-tree-view.md) |

### Date and time

| Control | Selector | CVA | Page |
|---|---|---|---|
| Date | `ck-date` | Yes | [ck-date.md](./controls/ck-date.md) |
| Date range | `ck-date-range` | Yes | [ck-date-range.md](./controls/ck-date-range.md) |
| Time | `ck-time` | Yes | [ck-time.md](./controls/ck-time.md) |
| Select time | `ck-select-time-picker` | Yes | [ck-select-time-picker.md](./controls/ck-select-time-picker.md) |
| Day picker | `ck-dayPicker` | Yes | [ck-day-picker.md](./controls/ck-day-picker.md) |
| Custom datepicker (internal) | `ck-custom-datepicker` | No | [ck-custom-datepicker.md](./controls/ck-custom-datepicker.md) |

### Upload, history, feedback

| Control | Selector | CVA | Page |
|---|---|---|---|
| Upload | `ck-upload` | Yes | [ck-upload.md](./controls/ck-upload.md) |
| History | `cy-history` | No | [cy-history.md](./controls/cy-history.md) |
| Toasts host | `ck-toasts` | No | [ck-toasts.md](./controls/ck-toasts.md) |
| Error | `ck-error` | No | [ck-error.md](./controls/ck-error.md) |
| Hint | `ck-hint` | No | [ck-hint.md](./controls/ck-hint.md) |
| Info tooltip | `ck-info-tooltip` | No | [ck-info-tooltip.md](./controls/ck-info-tooltip.md) |

### Dialogs and navigation

| Control | Selector | CVA | Page |
|---|---|---|---|
| Dialog | `ck-dialog` | No | [ck-dialog.md](./controls/ck-dialog.md) |
| Confirm | `ck-confirm-dialog` | No | [ck-confirm-dialog.md](./controls/ck-confirm-dialog.md) |
| Delete | `ck-delete-dialog` | No | [ck-delete-dialog.md](./controls/ck-delete-dialog.md) |
| Before unload | `ck-before-unload-dialog` | No | [ck-before-unload-dialog.md](./controls/ck-before-unload-dialog.md) |
| Dialog frame | `ck-dialog-frame` | No | [ck-dialog-frame.md](./controls/ck-dialog-frame.md) |
| Side nav | `ck-side-nav` | No | [ck-side-nav.md](./controls/ck-side-nav.md) |
| Side nav item | `app-side-nav-item` | No | [app-side-nav-item.md](./controls/app-side-nav-item.md) |

### Directives

| Directive | Selector | Page |
|---|---|---|
| Input mask | `[appInputMask]` | [app-input-mask.md](./controls/app-input-mask.md) |
| Click outside | `[ck-clickOutside]` | [ck-click-outside.md](./controls/ck-click-outside.md) |
| Inline SVG | `[ckInlineSvg]` | [ck-inline-svg.md](./controls/ck-inline-svg.md) |
| Convert to SVG | `[appConvertToSvg]` | [app-convert-to-svg.md](./controls/app-convert-to-svg.md) |
| Animate number | `[animateNumber]` | [animate-number.md](./controls/animate-number.md) |

---

## Shared guides

| Guide | Purpose |
|---|---|
| [conventions.md](./conventions.md) | Forms/CVA, labels, errors, validators, CSS, a11y, breakpoints |
| [control-selection-guide.md](./control-selection-guide.md) | “I need X → use control Y” |
| [services.md](./services.md) | `ToastService`, `CkDialogService`, `ViewportService`, `NavService`, … |
| [coverage-report.md](./coverage-report.md) | Full coverage matrix and gaps |

**Short convention summary:** prefer CVA + `formControlName`; use `label` / `hint` / `tooltip`; show errors via built-in UI or `ck-error`; theme with `--ck-control-*`; never invent inputs.

**Short selection tip:** text → `ck-input`; list → `ck-multi-select-2`; period → `ck-date-range`; files → `ck-upload`. Full matrix in the selection guide.

---

## Naming mismatches / out of scope

| People say | Reality |
|---|---|
| `ck-select-new` / `ck-select` | **Not found** — use `ck-multi-select-2`, `ck-typehead`, or `ck-tree-select` |
| `ck-multi-select` | Selector is **`ck-multi-select-2`** |
| `ck-datepicker` | Use **`ck-date`** |
| `ck-radio` | Selector is **`app-ck-radio`** |
| `ck-typeahead` | Spelled **`ck-typehead`** |
| `ck-history` | Selector is **`cy-history`** |
| `ck-grid` | Schematic only — not a runtime control here |
| `ck-auth` | Peer package — out of scope |
| Signature pad | **Not found** |
| Medicare | **Not supported** |

---

## Regenerating control scaffolds

```bash
node wiki/_meta/generate-all.js
```

Then deepen priority pages with richer descriptions as needed. Prefer keeping hand-written detail for `ck-input`, `ck-multi-select-2`, `ck-date`, `ck-date-range`, `ck-upload`, etc.
