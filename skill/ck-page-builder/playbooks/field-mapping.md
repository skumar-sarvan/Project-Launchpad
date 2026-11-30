# Field type to CK control

Source: `reference/control-selection-guide.md`, `reference/conventions.md` and the control pages, `@ck-core/ck-controls` 22.3.3. Always confirm the exact inputs on the control's own page in `reference/controls/` before using it.

## Controls

| The user enters | Use | Notes |
| --- | --- | --- |
| Short text | `ck-input` | `minLength`, `maxLength`. Do **not** use `allowAlphabets` or `capitalize` on names: they reject or rewrite real names (O'Brien, McDonald). They suit codes and similar fields |
| Email | `ck-input type="email"` | Email validator built in |
| Phone | `ck-input type="tel"` | Digits, spaces, `+`, `-`, `()` |
| Web address | `ck-input type="url"` | Adds `https://` and checks the format by default |
| Whole number | `ck-input type="number"` | `min`, `max` |
| Decimal or money | `ck-input type="number"` with `allowDecimal` and `decimalPlaces` | Use `inputGroupPrefix` for a currency sign. Do not use the legacy `prefix` input |
| Postcode | `ck-input type="postcode"` | |
| ABN | `ck-input type="abn"` | 11-digit check built in |
| TFN | `ck-input type="tfn"` | Weight check built in |
| Digits in a fixed pattern | `ck-input` with `mask` | For example `00 000 000 000`. Digits only, letters are not supported |
| Password | `ck-password` | Not `ck-input type="password"`. Check its page for strength rules and confirm-password options |
| Long text | `ck-textarea` | |
| One-time code | `ck-otp` | |
| URL slug | `ck-slug-input` | Add `ckSlugValidator` to the form control yourself |
| Yes or no (agree, tick) | `ck-checkbox` | |
| On or off setting | `ck-toggle` | |
| One of a few options (up to about 5) | `app-ck-radio` | Not `ck-radio` |
| One of many options | `ck-multi-select-2` | `data`, `idField`, `textField`. `search` for long lists |
| Many of a list | `ck-multi-select-2` with `multiple` | `max-selected-items` to cap |
| One from a remote list as they type | `ck-typehead` | Spelled with "head" |
| A choice from nested groups | `ck-tree-select` | `required` is not validated by itself |
| Free tags | `ck-multi-input` | |
| A date | `ck-date` | Not `ck-datepicker`. Value is text `YYYY-MM-DDTHH:mm:ss`. Cut it to `YYYY-MM-DD` for a date-only API. `minDate="today"` stops past dates |
| A start and end date | `ck-date-range` | Use `valueFormat="date"` to get `[start, end]` as `YYYY-MM-DD` |
| A time | `ck-input type="time"` (native, value `HH:mm`) | Documented, so safe. `ck-time` and `ck-select-time-picker` do not say what value they give, so check first (rule 12 in SKILL.md) |
| Days of the week | `ck-dayPicker` with `multiple` | Capital P. Value is an array of day ids, 0 = Mon to 6 = Sun (from 19.0.15 source, confirm on 22.3.3) |
| A list of repeatable rows | A form array of groups with `ck-add-button` and a Remove `ck-button` per row | See `ux-standards.md`, Repeatable rows |
| A file or image | `ck-upload` | Needs `CkControlsModule.forRoot` or an upload handler. Read its page first |
| A value the user must not edit | `ck-locked-field` | |

## Not in CK. Raise before building

Signature pad, rating stars, colour picker, rich text editor, stepper or progress steps, charts, Medicare number, and a data table (see `other-pages.md` for `ck-grid`). Offer the three choices in SKILL.md step 3.

## Validation

| Need | How |
| --- | --- |
| Required | `[required]="true"` on the control. Remember the defaults: `ck-input` is required unless you pass `false`, `ck-multi-select-2` is optional unless you pass `true` |
| Email, phone, URL, ABN, TFN, postcode | Use the matching `type`. Validators are built in |
| Length and number limits | `minLength`, `maxLength`, `min`, `max` inputs |
| Pattern | `pattern` input on `ck-input` |
| Other formats | `CkValidators` and `CkCommonValidators` (email, url, phone, noWhitespace, integer, decimal, ABN, TFN, Guid). See `reference/conventions.md` |
| Confirm password | `ck-password mode="new"` on the first field and `mode="confirm" confirmFor="<name of the first control>"` on the second. The match check is built in. Never send the confirm value |
| Two fields together (date order, time order) | A validator on the parent `FormGroup` that returns `{ key: { message: '...' } }`, and `<ck-error [control]="group" label="...">` under the fields. The wiki says `ck-error` shows an error that carries a `message`. Confirm in the demo app |
| Rule across a repeatable list (no overlaps) | A validator on the `FormArray`, shown with `ck-error` under the list |
| Server-side errors | Show a banner for the form, and move focus to the field it concerns. Use `CkDialogService.error` for a blocking message. Setting `{ server: { message } }` on the control should show under the field (see SKILL.md, confirm first) |
| Showing errors | The controls show them after the field is touched. On submit, mark all controls as touched |

## Messages after actions

| Situation | Use |
| --- | --- |
| Saved, short message | `ToastService.success` (needs `<ck-toasts>` once in the app) |
| Failed save | `CkDialogService.error(httpError)` |
| Confirm an action | `CkDialogService.confirmAsync` |
| Confirm delete | `CkDialogService.deleteAsync` |
| Leaving with unsaved changes | `CkDialogService.beforeUnloadAsync` in a `canDeactivate` guard |
