# Trial 3: Edit customer (mid-level)

| | |
| --- | --- |
| Persona | **Jordan, mid-level developer**, 3 years in. Has built CRUD screens, wants it done properly and quickly |
| Level | Medium: load and save, five states, upload, delete, unsaved changes, concurrent edits |
| Prompt | "Edit customer page. Business details, ABN, contact, address, logo. Needs delete. Don't lose changes if they navigate away." |
| Result | Pages and tests written. Checker: 0 errors, 0 warnings. Not compiled |

## Interview (as it would run)

Jordan's prompt already answered most questions, so the AI **skipped** them and asked only what was missing:

**AI:** I read the project. There is a `customers` list and a `CustomerApi` stub. Three things I need:
1. Is `PUT /customers/{id}` the save, and does the API return a version or timestamp so we can detect two people editing? *Default: assume a `version` field.*
2. After saving, stay on the page? *Default: stay, show a toast.*
3. Who can delete? *Default: anyone who can open the page.*

**Jordan:** "version field yes. stay. delete is admin only but that's the api's job"

**AI:** Proposed controls: locked `ck-locked-field` for the customer code, `ck-input` for text, `type="abn"`, `type="postcode"`, `ck-multi-select-2` for state, `ck-upload view="tile"` for the logo, `ck-textarea` for notes. **Gap check:** none. Spec approved.

(Result: two questions removed by the skip rule, and Jordan was asked 3 instead of 12.)

## Approved spec (short)

- Route `/customers/:id`. Cards: Business, Contact, Address, Notes.
- Load `GET /api/customers/{id}`, save `PUT` with the version, delete `DELETE`. Placeholders.
- States: loading skeleton, not found, load error with retry, conflict banner, save error.
- Save stays on the page. Delete goes to the list. Guard for unsaved changes.
- Not covered by CK: nothing.

## UX and UI decisions

- **Five states, each with its own message.** Loading is a skeleton that matches the form's shape. "Not found" is not an error and does not offer retry. A failed load does offer retry.
- **Save is disabled until something changes**, and the bar says "You have unsaved changes". This answers "did it save?" without opening a dialog.
- **A conflict (two people editing) is explained**, with a Reload button, instead of silently overwriting the other person's work.
- **Delete is separated** from Save, on the left of the bar, and asks first with the customer's name in the message. It does not use the page's normal buttons' look.
- **The customer code is locked**, with a lock tooltip saying why ("Set by the system").
- **The page title becomes the customer's name** once loaded.
- **Short fields share a row** (state and postcode on one line) and stack on a phone.
- **After a save the form becomes the saved version**, so the unsaved state is cleared and the next save uses the new version.
- **The guard does not ask when deleting.**

## What this trial showed about the skill

1. **The skip rule works.** When the prompt is detailed, the AI should ask almost nothing. Wrote this into the SKILL as an explicit example.
2. **A page needs more than a form: states.** The skill said "loading, empty, error". For an edit page the full set is loading, not found, load error, conflict and save error. Added to the UX standards.
3. **Version and conflict handling** is something a mid-level developer expects. Added as a question the AI asks for any edit page ("Does the API give a version or timestamp?").
4. **`ck-upload` default mode needs the app set up with `CkControlsModule.forRoot`** (it calls `storage/` on the API). If not, use `uploadHandler` or `mode="local"`. Added to the checklist as a check.
5. **An upload happens straight away.** If the user cancels the form, the file is already uploaded. Worth telling the developer in the hand-over. Added.
6. **The ABN value may contain spaces**, so the mapper strips them. The wiki does not say how `ck-input type="abn"` stores the value.
