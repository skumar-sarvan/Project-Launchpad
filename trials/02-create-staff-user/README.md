# Trial 2: Add staff member (junior, a few months further on)

| | |
| --- | --- |
| Persona | **Sam, junior developer**, 8 months in. Has built forms, has not used password rules or server errors |
| Level | Low to medium: one page, 9 fields, a list loaded from the API, password rules, a duplicate-email error |
| Prompt | "I need a form to add a new staff user. Name, email, role, and they need a password." |
| Result | Pages and tests written. Checker: 0 errors, 0 warnings. Not compiled |

## Interview (as it would run)

**AI, round 1.** I looked at the project. There is no staff page yet, but there is a `/staff` route. A few questions:
1. Create only, or edit too? *Default: create only, edit later.*
2. After saving, go back to the staff list with a message? *Default: yes.*
3. Where do roles come from? *Default: an API call, with a placeholder.*

**Sam:** "create only, back to list, roles from api"

**AI, round 2.** Fields. You gave name, email, role, password. I suggest:

| Field | CK control | Notes |
| --- | --- | --- |
| First name, last name | `ck-input` | Two fields, not one "name". Easier to sort and greet |
| Email | `ck-input type="email"` | |
| Mobile | `ck-input type="tel"` | Optional |
| Role | `ck-multi-select-2` | One choice, loaded from the API |
| Start date | `ck-date` | Optional, not in the past |
| Active | `ck-toggle` | On by default |
| Password and confirm | `ck-password` ×2 | Rules checklist, match check built in |

**Sam:** "yes, skip start date" → **AI:** "It is optional and costs nothing to leave empty, I will keep it. Say if you want it removed." **Sam:** "ok keep"

**AI, round 3.** Email already taken is a common case. Should I handle it? *Default: yes, tell the user and put the cursor in the email field.* Warn about unsaved changes? *Default: yes.*

**Sam:** "yes both"

## Approved spec (short)

- Route `/staff/new` (placeholder). Three cards: Details, Role and access, Sign-in password.
- Save: `POST /api/staff`. Load roles: `GET /api/roles`. Placeholders.
- Success: toast "Staff member added", go to `/staff`.
- Errors: duplicate email (409) shown at the top with focus on the email field; roles failing to load shown with a "Try again" button.
- Unsaved-changes guard: yes. Not covered by CK: nothing.

## UX and UI decisions

- **Grouped into three cards** with headings (`fieldset` and `legend`, so screen readers announce the group) rather than one long list.
- **Sticky action bar** at the bottom, so Save is always in reach on a long page or a phone.
- **Cancel is a real "button", not "submit".** Otherwise it would submit the form (see findings).
- **Roles failing to load** does not break the page. The user sees why the Role field is empty and can retry.
- **A duplicate email is explained in words**, and the cursor goes to the email field. The message clears as soon as the email changes, so it never stays wrong.
- **The email is lowercased and trimmed** before sending, so `Sam@Example.com ` and `sam@example.com` are not two people.
- **Passwords:** `autocomplete="new-password"` so browsers offer to generate one, and `confirmPassword` is never sent to the API.
- **The guard does not nag after a successful save.**

## What this trial showed about the skill

1. **`ck-input` has no per-field message text.** The wiki says to use `provideCkValidationConfig` for global wording, or standalone `ck-error` with `messages`. So the AI must not invent a `custom-error` input on `ck-input`. **Correction made after trial 5:** the first version of this note said a server error cannot appear under the field. The `ck-error` overview in the wiki says an error that carries its own `message` is shown, so `setErrors({ server: { message } })` may well work. It is not confirmed on a running page, so this trial still uses a banner plus focus, which is safe either way. Worth confirming in the demo app, because showing the message under the field would be better.
2. **I used `routerLink` without importing `RouterLink`.** The checker did not catch it, and a compile would. The skill's checklist now has an explicit "every Angular directive and pipe used in the template is imported" item, and the checker prototype should check it.
3. **`ck-password` has `mode` and `confirmFor`**, which the wiki's input inventory missed. The control page has them. Confirms the rule: read the control page, do not trust the summary table.
4. **`ck-date` returns a string like `2026-12-01T00:00:00`.** The mapper has to cut it for a date-only API. Added to the field mapping.
5. **Avoid `capitalize` on name fields.** It rewrites what the user types, which is wrong for names such as McDonald or de Souza. Added.
6. **`ck-toggle required` means "must be on"**, not "must have a value". Added, so nobody sets it on an Active switch.
