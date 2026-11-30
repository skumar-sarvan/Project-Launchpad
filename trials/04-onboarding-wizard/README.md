# Trial 4: Customer onboarding wizard (mid to senior)

| | |
| --- | --- |
| Persona | **Mia, mid-level developer** moving towards senior. Has not built a wizard in this stack before |
| Level | Medium to high: 5 steps, one conditional, review step, rules across steps, server error that points back to a step |
| Prompt | "Onboarding wizard for new customers. Business or individual. Personal details, business details with ABN for businesses, contact and address, preferences with documents, then a review before submit." |
| Result | Pages and tests written. Checker: 0 errors, 0 warnings. Not compiled |

## Interview (as it would run)

**AI, round 1.** Wizard playbook. The prompt answered steps, conditional step and review. Questions left:
1. Save once at the end or step by step? *Default: once at the end.*
2. Can the user jump between steps? *Default: only forward in order, back freely, and Edit from the review.*
3. Save a draft so they can return later? *Default: no.*

**Mia:** "end, defaults, no draft"

**AI, gap check.** CK has no stepper. Options: (1) a plain step list in HTML, recommended; (2) a custom stepper under `shared/non-ck/`. **Mia:** "1".

**AI, round 2.** Fields per step, with proposed controls. Mia confirmed. The AI added one thing she had not said: the list of steps must change when the type changes, and fields for a skipped step must not block or be sent.

**AI, round 3.** Validation: contact days need at least one. Duplicate email from the server: take the user back to the Contact step with a message? *Default: yes.* **Mia:** "yes".

## Approved spec (short)

- Steps: About you, Business (businesses only), Contact, Preferences, Review.
- Each step validated before Next. Review, then one `POST /api/onboarding` (placeholder) returning a reference number.
- Not covered by CK: stepper, solved with a plain list marked up for accessibility, logged in `docs/non-ck-elements.md`.

## Files

| File | What it does |
| --- | --- |
| `onboarding.form.ts` | The form (one group per step), the step list, switching the business step on and off, moving between steps, and the review text. All plain functions, easy to test |
| `onboarding.api.ts` | Request model, mapper and service |
| `onboarding.component.*` | The page |
| `onboarding.form.spec.ts` | 10 tests across steps, validation, the request and the review |

## UX and UI decisions

- **One group per step, kept in one form.** The review and the final submit read the same data. Nothing is lost when going back.
- **The business step is a disabled group for individuals.** A disabled group is skipped by validation and left out of the request, so an individual cannot be blocked by hidden fields, and business data from an earlier choice is never sent.
- **Next checks only the current step**, shows every message in it, and moves the cursor to the first problem.
- **Enter key works.** Next and Send are the form's submit button, so pressing Enter in a field does the same as clicking.
- **Focus moves to the step heading** on every step change, so keyboard and screen reader users start at the top of the new step.
- **The step list is not clickable.** Moving uses Back, Next and Edit buttons, which keeps the "buttons are CK buttons" rule and avoids skipping validation. It is announced as "Step 2 of 4", marks the current step with `aria-current` and says "completed" for done steps. On a phone only the current name shows.
- **Review is plain text, not disabled fields**, grouped by step, each with an Edit button. After an edit, the button says **"Back to review"** and goes straight back, instead of walking through every step in between.
- **Submit checks every step**, not only the one on screen, and jumps to the first incomplete one.
- **A duplicate email returns the user to the Contact step**, with the reason and all their answers kept.
- **Empty values read "Not provided"** on the review, so a blank is never mistaken for a bug.

## What this trial showed about the skill

1. **Multi-step needs a rule for skipped steps** (disable the group, do not delete or hide fields). Added to the multi-step playbook.
2. **"Edit then Back to review"** is expected by users and was not in the playbook. Added.
3. **A stepper is a real gap.** Logging it each time is correct, but the plain list pattern should be written down once so every wizard looks the same. Added to the UX standards.
4. **A clickable step list would need a `<button>`, which the rules forbid.** Decision: not clickable. Added.
5. **The wiki does not say what `ck-select-time-picker` returns**, and it is missing from the old 19.0.15 package, so this wizard uses a radio for "best time" instead. The skill now says: if the value shape is not documented and cannot be checked in the typings, do not build on it. Ask the developer or choose another control.
6. **`ck-dayPicker` multiple mode returns an array of day ids** (0 for Mon to 6 for Sun in the 19.0.15 source). The wiki page does not say. The review maps ids to names. Needs confirming on 22.3.3.
