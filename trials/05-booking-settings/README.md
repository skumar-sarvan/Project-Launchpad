# Trial 5: Booking settings (senior)

| | |
| --- | --- |
| Persona | **Alex, senior developer**, 10 years in. Wants the AI to ask few questions, get the rules right and not be patronising |
| Level | High: rules across fields, a repeatable list, fields that switch on and off, concurrent edits |
| Prompt | "Booking settings page. Open days and hours, slot length, which services are bookable, same-day cutoff, free-cancel window, blackout date ranges (repeatable, no overlaps), alert email. Save all at once, version check, discard changes." |
| Result | Pages and tests written. Checker: 0 errors, 0 warnings. Not compiled |

## Interview (as it would run)

Alex's prompt was close to a spec, so the AI asked **one question** and offered to proceed:

**AI:** I read the project and the prompt. Two assumptions, tell me if wrong, otherwise I will write the spec: (1) time fields are `ck-input type="time"` because the wiki does not say what `ck-select-time-picker` returns; (2) the API takes the settings back in the same shape with a `version`. Also: should same-day cutoff be required when same-day is on? *Default: yes.*

**Alex:** "all fine, yes required"

**AI:** Gap check: nothing missing in CK. Spec shown and approved.

## Approved spec (short)

- Route placeholder `/settings/booking`. Cards: Opening days and hours, Bookings, Blackout periods, Alerts.
- Rules: closing after opening; blackout periods may not overlap; same-day cutoff only when same-day is on; at least one open day and one service.
- Load `GET /api/booking-settings` and `/api/services` together; save `PUT` with the version. Placeholders.
- Save all at once. Discard asks first. Unsaved-changes guard.

## Files

| File | What it does |
| --- | --- |
| `settings.form.ts` | Model, the form, the two rules, switching the cutoff on and off, loading and saving, all as plain functions |
| `settings.api.ts` | Loads settings and services together, saves |
| `settings.component.*` | The page |
| `settings.form.spec.ts` | 10 tests on the rules, the repeatable list, loading twice, and the request |

## UX and UI decisions

- **Rules appear next to the fields they concern.** The hours rule is shown under the two time fields, the overlap rule under the list. Both use `ck-error` with a message carried on the error itself.
- **The cutoff field is switched off, not hidden**, when same-day booking is off, so the layout does not jump and the user sees the option exists. Switching it off also clears the value so a stale number is never saved.
- **The repeatable list has an empty message** ("No blackout periods yet"), an Add button, and a Remove button per row whose accessible name says which row ("Remove blackout period 2").
- **Loading twice never stacks up rows.** The list is emptied and rebuilt each time settings load, so Reload and Discard are safe.
- **Save and Discard are both off until something changes**, and the bar says "You have unsaved changes".
- **Discard asks first** and says what it throws away, with "Keep editing" as the safe button.
- **Periods are sorted by date and the days in order** before saving, so the saved data does not depend on the order the user clicked.
- **Services and settings load together**, so the page never shows half a form. One failure shows one retry.

## What this trial showed about the skill

1. **Senior users want almost no questions.** The skip rule handled it. The skill now says: if the prompt reads like a spec, state the assumptions in one message and proceed.
2. **`ck-error` shows any error that carries a `message`.** The wiki's overview of `ck-error` says unrecognised keys may supply their own `message`. That is how the group-level rules display. This also corrects trial 2: a server error can be set on a control as `{ server: { message: '...' } }` and shown by the control itself. Not yet confirmed on a running page, so the skill marks it "confirm in the demo app".
3. **`ck-error` on a form group or array** (not only a single control) is assumed to work because its `control` input takes an `AbstractControl`. Needs a check in the demo app.
4. **`ck-input type="time"` is documented as a native time input**, so its value is `HH:mm`. That is why it was chosen over `ck-select-time-picker`, whose value is not documented. The skill now prefers a documented control over a nicer undocumented one.
5. **`ck-date-range valueFormat="date"` gives `[start, end]` as `YYYY-MM-DD`.** Documented, so the overlap rule can compare them as text. Added to the field mapping.
6. **Repeatable rows are a pattern the skill had no words for.** Added to the UX standards: an array of groups, an empty state, an Add button, a named Remove button, rebuild on load.
