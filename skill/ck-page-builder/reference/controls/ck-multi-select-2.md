# ck-multi-select-2

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-multi-select/ck-multi-select.component.ts` (+ `.html`, `.scss`, `ck-multi-select.model.ts`), `src/lib/directive/click-outside.directive.ts`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-multi-select-2` |
| **Class** | `CKMultiSelectComponent` |
| **Forms** | `ControlValueAccessor`. Single mode → the selected **id** (or `null`). Multiple → array of **ids** (`tableSelectView` → array of `{ name, id, isTeamLead }`) |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `OnPush` (subscribes to `control.events` and calls `markForCheck()`) |
| **Exported types** | `CkSelect2Modal`, `displayType`, `multiSelectOption`, helper `toCssClassSlug()` |
| **Built on** | Popper.js (`@popperjs/core`), `ngb-highlight`, `ck-clickOutside`, `ck-button`, `ck-error`, `ck-hint` |

### Purpose

One dropdown that does single select, multi select (tags, comma list or count; optional checkboxes and "Select all"), local or server-driven search, custom tag/option templates, extra text per option, "add new" button and a max-selected cap.

### When to use

- Any list of options too long for radios: pick one or many from `data`.

### When not to use

| Need | Use instead |
|---|---|
| Hierarchical options | `ck-tree-select` |
| Free-text with suggestions | `ck-typehead` |
| Few options, all visible | [`app-ck-radio`](./app-ck-radio.md) |
| Binding with `[formControl]` / `ngModel` **and** validation UI | **Not supported** — the control is found only through `formControlName` (see below) |

> **Binding rule**: `control` is looked up with `controlContainer.control.get(formControlName)`. Inside a `[formGroup]` use **`formControlName="field"`**. With `[formControl]` / `ngModel` the CVA still reads and writes values, but `required`, error display and touched tracking via `control` are **not** available.

### Not supported

Virtual scrolling, async paging (apart from `searchInputFilter` + your own fetch), grouping, drag-reordering of tags, `isPositionFixed` / `inputIsDisabled` (declared, not read — popper always uses `strategy: 'fixed'`), the `itemChanged` / `globalToggleChanged` outputs from the template (declared; no markup calls them), scroll-to-selected on open (`scrollIntoView` is intentionally a no-op).

---

## B. Installation and setup

```ts
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule, CkSelect2Modal } from '@ck-core/ck-controls';

@NgModule({ imports: [ReactiveFormsModule, CkControlsModule] })   // `.forRoot(...)` once in the root module
export class FeatureModule {}
```

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
@use '@ck-core/ck-controls/src/lib/styles/ck-dropdown-global.scss' as *;
```

Peer: `@popperjs/core`, `@ng-bootstrap/ng-bootstrap` (highlight).

---

## C. Inputs

### Data and fields

| Input | Type | Default | Notes |
|---|---|---|---|
| `data` | `Array<any>` | `[]` | Objects or primitives. Primitives become `{ id: String(v), name: String(v) }`. Re-setting keeps existing selections by id |
| `idField` | `string` | `'id'` | |
| `textField` | `string` | `'name'` | |
| `extraField` | `any` | `'name'` | Second text per option (shown with `showExtraField`); also produces a `labelField-<slug>` CSS class |
| `showExtraField` | `boolean` | `false` | |
| `disabledField` | `string` | `'disabled'` | Option property that disables it |
| `listSeparator` | `string` | `'\|'` | Between name and extra text |
| `isRequireSort` | `boolean` | `true` | Sort by name (`localeCompare`); id `-1` always first |
| `multiple` | `boolean` | `false` | Multi-select |
| `max-selected-items` | `number` | unlimited | Cap for multi mode (extra picks are ignored; checkboxes disable) |

Option objects may also carry `icon` (image URL rendered before the text), `class` (class for that icon) and `isTeamLead`.

### Label and state

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `any` | `undefined` | See the binding rule above |
| `label` | `any` | `''` | Also the placeholder (when `placeholder` not set) |
| `placeholder` | `any` | `'Select Value'` (or the label) | |
| `showCkLabel` | `boolean` | `true` | |
| `required` | `boolean` | **`false`** | Optional by default. `true` → `Validators.required` on the bound control + `*` |
| `disabled` | `boolean` | `false` | Calls `setDisabledState` |
| `hint` | `string` | `undefined` | |
| `tooltip` | `string` | `''` | |
| `tooltip-placement` | `'top' \| 'bottom' \| 'start' \| 'end'` | `'top'` | |
| `hasMargin` | `boolean` | `true` | |
| `modernStyle` | `boolean` | `false` | `modern-view` vs `normal-view` |
| `focus` | `boolean` | `false` | Focuses the container after view init |
| `tabindex` | `string` | `undefined` | Host `tabindex` |
| `error-text` | `string` | `"Please select <label>"` | Computed default; **not rendered** (messages come from `ck-error`) |
| `custom-error` | `object` | `{}` | Map of error key → message; replaces the `ck-error` text when the first error key is present |

### Display

| Input | Type | Default | Notes |
|---|---|---|---|
| `multiSelectOption` | `multiSelectOption` | `{ showCheckBox: false, showSelectAll: false, selectDisplayType: 'tag', selectAllText: 'Select All' }` | Merged over the defaults. `selectDisplayType`: `'tag'`, `'comma'` or `'count'` ("3 Selected" / "All 3 Selected") |
| `showCount` | `boolean` | `false` | Tags beyond `limitShowCount` are hidden and "+ N more" is shown |
| `limitShowCount` | `number` | `3` | |
| `truncateLimit` | `number` | `10` | Characters shown per tag (`truncate` pipe) |
| `tagTemplate` | `TemplateRef` | — | Tag content. Context `$implicit = { item, terms, type: 'tag' }` |
| `listTemplate` | `TemplateRef` | — | Option content. Context `$implicit = { item, terms, type: 'list' }` |
| `custom-tags` | `{ name: string; customClass?: string }[]` | `[]` | Extra read-only tags |
| `tableView` | `boolean` | `false` | Adds `ck2select-table` class and, in multi mode with more than `limitShowCount` selections, a removable list under the field |
| `tableSelectView` | `boolean` | `false` | Multi mode value becomes `{ name, id, isTeamLead }[]` |
| `ckSelectArrowUrl` | `string` | — | Custom arrow image (`appConvertToSvg`) |
| `max-height` | `number \| string` | `'160px'` | Number → px; `%`/`auto` → viewport-aware (160–360px) |
| `dropdown-width` | `number \| string \| null` | `null` | `null` = same width as the field |
| `customText` | `string` | `'No Results Found'` | |
| `fetchLoader` | `boolean` | `false` | Shows `loadingFetchText` |
| `loadingFetchText` | `string` | `'Loading...'` | |

### Search and behaviour

| Input | Type | Default | Notes |
|---|---|---|---|
| `search` | `boolean` | `false` | Search box inside the panel (filters `name` locally, case-insensitive, 150 ms debounce) |
| `searchPlaceholder` | `any` | `'Search'` | |
| `searchSelect` | `boolean` | `false` | Combobox style: the search box *is* the field (no separate trigger) |
| `searchInputFilter` | `boolean` | `false` | Do not filter locally; emit `searchChange` so you fetch results and re-set `data` |
| `tagSelection` | `boolean` | `false` | While filtering, keep selected items in the list |
| `selectOnKeyPress` | `boolean` | `true` | Single mode: arrow keys select as they move |
| `isOpen` | `boolean` | `false` | Open/close from code |
| `isDropdownOpen` | `boolean` | `false` | Single mode stays open after a pick |
| `add-new` | `boolean` | `false` | Show the "add new" button |
| `add-new-btn-label` | `string` | `'+ Add New'` | |
| `add-new-btn-class` | `string` | `'btn btn-primary btn-sm'` | |
| `new-item-value` | `any` | `Guid.createEmpty()` | Payload of `add-new-item` |

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `onSelect` | `any` (value, or id array / object array) | A pick or Select-all changes the selection (single mode: only on select) |
| `onDeselect` | `any` | An item is deselected / cleared |
| `added-item` | `CkSelect2Modal` | Multi: an item added |
| `removed-item` | `CkSelect2Modal` | Multi: an item removed (tag × or toggle) |
| `add-new-item` | `any` (`new-item-value`) | "Add new" clicked (then the dropdown closes) |
| `searchChange` | `string` | With `searchInputFilter`: typed term (lower-cased, trimmed; `''` on clear/close) |
| `onOpen` / `onClose` | `true` | Dropdown opens / closes (`onClose` also marks touched) |
| `itemChanged`, `globalToggleChanged` | `any` / `boolean` | Declared; **not wired** in the template |

---

## E. Validation and patterns

- Only **`required`** is implemented: `Validators.required` is added/removed on the bound control (consumer validators are untouched).
- Errors render below the field (`ck-error` with `label` and `control`) **only when** the control is touched and invalid **and** the dropdown is closed.
- `custom-error` example: `{ required: 'Pick at least one team' }` (the first error key on the control is looked up).
- `max-selected-items` is enforced in the UI, not as a validator.
- Min-selected, pattern — **Not supported** (add your own validator to the control).

---

## F. Examples

### 1. Single select

```ts
countries = [{ id: 1, name: 'Australia' }, { id: 2, name: 'New Zealand' }];
form = this.fb.group({ country: [null as number | null] });
```

```html
<form [formGroup]="form">
  <ck-multi-select-2 formControlName="country" label="Country" [data]="countries" [required]="true" [search]="true"></ck-multi-select-2>
</form>
```

Value: `1` (or `null`).

### 2. Multiple with checkboxes, select all and count

```html
<ck-multi-select-2 formControlName="teams" label="Teams" [data]="teams" [multiple]="true"
                   [multiSelectOption]="{ showCheckBox: true, showSelectAll: true, selectDisplayType: 'count' }"
                   [search]="true" max-selected-items="5"></ck-multi-select-2>
```

Value: `[1, 4, 7]`.

### 3. Tags with a "+N more"

```html
<ck-multi-select-2 formControlName="skills" label="Skills" [data]="skills" [multiple]="true"
                   [showCount]="true" [limitShowCount]="2" [truncateLimit]="14"></ck-multi-select-2>
```

### 4. Server search

```html
<ck-multi-select-2 formControlName="customer" label="Customer" [data]="results" [search]="true"
                   [searchInputFilter]="true" [fetchLoader]="loading" (searchChange)="find($event)"></ck-multi-select-2>
```

```ts
find(term: string) { this.loading = true; this.api.search(term).subscribe(r => { this.results = r; this.loading = false; }); }
```

### 5. Custom option template and extra text

```html
<ck-multi-select-2 formControlName="status" label="Status" [data]="statuses" textField="name"
                   extraField="description" [showExtraField]="true" listSeparator="–"></ck-multi-select-2>

<ck-multi-select-2 formControlName="user" label="User" [data]="users" [listTemplate]="userRow"></ck-multi-select-2>
<ng-template #userRow let-ctx>
  <strong>{{ ctx.item.name }}</strong>
</ng-template>
```

### 6. Add new

```html
<ck-multi-select-2 formControlName="tag" label="Tag" [data]="tags" [add-new]="true" add-new-btn-label="+ New tag"
                   (add-new-item)="openTagDialog()"></ck-multi-select-2>
```

### 7. Disabled options and disabled field

```ts
options = [{ id: 1, name: 'Active' }, { id: 2, name: 'Archived', disabled: true }];
```

```html
<ck-multi-select-2 formControlName="state" label="State" [data]="options" [disabled]="isLocked"></ck-multi-select-2>
```

---

## G. Styling

| Group | Variables |
|---|---|
| Field | `--input-height`, `--input-radius`, `--input-border-color`, `--input-border-width`, `--input-bg-color`, `--input-text-color`, `--input-font-size`, `--input-placeholder-color`, `--placeholder-opacity`, `--input-label-color`, `--ckLabel-font-size`, `--ckLabel-font-weight`, `--input-margin-bottom` (and the `--ck-control-*` equivalents) |
| States | `--ck-control-focus-border-color`, `--ckError-border-color`, `--ck-bg-active` / `--ck-input-bg-active`, `--ck-bg-default`, `--ck-control-chevron-size` |
| Tags | `--ck-control-tag-font-size`, `--ck-control-tag-font-weight`, `--ck-control-tag-height`, `--ck-control-tag-radius`, `--InputTagColor` |
| Dropdown | `--ck-control-dropdown-text-color`, `-font-size`, `-line-height`, `-max-height`, `-padding`, `-item-padding`, `-item-gap`, `-hover-bg`, `-selected-color`, `-radius`, `-border-color`, `-z-index`, `-offset-y`, `-disabled-opacity`, `-muted-color`, `-checkbox-size`, `-checkbox-border`, `-search-height`, `-scrollbar-thumb`, `-scrollbar-track` |
| Sub-menu | `--ck-control-submenu-bg`, `-submenu-border-color`, `-submenu-hover-bg`, `-submenu-selected-bg`, `--SubMenuBg`, `--subMenuInnerPadding`, `--SubMenuCheckboxBg`, `--SubMenuCheckboxStrokeColor`, `--SubMenuCheckboxStrokeWidth`, `--SubMenuCheckbox-Radius` |

Per-option colour hooks: options with an `extraField` value get the class `labelField-<slug>` (e.g. "Follow Up - Long" → `labelField-follow-up`), also on the extra text wrapper.

Accessibility: the options container has `role="listbox"`; the search input has an `aria-label`; the trigger is focusable (`tabIndex 0`), opens with Space/Arrow keys, closes with Escape/Tab; typing letters jumps to a matching option (500 ms buffer); Enter selects. Option `<li>` elements are not given `role="option"` — **Unverified** screen-reader quality for the listbox.

---

## H. Technical behaviour

- **Popper**: panel anchored `bottom-start` with `strategy: 'fixed'`, same width as the field unless `dropdown-width` is set; `flip` is disabled and the component chooses `top-start` only when there is not enough space below (visual-viewport aware for iOS). Re-evaluated on window resize (animation-frame throttled).
- **Value restore**: `writeValue` before `data` arrives stores the value and re-applies it in the `data` setter; an unmatched value is retried on the next `data` update.
- **Selection model**: ids compare strictly in `selectItem` but `writeValue` matches with `String(id)`, so `'1'` and `1` both select option `1`.
- **Outside click** closes the panel (`ck-clickOutside` directive) and marks the control touched.
- `ngb-highlight` highlights the search term in the option text.
- Resize listener and popper are cleaned up in `ngOnDestroy`.
- Browser APIs (`window`, `visualViewport`) are guarded by `isPlatformBrowser`; the popup requires a DOM.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| Required not enforced / no error text | Using `[formControl]`/`ngModel` | Use `formControlName` inside a `[formGroup]` |
| Preselected value not shown | `data` arrives later | Fine — it is restored when `data` is set; check ids match (`idField`) |
| `'ck-multi-select' is not a known element` | Wrong selector | Use `ck-multi-select-2` |
| Dropdown behind a modal | z-index | `--ck-control-dropdown-z-index` |
| Optional field shows nothing about required | `required` defaults to `false` | `[required]="true"` |
| `itemChanged` never fires | Not wired in the template | Use `onSelect` |
| Tags unreadable | `truncateLimit` default `10` | Increase it |
| Server search keeps old results | Re-set `data` with the new array | Replace the array reference |

### Suggested tests

1. Single mode: selecting an option writes its id; reopening shows it selected.
2. Multiple + `max-selected-items="2"`: the third pick is ignored.
3. `required` invalid when empty and touched with the panel closed; error hidden while open.
4. `searchInputFilter` emits `searchChange` with lower-cased text and does not filter locally.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
