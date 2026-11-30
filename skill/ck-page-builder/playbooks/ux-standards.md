# UX standards

How every page built with this skill should look and behave. These were worked out by building six pages (see `trials/`). Follow them unless the developer says otherwise, and say so when you depart from one.

## Page layout

- Page container `lp-page`, then a header (title, one short line of purpose), then content in cards. Copy `templates/page-layout.scss` into the project if it is missing.
- Group fields in cards with a heading. Use `<fieldset>` and `<legend>` so screen readers announce the group.
- Use the Bootstrap grid inside a card: `row g-3`, `col-12 col-md-6`. Set `[hasMargin]="false"` on CK fields inside the grid, so spacing comes from one place.
- Put short fields on one row (state with postcode, open with close). One column on a phone.
- Long forms get a **sticky action bar** (`lp-actions`) at the bottom. Primary action on the right, Cancel or Discard on the left or beside it. A destructive action (Delete) sits apart from Save.
- Colours, borders and radius use Bootstrap or CK variables. Spacing uses Bootstrap utility classes. No raw values.

## Page states

Every page that loads data handles each of these. Pick the ones that apply.

| State | What the user sees |
| --- | --- |
| Loading | A skeleton shaped like the content (`lp-skeleton`), with hidden text "Loading ...". Not a blank page |
| Load failed | A message with a **Try again** button. Not a dead end |
| Not found | A plain message and a link back. No retry, it is not an error |
| Empty (nothing exists) | Says so, and offers the first action ("Add your first customer") |
| Empty (filters hide everything) | Says so, and offers **Clear filters**. A different problem from the one above |
| Conflict (someone else saved first) | Says so, explains that Reload loses their edits, and offers Reload |
| Saving | The button shows a spinner and cannot be pressed again |

## Forms

- **Ask only what is needed.** Mark optional fields with a hint ("Optional") as well as the missing asterisk.
- **On Save with problems:** mark every control touched so all messages show, then move the cursor to the first invalid field.
- **Enter key submits.** The Save or Next button is the form's submit button.
- **Cancel and Back are `type="button"`.** Otherwise they submit the form.
- **Save is off until something changes** on edit pages and settings pages, with "You have unsaved changes" in the bar (`aria-live="polite"`). A create form keeps Save on.
- **Never lose the user's data.** A failed save keeps every field as typed.
- **Unsaved changes guard** on every form page (use `templates/unsaved-changes.guard.ts`). Do not ask after a successful save or a delete.
- **Discard asks first**, says what it throws away, and the safe button ("Keep editing") is clear.
- **Clean values before sending:** trim text, lowercase emails, strip spaces from ABNs, empty optional text becomes null (edit) or is left out (create). Never send a confirm-password field.
- **Autofill:** set `autocomplete` on name, email, phone and address fields. Use `new-password` on new passwords.
- **Success:** a short toast for save-and-return flows. An inline panel when the user needs the confirmation to stay (contact form, application received), with a next action.
- **Failure:** a banner at the top of the form (`role="alert"`) for a form-level problem. Say what went wrong and what to do. A specific server problem (email taken) names the field and moves focus to it.
- **Names:** two fields (first, last). No forced capital letters, no letters-only rule.

## Choices

- Up to about 5 options: radio buttons, so nothing is hidden behind a click. More than that: a select.
- A single-select used as a filter needs an "All" option.
- Switch off and keep visible a field that does not apply right now (the same-day cutoff), rather than hiding it, so the layout does not jump. Clear its value when it is switched off.

## Wizards

- One parent form, one group per step. Steps live in one place, so Back loses nothing and the review reads the same data.
- A step that does not apply is a **disabled group**, not removed fields. It is skipped by validation and left out of the request.
- **Next** checks only the current step and shows all its messages. **Send** checks every step and jumps to the first incomplete one.
- **Focus moves to the new step's heading** on every step change.
- Step list: an ordered list (see `known-gaps.md`), not clickable. "Step 2 of 4" in the heading. `aria-current="step"`. Completed steps say "completed" for screen readers. On a phone show only the current name.
- Review step: plain text grouped by step, each group with an **Edit** button. After an Edit, the Next button says **Back to review** and goes straight back.
- A server error that belongs to an earlier step takes the user to that step, with the reason, and keeps every answer.
- Empty values on the review read "Not provided".

## Lists

- Keep search, filters, sort and page in the **address bar**. Refresh keeps them, Back steps through them, links can be shared. Read it defensively: a hand-edited link falls back to safe defaults.
- Cancel an out-of-date request when a newer one starts, so slow old results cannot overwrite new ones.
- Any filter change returns to page 1. A page past the end goes to the last real page.
- Show the result count ("Showing 1 to 25 of 132") and announce it (`aria-live="polite"`).
- Sort with a "Sort by" choice. Do not put raw `<button>`s in column headings.
- One row action at a time while it runs.

## Repeatable rows

- A form array of groups. Show an empty message, an **Add** button (`ck-add-button`), and a **Remove** button per row whose accessible name says which row ("Remove blackout period 2").
- Rebuild the whole array when loading, so loading twice never stacks rows.
- Put rules that concern the whole list (no overlaps) on the array and show them under it with `ck-error`.

## Wording

- Plain words. Say what happened and what to do next. No codes, no "Error:" prefixes.
- Buttons are verbs: "Save changes", "Add staff member", "Send application". Not "Submit" or "OK".
- Confirmations name the thing: "Delete Acme Pty Ltd? This cannot be undone."
- Australian spelling.

## Accessibility and phones

- Every field has a visible label. Icon-only buttons have an accessible name.
- Messages are announced: `role="alert"` for errors, `role="status"` for loading and results, `aria-live="polite"` for counts and "unsaved" text.
- Tables have a caption, `scope` on headers, and the first cell of a row as a row header.
- Keep focus styles. Respect reduced motion (the skeleton does).
- Tables scroll sideways inside their card on a phone. Forms stack to one column.
