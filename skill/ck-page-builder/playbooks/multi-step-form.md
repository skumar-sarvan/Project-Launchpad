# Playbook: multi-step form (wizard)

Use when a form is split into steps, for example onboarding, applications or registrations.

**CK has no stepper control.** The step indicator is a gap. Tell the developer once, early, and offer:
1. A simple step list built with plain HTML (layout and text) and tokens. Recommended. It is not clickable: a clickable list needs a raw `<button>`, which the rules forbid, and would skip validation. See `known-gaps.md`.
2. A custom stepper component under `shared/non-ck/`, logged as non-CK.

Everything inside each step uses CK controls as normal (see `form-page.md` for field and validation questions).

Ask in rounds. Skip anything already answered.

## Round 1: purpose and steps

| ID | Question | Default |
| --- | --- | --- |
| M1 | What is the wizard for, and what record does it create? | none, always ask |
| M2 | What are the steps, in order? Name each one | Suggest steps by grouping the fields (for example "Personal", "Business", "Review") |
| M3 | Is there a final review step before submit? | Yes |
| M4 | Can the user go back and change earlier steps? | Yes |
| M5 | Can the user jump to any step, or only move one at a time? | One at a time. Completed steps can be revisited |
| M6 | Are any steps conditional? (for example business details only for companies) | No |
| M7 | Should progress be saved as a draft so the user can come back later? | No. If yes, ask where it is saved (API or browser) |

## Round 2: fields per step

For each step, collect the fields as in `form-page.md` round 2, and propose a CK control for each from `field-mapping.md`. Show one table per step.

## Round 3: validation

| ID | Question | Default |
| --- | --- | --- |
| V1 | Must a step be valid before the user can go to the next one? | Yes. Show all errors if they press Next with problems |
| V2 | Special formats and limits per field | As in `form-page.md` |
| V3 | Rules across steps (for example a choice in step 1 changes the rules in step 3) | None |
| V4 | Any server checks before moving on? (for example ABN lookup at the end of step 2) | None |

## Round 4: data and behaviour

| ID | Question | Default |
| --- | --- | --- |
| D1 | One save at the end, or save each step to the API as the user goes? | One save at the end |
| D2 | Which API call or calls? | Ask for the endpoints. If unknown, use a placeholder service and say so |
| B1 | Warn about unsaved changes when leaving? | Yes, with `CkDialogService.beforeUnloadAsync` in a route guard |
| B2 | What happens after the final submit? | Success message, then a confirmation page or the record |
| B3 | Should the browser URL show the step? (for example `/onboarding/business`) | No, one route with step state. Yes if steps should be bookmarkable or linkable |

Decide yourself: the order of Back and Next buttons, button text, and how invalid steps are marked.

## Then

1. Run the gap check (stepper, and anything else).
2. Write the spec using `spec-template.md`. Include the step list and fields per step. Wait for approval.
3. Build, check with `checklist.md`, and hand over.

## What the finished wizard should include

- One parent `FormGroup` with one child `FormGroup` per step. Steps stay in one place so the review step and the final submit read from the same data.
- A small state holder (a signal for the current step, and which steps are complete).
- **Next:** validate the current step only. If invalid, mark that step's controls as touched so all messages show, and focus the first invalid field. If valid, move on.
- **Back:** always allowed, never loses data.
- A **review step** that shows the entered values as plain text in a read-only layout, with an "Edit" link back to each step.
- The final Submit `ck-button` with `loading` set during the call, blocked while saving, and a clear error dialog or toast if the save fails, **without losing the user's data**.
- Conditional steps removed from the flow, and their form group **disabled** so validation skips it and the request leaves it out. Do not delete or hide fields to do this. If the choice changes later, the group must switch back on or off correctly.
- **Send** checks every active step, not only the one on screen, and jumps to the first incomplete step with a message.
- After "Edit" on the review step, the Next button says "Back to review" and returns straight to the review.
- Focus moves to the step heading whenever the step changes. Enter in a field does the same as Next (or Send on the review).
- A server error that belongs to an earlier step (a duplicate email) takes the user back to that step with the reason, and keeps every answer.
- The unsaved-changes guard if B1 is yes.
- The step list marked up with accessible text (for example "Step 2 of 4, Business details, current").
- Tests for: Next blocked on an invalid step, Back keeping data, a conditional step being skipped, the review step showing the right values, and submit success and failure.
