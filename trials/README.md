# Trials: running the skill as six different developers

On 30 Nov 2026 the `ck-page-builder` skill was run six times, each time as a different developer asking for a different page. Each trial has the request, the interview as it would run, the approved spec, the page code, tests, the UX and UI decisions, and what the trial taught the skill.

**These pages have not been compiled or run.** The only `ck-controls` on this machine is 19.0.15 (in an existing project) and the wiki documents 22.3.3. The CoreKit feed login was not used. What was checked is described under "How it was checked".

## The six trials

| # | Developer | Page | Level | What it exercises |
| --- | --- | --- | --- | --- |
| [1](01-contact-form/README.md) | Priya, junior | Contact form | Low | Defaults, six fields, inline success, failure keeps data |
| [2](02-create-staff-user/README.md) | Sam, junior | Add staff member | Low to medium | Password rules, list from the API, duplicate email, unsaved-changes guard |
| [3](03-edit-customer/README.md) | Jordan, mid | Edit customer | Medium | Load and save, five page states, upload, delete, conflict detection |
| [4](04-onboarding-wizard/README.md) | Mia, mid to senior | Onboarding wizard | Medium to high | Five steps, one conditional, review step, error that returns to a step |
| [5](05-booking-settings/README.md) | Alex, senior | Booking settings | High | Rules across fields, repeatable rows, fields that switch on and off |
| [6](06-customers-list/README.md) | Chris, senior | Customers list | High | A CK gap (no table), filters in the address bar, paging, delete |

Shared by all of them: [_shared/](_shared/) (the API contract the skeleton is assumed to provide, the page styles, the unsaved-changes guard). The CK gaps they hit are in [non-ck-elements.md](non-ck-elements.md).

## What to look at first

1. **The `README.md` in each trial.** The interview shows how the skill behaves for that level of developer, and the last section lists what it taught us.
2. **Trial 4 and trial 6** are the best test of the idea: they have the most rules and the biggest gap.
3. **The skill itself** changed because of these trials. See the 0.2.0 entry in [../CHANGELOG.md](../CHANGELOG.md).

## How it was checked

| Check | Result |
| --- | --- |
| Selectors, inputs and outputs of every CK element against the wiki's own inventory | 0 errors, 0 warnings across 39 source files |
| No raw `<input>`, `<select>`, `<textarea>` or `<button>` | None |
| No raw colours or fonts in styles. Only Bootstrap and CK variables | None |
| Every directive and pipe used in a template is imported | Pass (this check was added after trial 2, which had a missing `RouterLink`) |
| No component calls `HttpClient`, no non-CK UI library, no generated file edited | Pass |
| Unit tests | **Written but not run.** They test plain functions (form rules, mappers, address-bar parsing) |
| Compile, run, look at it in a browser | **Not done** |

To rerun the check: `node trials/_tools/ckcheck.mjs skill/ck-page-builder/reference trials`. The checker is a prototype of the `ck-guard` described in the plan. It proved useful (it also caught problems in its own early versions), but it cannot see a missing import in a `.ts` file or a wrong binding value.

## Things I could not confirm, and what each affects

| Unverified | Where it matters | How to settle it |
| --- | --- | --- |
| `ck-button` default `type` is `submit` (seen in 19.0.15) | Every form | Check 22.3.3 typings, or the demo app |
| `ck-error` shows a rule on a form group or array, and any error carrying a `message` | Trials 2 and 5 | Check in the demo app (`npm run serve-demo`, port 4600) |
| `ck-dayPicker multiple` returns an array of ids 0 to 6 | Trials 4 and 5 | Same |
| `ck-search` starts expanded when `showInput` is set | Trial 6 | Same |
| Whether `ck-multi-select-2` single mode can be cleared | Trial 6 (worked around with an "All" option) | Same |
| Whether `required` on `ck-checkbox` needs a tick | Trial 1 (worked around with `requiredTrue`) | Same |
| What `ck-select-time-picker` returns | Avoided in every trial | Same |
| Colour and spacing tokens | Every page uses Bootstrap 5.3 variables and utilities | The skeleton must define the token list |

## Suggested next steps

1. Open `skill/ck-page-builder/` in a real CK 22.3.3 project and run trial prompts 1, 4 and 6 for real. Compare with these pages.
2. Settle the table above using the demo app.
3. Send the `ck-auth` and `ck-grid` docs so login and list pages can be built properly.
4. Decide the token list for the skeleton.
5. Give the six pages to a developer at each level to review, which is the paper test from the plan.
