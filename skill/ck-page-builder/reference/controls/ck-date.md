# ck-date

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-date/ck-date.component.ts` (+ `.html`, `.scss`, `ck-date.utils.ts`, `dateValidator.helpers.ts`, `ngb-date-custom-parser-formatter.ts`, `date-format-service.service.ts`, `ck-custom-datepicker/`)

> The selector is **`ck-date`**. There is no `ck-datepicker` selector.

## A. Overview

| | |
|---|---|
| **Selector** | `ck-date` |
| **Class** | `CkDateComponent` |
| **Forms** | `ControlValueAccessor` — value is an API date **string** (`YYYY-MM-DDTHH:mm:ss`), `''` / `null` when cleared |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |
| **Built on** | `NgbInputDatepicker` (ng-bootstrap), `moment-timezone`, `ck-custom-datepicker` (month/year navigator) |
| **Public helpers** | `CkDateFormatEnum`, `CkDateUtils`, `DateHelper`, `DateFormatService`, `NgbDateCustomParserFormatter` |

### Purpose

A single-date field: typed input with auto-inserted delimiters, a calendar popup (appended to `body`), min/max limits, optional timezone conversion and start/end-of-day handling.

### When to use

- Birth dates, due dates, start/end dates — one date per field.

### When not to use

| Need | Use instead |
|---|---|
| A start–end range in one control | [`ck-date-range`](./ck-date-range.md) |
| Date **and** time | **Not supported** — `ck-date` stores the date only (time part is `00:00:00`, or start/end of day when converting timezone). Pair with `ck-time` |
| Month/year only | **Not supported** |

### Not supported

Time selection, multiple dates, disabled-date lists (only min/max range), `ckCalendarIconUrl` (declared, but the icon markup is commented out in the template — the built-in calendar SVG is always used), `acceptNull` (declared, never read).

---

## B. Installation and setup

```ts
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({ imports: [FormsModule, ReactiveFormsModule, CkControlsModule] })   // `.forRoot(...)` once in the root module
export class FeatureModule {}
```

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
@use '@ck-core/ck-controls/src/lib/styles/ck-date-picker-global.scss' as *;   // popup is rendered in <body>
@use '@ck-core/ck-controls/src/lib/styles/ck-dropdown-global.scss' as *;      // month/year dropdowns
```

Peer packages: `@ng-bootstrap/ng-bootstrap`, `moment`, `moment-timezone`.

---

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `formControlName` | `string` | `''` | Parent `ControlContainer`; else host `NgControl` (late-bound in `ngAfterViewInit` too) |
| `label` | `string` | `''` | Also the placeholder base for the error text |
| `hint` | `string` | `undefined` | |
| `tooltip` | `string` | `undefined` | |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `id` | `string` | `Guid.create()` | Input id; `err-<id>` / `hint-<id>` derived |
| `name`, `class` | `string` | `''` | Declared; the native input is always `name="dp"` |
| `type` | `string` | `'date'` | Only used to decide the default error text |
| `required` | `boolean` (setter) | **`true`** | On by default (`*` + `Validators.required`); `null`/`undefined` is ignored |
| `disabled` | `boolean` (setter) | `false` | Disables input and calendar button |
| `readonly` | `boolean` | `false` | Text is read-only; calendar button remains |
| `value` | `string` (setter) | `undefined` | Initial value (runs `writeValue`) |
| `InputDateFormat` | `string` | `'DD/MM/YYYY'` | A `CkDateFormatEnum` value — see below |
| `minDate` / `maxDate` | `string \| Date \| Moment` | derived | `'today'`, an ISO string, a `Date` or a `Moment`. Default min = **1 Jan of (current year − `minYearValue`)**, default max = **1 Jan of (current year + `maxYearValue`)** |
| `minYearValue` | `number` | `100` | Years back for the default min |
| `maxYearValue` | `number` | `20` | Years forward for the default max (note: the *1 January* of that year) |
| `yearDropdownOrderBy` | `'asc' \| 'desc'` | `'desc'` | Year dropdown order in the popup navigator |
| `timezone` | `string` | `'Australia/Sydney'` | Used only when `convertTimezone` is true (and for range checks then) |
| `convertTimezone` | `boolean` | `false` | Convert to/from UTC for the API value |
| `dateType` | `'startDate' \| 'endDate' \| 'normal'` | `'normal'` | With `convertTimezone`: start/end of the day in `timezone` before converting to UTC |
| `container` | `string` | `'body'` | Only `'body'` is accepted (anything else is ignored; default is `'body'`) |
| `modernStyle` | `boolean` | `false` | Adds `modern-view` (else `normal-view`) |
| `showCkLabel` | `boolean` | `true` | |
| `hasMargin` | `boolean` | `true` | |
| `error-text` | `string` | `''` → `"Please enter <label>"` for `type="date"` | Declared; the template does not render it (messages come from `ck-error`) |
| `ckCalendarIconUrl` | `string` | `''` | **No effect** (template markup commented out) |
| `acceptNull` | `boolean` | `false` | **No effect** |

### `CkDateFormatEnum`

`DayFirstSlash 'DD/MM/YYYY'` (default), `MonthFirstSlash 'MM/DD/YYYY'`, `YearFirstSlash 'YYYY/MM/DD'`, `DayFirstDash 'DD-MM-YYYY'`, `MonthFirstDash 'MM-DD-YYYY'`, `YearFirstDash 'YYYY-MM-DD'`, `DayMonthNameYear 'DD MMM YYYY'`, `MonthNameDayYear 'MMM DD, YYYY'`, `DayFullMonthNameYear 'DD MMMM YYYY'`, `MonthFullNameDayYear 'MMMM DD, YYYY'`, `DayFirstSlashShortYear 'DD/MM/YY'`, `MonthFirstSlashShortYear 'MM/DD/YY'`, `DayMonthNameYearShort 'DD MMM YY'`.

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `onSelected` | `string` (API date, e.g. `'2026-11-26T00:00:00'`) | A date is chosen in the calendar, or a complete typed date passes the range check |

Typing/clearing, programmatic `setValue` and invalid dates do **not** emit `onSelected`. Use `control.valueChanges` for all changes.

---

## E. Validation and patterns

Validators applied through `CkManagedValidators` (consumer validators are preserved):

| Validator | When | Error key |
|---|---|---|
| `Validators.required` | `required` (default) | `required` |
| `DateHelper.minDateValidator` | always (min is never undefined — the default 100-year bound) | `minDate` `{ requiredMinDate, actualDate, reason }` |
| `DateHelper.maxDateValidator` | always (default `+20` years) | `maxDate` `{ requiredMaxDate, actualDate, reason }` |

Also set by the typed-input path: `invalidFormat: true` with `reason` when a complete typed date is out of the min/max range — `ck-error` shows the `reason` text. Out-of-range messages read "Date cannot be before DD/MM/YYYY" / "Date cannot be after …" (formatted with `InputDateFormat`).

Typed input:

- The text box has `maxlength="10"`; delimiters are auto-inserted only for numeric formats with `/` or `-` (`DD…`, `MM…`, `YYYY…`). Formats with month names (`DD MMM YYYY`, …) are **longer than 10 characters** and, with numeric auto-formatting off, cannot be typed completely — choose them only if users pick from the calendar.
- A date is committed when exactly 8 digits are present and the moment parse (strict) is valid; an empty box writes `''` when required, else `null`.
- `maxDate` / `minDate` set to `'today'` use `NgbCalendar.getToday()`.

Patterns beyond min/max (blackout days, weekends only) — **Not supported**.

---

## F. Examples

### 1. Reactive form

```ts
form = this.fb.group({
  dob: ['', Validators.required],
});
```

```html
<form [formGroup]="form">
  <ck-date formControlName="dob" label="Date of birth" [maxDate]="'today'"
           hint="DD/MM/YYYY" tooltip="Must be in the past"
           (onSelected)="onPicked($event)"></ck-date>
</form>
```

### 2. Optional, with limits

```html
<ck-date formControlName="due" label="Due date" [required]="false"
         [minDate]="'today'" [maxDate]="lastDay"></ck-date>
```

```ts
lastDay = new Date(new Date().getFullYear() + 1, 11, 31);
```

### 3. Custom format

```ts
import { CkDateFormatEnum } from '@ck-core/ck-controls';
fmt = CkDateFormatEnum.YearFirstDash;   // 'YYYY-MM-DD'
```

```html
<ck-date formControlName="start" label="Start" [InputDateFormat]="fmt"></ck-date>
```

### 4. Timezone: start / end of day to UTC

```html
<ck-date formControlName="from" label="From" [convertTimezone]="true" timezone="Australia/Melbourne" dateType="startDate"></ck-date>
<ck-date formControlName="to"   label="To"   [convertTimezone]="true" timezone="Australia/Melbourne" dateType="endDate"></ck-date>
```

The stored string is the UTC instant of that day's start/end in `timezone`; `writeValue` converts it back to the zone for display.

### 5. Template-driven

```html
<ck-date name="from" label="From" [(ngModel)]="from" [required]="false"></ck-date>
```

### 6. Read-only / disabled

```html
<ck-date formControlName="created" label="Created" [readonly]="true"></ck-date>
<ck-date formControlName="closed" label="Closed" [disabled]="true"></ck-date>
```

### 7. Change the display format after a calendar pick

The text that appears after choosing in the calendar comes from the ng-bootstrap parser/formatter, which reads the root singleton `DateFormatService.format` (default `'dd/MM/yyyy'`; formats starting with `yyyy` or `MM` change the order; the delimiter is always `/`):

```ts
constructor(private fmt: DateFormatService) { this.fmt.format = 'yyyy/MM/dd'; }
```

`InputDateFormat` is separate: it drives the placeholder, typed-input formatting/parsing and the min/max messages. Keep both aligned.

---

## G. Styling

The popup is attached to `<body>` (hence the global SCSS). Tokens:

| Area | Variables |
|---|---|
| Field | shared `--ck-control-*` and `--input-*` tokens (height, border, radius, text colour, focus border) |
| Popup | `--ck-control-calendar-bg`, `-border-color`, `-radius`, `-padding`, `-width`, `-shadow`, `-header-bg`, `-weekday-color`, `-day-font-size`, `-day-outside-color`, `-day-today-bg`, `-day-today-color` |
| Navigator (month/year) | `--ck-control-calendar-nav-bg`, `-nav-border-color`, `-nav-gap`, `-nav-padding`, `-nav-radius`, `-nav-month-min-width`, `-nav-year-min-width`, `-nav-trigger-bg`, `-nav-trigger-border`, `-nav-trigger-height`, `-nav-arrow-bg`, `-nav-arrow-border`, `-nav-arrow-size` |
| Dropdowns | `--ck-control-dropdown-*` (hover bg, text colour, max-height, padding, item radius, z-index, selected weight, muted colour) |
| Calendar button | `--ck-control-field-icon-*` (see `ck-field-icon.scss`) |

Classes: `.date_wrapper`, `.modern-view`, `.normal-view`, `.input-group`, `button.calendar`, `.custom-error-msg`, `ngb-datepicker.dropdown-menu` (global, z-index from `$ck-z-index-datepicker`).

Accessibility: calendar button has `aria-label="Open date picker"`; the input has `aria-required`, `aria-invalid`, `aria-describedby` (error id when invalid + touched); `autocomplete="new-password"` is set to suppress browser autofill.

---

## H. Technical behaviour

- **Value shape**: `toApiDate` formats `YYYY-MM-DDTHH:mm:ss`. Without `convertTimezone` the string is the **local** date at `00:00:00` (no zone offset). With `convertTimezone` the value is converted to UTC; `startDate` → start of day, `endDate` → end of day, `normal` → midnight in `timezone`.
- `writeValue` accepts anything `moment` can parse; invalid values clear the model.
- Out-of-range typed dates call `onChangeCallback(null)` and set `invalidFormat` + `reason` on the control.
- The default min/max (`currentYear ± minYearValue/maxYearValue`) are fixed when the component is created.
- Calendar disabled days come from `isDisabledDate` (min/max).
- The popup navigator (`ck-custom-datepicker`) replaces ng-bootstrap's header (`navigation="none"`).
- SSR: uses `Guid`, `moment` and `ngb` — full SSR support is **Unverified**.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| `ck-datepicker is not a known element` | Wrong selector | Use `ck-date` |
| Optional date shows `*` | `required` defaults to `true` | `[required]="false"` |
| Date shows one day off | `convertTimezone` with a zone different from the user's | Align `timezone` / `dateType`, or turn conversion off |
| Cannot select old dates | Default min is 100 years back | Set `minDate` / `minYearValue` |
| Cannot select dates beyond ~20 years | Default max is `1 Jan` of year + 20 | Set `maxDate` / `maxYearValue` |
| Long formats get cut off | Input `maxlength="10"` | Use a numeric format |
| Calendar picks display `dd/MM/yyyy` regardless of `InputDateFormat` | Display comes from `DateFormatService.format` | Set it (see F7) |
| Popup unstyled | Global SCSS not imported | Add `ck-date-picker-global.scss` |

### Suggested tests

1. Typing `01022026` becomes `01/02/2026` and sets a valid control value.
2. A date before `minDate` makes the control invalid with a "cannot be before" reason.
3. `onSelected` emits the API string when selecting in the calendar.
4. `convertTimezone` + `startDate` round-trips through `writeValue`.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
