# Control selection guide

Use this page to pick the right `@ck-core/ck-controls` control. Always confirm the **real selector** on the linked wiki page.

**Related:** [Wiki home](./wiki.md) · [Conventions](./conventions.md) · [Coverage](./coverage-report.md)

---

## Quick chooser

| I need… | Use | Selector |
|---|---|---|
| Single-line text / email / phone / URL / number / ABN / TFN | [Input](./controls/ck-input.md) | `ck-input` |
| Multi-line text | [Textarea](./controls/ck-textarea.md) | `ck-textarea` |
| Password / confirm password | [Password](./controls/ck-password.md) | `ck-password` |
| Yes/no checkbox | [Checkbox](./controls/ck-checkbox.md) | `ck-checkbox` |
| One option from a short list (radio) | [Radio](./controls/app-ck-radio.md) | `app-ck-radio` |
| On/off switch | [Toggle](./controls/ck-toggle.md) | `ck-toggle` |
| SMS / email OTP code | [OTP](./controls/ck-otp.md) | `ck-otp` |
| URL slug with site prefix | [Slug](./controls/ck-slug-input.md) | `ck-slug-input` |
| Read-only locked value | [Locked field](./controls/ck-locked-field.md) | `ck-locked-field` |
| Tags / chips / multi free-text values | [Multi input](./controls/ck-multi-input.md) | `ck-multi-input` |
| Search-as-you-type from API list | [Typehead](./controls/ck-typehead.md) | `ck-typehead` |
| Dropdown single or multi select | [Multi select](./controls/ck-multi-select-2.md) | `ck-multi-select-2` |
| Nested tree options | [Tree select](./controls/ck-tree-select.md) | `ck-tree-select` |
| Single calendar date | [Date](./controls/ck-date.md) | `ck-date` |
| Start + end dates / presets | [Date range](./controls/ck-date-range.md) | `ck-date-range` |
| Clock time (spinner UI) | [Time](./controls/ck-time.md) | `ck-time` |
| Time from interval list | [Select time](./controls/ck-select-time-picker.md) | `ck-select-time-picker` |
| Weekdays Mon–Sun | [Day picker](./controls/ck-day-picker.md) | `ck-dayPicker` |
| File / image upload | [Upload](./controls/ck-upload.md) | `ck-upload` |
| Toolbar search box | [Search](./controls/ck-search.md) | `ck-search` |
| Primary / danger button | [Button](./controls/ck-button.md) | `ck-button` |
| “+ Add new” affordance | [Add button](./controls/ck-add-button.md) | `ck-add-button` |
| App side menu | [Side nav](./controls/ck-side-nav.md) | `ck-side-nav` |
| Toast notifications | [Toasts](./controls/ck-toasts.md) + `ToastService` | `ck-toasts` |
| Confirm / delete / discard dialogs | [Services](./services.md#ckdialogservice) | via `CkDialogService` |

---

## Text vs textarea vs password

| | `ck-input` | `ck-textarea` | `ck-password` |
|---|---|---|---|
| Lines | One | Many | One (masked) |
| Types | text, email, tel, url, number, abn, tfn, … | text | password modes |
| Strength meter / rules | No | No | Yes (optional) |
| Affix prefix/suffix | Yes | No | Eye toggle |

---

## Select family

| Need | Control | Notes |
|---|---|---|
| Flat list, single or multi | `ck-multi-select-2` | Search, tags, select-all options |
| Nested departments / categories | `ck-tree-select` | `children` field name configurable |
| Type to search remote results | `ck-typehead` | Callback-driven search |
| Free-form tags | `ck-multi-input` | Create local/API tags |

**Not found in this package:** `ck-select-new`, `ck-select`.

---

## Date and time family

| Need | Control |
|---|---|
| One date | `ck-date` |
| Range / presets / mobile sheet | `ck-date-range` |
| ng-bootstrap time spinner | `ck-time` |
| Dropdown of times every N minutes | `ck-select-time-picker` |
| Weekday selection | `ck-dayPicker` |

**Not a public selector:** `ck-datepicker` → use **`ck-date`**.  
`ck-custom-datepicker` is an internal helper for `ck-date`.

---

## Upload vs locked vs slug

| Need | Control |
|---|---|
| User picks files/images | `ck-upload` |
| Show an immutable system value | `ck-locked-field` |
| SEO / page URL slug | `ck-slug-input` (+ add `ckSlugValidator` yourself) |

---

## Feedback UI

| Need | Approach |
|---|---|
| Transient message | `<ck-toasts>` + `ToastService.success/error/...` |
| Confirm action | `CkDialogService.confirm` / `confirmAsync` |
| Delete confirm | `CkDialogService.delete` / `deleteAsync` |
| Leave page with dirty form | `CkDialogService.beforeUnload` / `SavableFormComponent` |

---

## Out of scope in this library

| Requested | Status |
|---|---|
| `ck-grid` | Schematic scaffolding only — **not** a runtime grid control |
| `ck-auth` | Peer package `@ck-core/ck-auth` — document separately |
| Signature pad | **Not found** |
| Medicare field | **Not supported** |

---

## Decision tips for juniors

1. Prefer a CoreKit CVA control when the screen is already a CoreKit form.
2. Match the **selector spelling** exactly (`ck-typehead`, `ck-multi-select-2`, `app-ck-radio`).
3. For lists: start with `ck-multi-select-2`; move to tree/typeahead only if nesting or remote search requires it.
4. For dates: use `ck-date-range` when the user picks a period; otherwise `ck-date`.
5. Never invent inputs — open the control’s wiki page and use the Inputs table.
