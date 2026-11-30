# Playbook: other pages

Use for list, detail, dialog form, login and settings pages. For forms with fields, also use `form-page.md` for the field and validation questions.

Ask in rounds, skip what is already answered, and give a default for each question.

## List page

| ID | Question | Default |
| --- | --- | --- |
| L1 | What is listed, and which API call loads it? | Ask |
| L2 | Which columns or fields show for each row? | Ask for a list |
| L3 | Search, filters, sorting, paging? Which ones? | Search box only |
| L4 | Row actions? (open, edit, delete) | Open and delete, with a delete confirm |
| L5 | A "Add new" action? Where does it go? | Yes, to the create form |
| L6 | What shows when there are no results, and when the call fails? | Two different empty states (none exist, none match), and an error with retry |
| L7 | Should filters and the page be kept in the address bar? | Yes. Refresh keeps them, Back steps through them, links can be shared |
| L8 | Page size, and is paging done by the server? | 25, server |

Build lists as in `ux-standards.md` (Lists): filters mirror the address bar, out-of-date requests are cancelled, any filter change returns to page 1, sort is a "Sort by" choice, and the result count is announced.

**Gap to raise first:** the CK wiki has no data table or grid control. Other CoreKit projects use `@ck-core/ck-grid`, but it is not documented in the wiki. Ask the developer whether the project has `@ck-core/ck-grid`. If it does and it is not documented, say so and ask for its docs. Do not guess its inputs. If it does not, use the agreed fallback in `known-gaps.md` (a plain HTML table for display, CK for everything interactive), and log it.

Likely CK elements: `ck-search` (search box), `ck-button`, `ck-add-button`, `ck-multi-select-2` or `ck-date-range` (filters), `CkDialogService.deleteAsync`.

## Detail page

| ID | Question | Default |
| --- | --- | --- |
| T1 | What record is shown, and which API call loads it? | Ask |
| T2 | Which fields, grouped how? | Ask for a list, group by topic |
| T3 | Edit in place, edit on another page, or read-only? | Edit on the form page |
| T4 | Actions? (edit, delete, back) | Edit, delete with confirm, back |
| T5 | Any history or audit trail? | No. If yes, `cy-history` |

Likely CK elements: `ck-locked-field` for read-only values (or plain text in a layout), `ck-button`, `cy-history`, `CkDialogService.deleteAsync`.

## Dialog form

| ID | Question | Default |
| --- | --- | --- |
| G1 | What does the dialog do? | Ask |
| G2 | Fields and validation | As in `form-page.md` |
| G3 | Warn if closed with unsaved changes? | Yes |
| G4 | What happens on save? (close and refresh the parent) | Close, success message, refresh |

Use `CkDialogService.open` with a content component, `ck-dialog-frame` for the standard dialog layout. Read `reference/controls/ck-dialog.md` and `ck-dialog-frame.md` first.

## Login and password pages

Login, forgot password, reset password and account verification **always use `@ck-core/ck-auth`**, by default, with no question asked about it. Launchpad has a built-in skill for it (the "CoreKit auth" skill, shown below your instructions when the project has the package). Before writing any of these pages:

1. Read the skill's guide with `get_library_docs("guide")`, and the page of each piece you use (`ck-login`, `ck-forgot-password-request`, `PasswordService`, and so on).
2. Read `src/environments/environment.ts` for the API addresses, API key header, tenant and portal type. Never type an address or a key into a page. If the file does not exist, tell the developer to fill in the **API** screen in Launchpad first, and carry on with what you can.
3. If the project does not provide ck-auth yet (no `CK_AUTH_CONFIG` in its providers), include that set-up in the same proposal. The reference page `provide-ck-auth` shows it. Also add the route guards to `app.routes.ts`: `CKGuestGuard` for the public pages, `CKAuthGuard` for the rest.
4. If the package is not installed (no `@ck-core/ck-auth` in package.json), say so under "Still to do by hand" with the install command, instead of writing a page that cannot build.

Use the ready-made `ck-login` and password components unless the developer asks for a custom design. A custom login page still uses `AuthService.Login` and `CKAuthService.SaveUser`, never its own token handling.

CK elements for the fields: `ck-input type="email"`, `ck-password`, `ck-otp` for codes, `ck-button` with `loading`.

| ID | Question | Default |
| --- | --- | --- |
| A1 | Sign in with email and password, or something else? | Email and password |
| A2 | Forgot password and reset pages? | Yes |
| A3 | Two-step code (OTP)? | No |
| A4 | Where to go after login? | Home |

## Settings page

| ID | Question | Default |
| --- | --- | --- |
| S1 | What settings, and how are they grouped? | Ask for a list |
| S2 | Save all at once, or each setting as it changes? | Save all at once with one Save button |
| S3 | Which settings are on and off, and which are choices or text? | Ask |

Likely CK elements: `ck-toggle` for on and off, `ck-multi-select-2` for choices, `ck-input` for text, `ck-button`, `ToastService` for "Saved".

## Anything else

If the page type is not above, ask:
1. What is the page for, and who uses it?
2. What does the user see, and what can they do?
3. What data does it load or save?

Then propose a structure, run the gap check, write the spec and wait for approval as usual.
