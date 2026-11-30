# ck-date-range

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/ck-date-range/ck-date-range.component.ts` (+ `.html`, `.scss`), `src/lib/service/ck-date-time.ts`, `src/lib/service/ck-breakpoints.ts`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-date-range` |
| **Class** | `CkDateRangeComponent` |
| **Forms** | `ControlValueAccessor` **and** `Validator` (`NG_VALIDATORS`). Value is `[start, end]` strings or `null` |
| **Standalone** | No — declared/exported by `CkControlsModule` |
| **Change detection** | `Eager` |
| **Exported types** | `CkDateRangeValue = [string, string] \| null`, `CkDateRangeValueFormat = 'utc' \| 'local' \| 'date'` |

### Purpose

Date-range picker with preset ranges (Today, This Month, …), a dual-calendar popover on desktop, a bottom-sheet on phones/tablets (viewport < 992px), min/max limits, keyboard support and timezone-aware values.

### When to use

- Report filters, booking periods, "from–to" fields, single-day pick (`singleDatePicker`).

### When not to use

| Need | Use instead |
|---|---|
| Two independent date fields | Two [`ck-date`](./ck-date.md) controls |
| Time of day | **Not supported** (whole days only) |
| Binding by name only | **Not supported** — see the note below: there is **no `formControlName` input** |

> **Binding**: the control finds its form control through the host `NgControl` (`formControlName`, `[formControl]` or `ngModel` placed **on `<ck-date-range>`** all work because Angular's directive creates the `NgControl`), but `formControlName` is **not** a component input.

### Not supported

Time selection, multiple ranges, week-number display, custom day cell templates, `formControlName` as an `@Input`, tooltips on days.

---

## B. Installation and setup

```ts
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule, provideCkDateTimeConfig } from '@ck-core/ck-controls';

@NgModule({
  imports: [ReactiveFormsModule, CkControlsModule],
  providers: [provideCkDateTimeConfig({ timezone: 'Australia/Sydney' })],   // optional app-wide timezone
})
export class ReportsModule {}
```

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

The popup is moved to `<body>` while open, so set `--drp-*` variables on `:root`/`body`.

---

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `label` | `string` | `''` | Clicking it focuses the trigger |
| `hint` | `string` | `undefined` | |
| `tooltip` | `string` | `undefined` | |
| `tooltip-placement` | `CkTooltipPlacement` | `'top'` | |
| `placeholder` | `string` | `'Select dates'` | Shown when empty |
| `required` | `boolean \| string \| null` | `false` | Marker + `required` error when empty. Optional by default |
| `disabled` | `boolean` | `false` | |
| `clearable` | `boolean` | `false` | Shows a × button once a value exists; clearing emits `null` |
| `autoApply` | `boolean` | `true` | Commit when a preset is chosen / the range completes. `false` adds Cancel / Apply |
| `alwaysShowCalendars` | `boolean` | `false` | Show calendars immediately (no "Custom Range" step) |
| `customRangeLabel` | `string` | `'Custom Range'` | |
| `singleDatePicker` | `boolean` | `false` | One day (value is still `[day, day]`); one calendar, no presets |
| `defaultRange` | `string` | `undefined` | Preset name (case-insensitive) selected and emitted on load if no value is bound |
| `range` | `Record<string, [unknown, unknown]> \| null` | `null` | Custom presets `{ 'Label': [start, end] }` replacing the built-in ones |
| `showLastRanges` | `boolean` | `false` | Adds Last 7/30/90 Days and Last 6 Months |
| `showNextRanges` | `boolean` | `false` | Adds Next 30 Days |
| `hidePastDays` | `boolean` | `false` | Disallow days before today (also trims presets) |
| `hideFutureDays` | `boolean` | `false` | Disallow days after today |
| `minDate` / `maxDate` | `unknown` | `null` | Any accepted date shape; combined with `hidePastDays` / `hideFutureDays` |
| `isDateDisabled` | `(day: CkDay) => boolean` | `undefined` | `CkDay` = `'YYYY-MM-DD'`; return `true` to block (e.g. weekends) |
| `valueFormat` | `'utc' \| 'local' \| 'date'` | derived | See below. Overrides `isUtc` |
| `isUtc` | `boolean` | `true` | Shorthand: `true` → `utc`, `false` → `local` |
| `timezone` | `string \| null` | resolved | IANA zone. Invalid values are ignored. Getter returns the zone in effect |
| `weekStartsOn` | `'monday' \| 'sunday' \| 0 \| 1` | `'monday'` (`1`) | |
| `locale` | `string` | `'en-AU'` | BCP 47 for month/weekday names and displayed dates |
| `displayFormat` | `Intl.DateTimeFormatOptions` | `{ day: '2-digit', month: 'short', year: 'numeric' }` | Trigger text format |
| `alignDropdown` | `'left' \| 'right'` | `'left'` | Popover alignment (auto-flips to stay in view) |
| `limitLabelLength` | `boolean` | `true` | Passed to `ck-error` |

### Value formats

| `valueFormat` | Emitted value example (November, Sydney) |
|---|---|
| `utc` (default) | `['2026-10-31T13:00:00Z', '2026-11-30T12:59:59Z']` — start/end of the whole days in the timezone, as UTC instants |
| `local` | `['2026-11-01T00:00:00', '2026-11-30T23:59:59']` — wall-clock strings in the timezone |
| `date` | `['2026-11-01', '2026-11-30']` — date only, never shifted |

Accepted when **writing**: `[start, end]`, `{ startDate, endDate }`, `Date`, epoch ms, moment/dayjs objects, ISO timestamps and `YYYY-MM-DD` strings.

### Timezone priority

1. `[timezone]` input (explicit or API-supplied)
2. An offset carried in the written value (keeps that value's calendar date)
3. `CK_DATE_TIME_CONFIG.timezone` (`provideCkDateTimeConfig({ timezone })`)
4. Browser (`moment.tz.guess()`), then UTC

### Built-in presets

`Today`, `Yesterday`, (`Last 7 Days`, `Last 30 Days`, `Last 90 Days`, `Last 6 Months` with `showLastRanges`), (`Next 30 Days` with `showNextRanges`), `This Month`, `Last Month`. `hidePastDays` / `hideFutureDays` remove or trim the ones that don't fit.

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `rangeClicked` | `CkDateRangeValue` (`[string, string]` or `null`) | The committed value changes (Apply, auto-apply, preset, clear, `defaultRange` emitted on load). Same value goes to the form. Identical consecutive values are not re-emitted |

---

## E. Validation and patterns

The component is its own validator (it also needs `NG_VALIDATORS`, which is provided):

| Error key | Condition | Message |
|---|---|---|
| `required` | Both ends empty and `required` | `ck-error` "{label} is required" |
| `dateRangeIncomplete` | Only one end present | "Please select both a start and an end date" |
| `dateRangeInvalid` | An end cannot be parsed | "Please select a valid date range" |
| `dateRangeMin` | Start before `minDate` / today (with `hidePastDays`) | "Dates cannot be before …" |
| `dateRangeMax` | End after `maxDate` / today (with `hideFutureDays`) | "Dates cannot be after …" |

Unknown error keys with a `message` property are displayed by `ck-error`. The error shows when the control is touched (closing the popup marks it touched).

Reversed values (`end < start`) are swapped when read.

---

## F. Examples

### 1. Reactive form (UTC)

```ts
form = this.fb.group({ period: [null as [string, string] | null] });
```

```html
<form [formGroup]="form">
  <ck-date-range formControlName="period" label="Reporting period"
                 [required]="true" [clearable]="true" [showLastRanges]="true"
                 timezone="Australia/Sydney"
                 (rangeClicked)="onRange($event)"></ck-date-range>
</form>
```

### 2. Date-only value + default preset

```html
<ck-date-range formControlName="period" valueFormat="date" defaultRange="This Month" label="Month"></ck-date-range>
```

```ts
// value after load: ['2026-11-01', '2026-11-30']
```

### 3. Manual Apply, calendars always visible

```html
<ck-date-range formControlName="period" [autoApply]="false" [alwaysShowCalendars]="true" label="Dates"></ck-date-range>
```

### 4. Limits and blocked days

```html
<ck-date-range formControlName="stay" label="Stay" [hidePastDays]="true" [maxDate]="'2027-12-31'"
               [isDateDisabled]="isWeekend"></ck-date-range>
```

```ts
isWeekend = (day: string) => [0, 6].includes(new Date(day + 'T00:00:00Z').getUTCDay());
```

### 5. Single day

```html
<ck-date-range formControlName="day" [singleDatePicker]="true" valueFormat="date" placeholder="Pick a day"></ck-date-range>
```

### 6. Custom presets

```html
<ck-date-range formControlName="p" [range]="presets"></ck-date-range>
```

```ts
presets = { 'Q1': ['2026-01-01', '2026-03-31'], 'Q2': ['2026-04-01', '2026-06-30'] };
```

### 7. Template-driven

```html
<ck-date-range name="period" [(ngModel)]="period" valueFormat="local" [required]="false"></ck-date-range>
```

---

## G. Styling

Set on `:root` (or `body`) — the popup lives in `<body>`:

| Variable | Fallbacks |
|---|---|
| `--drp-primary` | `--color-primary` → `--primaryColor` → `#0558a9` |
| `--drp-primary-contrast` | `#fff` |
| `--drp-range-bg` | 11% of primary (`color-mix`) or `rgba(5,88,169,.1)` |
| `--drp-surface` | `#fff` |
| `--drp-text` | `--globalFontColor` → `#1f2933` |
| `--drp-muted` | `#6b7280` |
| `--drp-border` | `--input-border-color` → `#e3e8ef` |
| `--drp-hover` | `--ck-control-dropdown-hover-bg` → `#f2f5f9` |
| `--drp-radius` | `16px` |
| `--drp-field-height` | `--input-height` → `44px` |
| `--drp-field-radius` | `--input-radius` → `10px` |
| `--drp-z` | `1080` |

Preset options follow the shared dropdown tokens (`--ck-control-dropdown-font-size`, `-text-color`, `-item-padding`, `-item-radius`, `-selected-bg`, `-selected-color`, `-selected-font-weight`).

Classes: `.drp-field`, `.drp-trigger`, `.drp-layer`, `.drp-panel`, `.drp-preset`, `.drp-day` (`is-today`, `is-start`, `is-end`, `is-in-range`, `is-disabled`), `.drp-footer`.

Accessibility: trigger has `aria-haspopup="dialog"`, `aria-expanded`, `aria-label` ("Label: current range"), `aria-required`, `aria-invalid`, `aria-describedby`; the panel is `role="dialog"` (modal on compact); days have full-date `aria-label`s and `aria-pressed`; Esc closes (first closes an open month chooser).

---

## H. Technical behaviour

- **Popup layer** is appended to `document.body` and removed on destroy; position is recomputed on resize/scroll/visual-viewport changes (iOS keyboard aware) and flips above the field if there is more room.
- **Compact mode** (`max-width: 991.98px`): bottom sheet with backdrop; `body` scroll is locked while open.
- **Days are `YYYY-MM-DD` strings** internally, so display is not shifted by timezones; only the emitted value is converted.
- **`defaultRange`** emits after the view is initialised (via `setTimeout`) so a bound value (`ngModel`) can cancel it; a later `null` (form reset) clears the selection.
- `writeValue` with a partial range shows nothing; the validator reports `dateRangeIncomplete`.
- Closes on outside `pointerdown` (desktop) and `Escape`.
- `matchMedia`, `ResizeObserver`, `visualViewport` are used when present; SSR support is **Unverified**.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| `Can't bind to 'formControlName'` on `<ck-date-range>` | Not an input name collision — the directive must be on the host with `ReactiveFormsModule` | Import `ReactiveFormsModule`; use `formControlName="x"` as an attribute |
| Dates one day off in reports | Zone mismatch | Set `[timezone]` (or `provideCkDateTimeConfig`) to the business zone |
| Value is `Z` timestamps, API wants dates | Default `valueFormat` is `utc` | `valueFormat="date"` |
| Calendar appears behind a modal | z-index | `--drp-z` above the modal |
| Required but no error | Control untouched | Close the popup / `markAllAsTouched()` |
| `defaultRange` doesn't apply | Name not in `range` keys, or a value already bound | Use an existing key; clear the model |

### Suggested tests

1. Choosing "This Month" with `valueFormat="date"` writes first/last day of the month.
2. `required` + `null` → `required` error; one end only → `dateRangeIncomplete`.
3. `minDate` later than the start → `dateRangeMin`.
4. `clearable` × clears the value and emits `null` once.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
