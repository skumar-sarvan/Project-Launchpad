# Trial 1: Contact form (junior)

| | |
| --- | --- |
| Persona | **Priya, junior developer**, 3 months in. Knows Angular basics, new to CK and to Designpluz patterns |
| Level | Low: one page, 6 fields, one API call |
| Prompt | "make a contact us page with name email and message" |
| Result | Pages and tests written. Checker: 0 errors, 0 warnings. Not compiled (no 22.3.3 package available) |

## Interview (as it would run)

**AI, round 1.** I checked the project and found no similar page. A few quick questions (reply "defaults are fine" if you like):
1. Should this be one page or steps? *Default: one page.*
2. Where does the user go after sending? *Default: stay on the page and show a thank-you message.*
3. What API call sends it? *Default: a placeholder, to be connected.*

**Priya:** "defaults fine, api is /contact I think"

**AI, round 2.** You listed name, email and message. Common extras on a contact page: phone (optional), a topic, and a consent tick. Want any of these? Here is what I would use:

| Field | CK control | Required |
| --- | --- | --- |
| Full name | `ck-input` | Yes |
| Email | `ck-input type="email"` | Yes |
| Phone | `ck-input type="tel"` | No |
| Topic (4 choices) | `app-ck-radio` | Yes |
| Message | `ck-textarea` (max 1000, with counter) | Yes |
| Consent | `ck-checkbox` | Must be ticked |

**Priya:** "yes add phone and topic. consent yes"

**AI, round 3.** Validation: email and phone formats come from CK. Message limited to 1000 characters. Warn about unsaved changes? *Default: no, it is a short form.*

**Priya:** "ok"

## Approved spec (short)

- Route: placeholder, `/contact`. Single page, one card.
- Success: the form is replaced by a "Message sent" panel with a "Send another message" button.
- Failure: a red message at the top of the form. The user's data stays.
- Data: `POST /api/contact` (placeholder).
- Not covered by CK: nothing.

## Files

| File | What it does |
| --- | --- |
| `contact.component.ts/html/scss` | The page |
| `contact.form.ts` | Builds the form and its rules (no Angular needed, so it is easy to test) |
| `contact.api.ts` | Model, mapper (trims text, drops an empty phone) and the service |
| `contact.form.spec.ts` | Tests for the rules and the mapper |

## UX and UI decisions made along the way

- **Inline success, not a toast.** A toast disappears. For a message the user wants confirmed, a panel that names the email address is clearer, and it offers "Send another message".
- **Failure stays on the form.** The error message is at the top with `role="alert"` so screen readers announce it. Nothing the user typed is lost.
- **First invalid field gets focus** when Send is pressed with problems, and every message shows at once.
- **The first field is focused on load** and uses browser autofill hints (`autocomplete` name, email, tel).
- **Two columns on desktop, one on mobile** with the Bootstrap grid. Fields use `hasMargin=false` inside the grid so the spacing comes from one place (`g-3`).
- **Radio buttons for 4 topics**, not a dropdown. Few choices should be visible without a click.
- **Counter on the message box** so the limit is not a surprise.
- **Optional is said in words** ("Optional. Only if you would like a call back.") instead of relying on the missing asterisk.
- **The Send button shows a spinner and cannot be pressed twice.**

## What this trial showed about the skill

1. **`ck-button` submits the form by default.** In 19.0.15 the default `type` is `submit`, and `cancel`, `custom` and `default` render as plain buttons. A Cancel button inside a form would submit it. The wiki does not say this. Added to the skill, with a note to confirm on 22.3.3.
2. **Do not use `allowAlphabets` for names.** It allows only letters and spaces, so it rejects O'Brien and Smith-Jones. Added to the field mapping.
3. **Layout inside grids:** `hasMargin=false` plus Bootstrap gaps. Added to the UX standards.
4. **Form-level failure and success** needed a decision the skill did not give. Added to the UX standards.
5. **The skill did not say what to use for colours and spacing before the skeleton exists.** These pages use Bootstrap 5.3 variables and utility classes. The skeleton needs a defined token list. Logged as an open question.
6. **Wiki gap:** the wiki does not say whether `required` on `ck-checkbox` requires a tick. The form adds `Validators.requiredTrue` itself to be safe.
