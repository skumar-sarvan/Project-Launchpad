# Playbook: single-page form

Use for create, edit or "details" forms on one page. For several steps, use `multi-step-form.md`.

Ask in rounds. Skip anything already answered. Each question has a default so the developer can reply "defaults are fine".

## Round 1: purpose and shape

| ID | Question | Options | Default |
| --- | --- | --- | --- |
| F1 | What is this form for, and what record does it save? | Free text | none, always ask |
| F2 | Create, edit, or both? | Create, edit, both | Both, one page reused |
| F3 | Is a single page right, or should it be steps? | One page, multi-step | One page. If more than about 12 fields, suggest multi-step |
| F4 | Where does it live? | Full page, inside a dialog | Full page |
| F5 | Where does the user go after saving? | Back to list, stay on page, open the record | Back to list, with a success message |

## Round 2: fields

Ask the developer to list the fields. A pasted list, a table or a sentence is fine. For each field you need:

| Detail | Notes |
| --- | --- |
| Name and type | text, email, phone, number, money, date, yes/no, one of a list, many of a list, file, long text |
| Required | Remember `ck-input` is required by default |
| Default value | Optional |
| Read-only on edit | For example an ID or created date |
| Options source | For lists: fixed values, or loaded from an API |

Then **propose the CK control for each field** using `field-mapping.md` and show it as a table. Ask the developer to confirm or change it.

If the developer has no list, ask: "What would you like a user to enter?" and offer a starter set based on F1.

## Round 3: validation

| ID | Question | Default |
| --- | --- | --- |
| V1 | Any field with special format rules? (ABN, TFN, postcode, phone, password strength, slug) | Use the matching CK type |
| V2 | Any length or number limits? (min, max, min length, max length) | None beyond the CK defaults |
| V3 | Any rule that involves two fields? (end date after start date, confirm password, one of two required) | None |
| V4 | Any check that needs the server? (duplicate email, ABN lookup) | None |
| V5 | When should errors show? | After the user leaves the field, and on submit |

Decide yourself: error wording comes from the CK controls. Only add custom messages when the default is unclear.

## Round 4: data and behaviour

| ID | Question | Default |
| --- | --- | --- |
| D1 | Which API call loads the record (edit) and which saves it? | Ask for the endpoint. If unknown, use a placeholder service method and say so |
| D2 | Do any lists (dropdowns) load from the API? | Fixed values unless told |
| B1 | Warn about unsaved changes when leaving? | Yes, with `CkDialogService.beforeUnloadAsync` in a route guard |
| B2 | Confirm before saving or deleting? | Confirm delete only |
| B3 | Success and failure messages? | `ToastService.success` on save, `CkDialogService.error` on failure |
| B4 | Who can see or edit this page? | Same as other pages in the project |
| B5 | Any button besides Save and Cancel? | No |
| B6 | Edit pages only: does the API return a version or timestamp, so two people editing at once can be detected? | Yes, assume a `version` field and send it back. Show the conflict state from `ux-standards.md` |
| B7 | Edit pages only: can the record be deleted from this page? | No. If yes, confirm with `deleteAsync`, and keep Delete apart from Save |
| B8 | Does the form upload files? | No. If yes, tell the developer the file uploads as soon as it is chosen |

If the request already answers these (a detailed prompt often does), do not ask again. State what you assumed.

## Then

1. Run the gap check (SKILL.md step 3).
2. Write the spec using `spec-template.md`. Show it and wait for approval.
3. Build, check with `checklist.md`, and hand over.

## What the finished form should include

- A reactive `FormGroup` built from the spec, with validators matching the spec.
- CK controls bound with `formControlName`, using the control's own `label`, `hint` and `tooltip`.
- A Save `ck-button` with the `loading` input set while saving, and disabled while saving. Block double submit. Cancel and other buttons use `type="button"`.
- The states, wording and layout in `ux-standards.md`. Success and failure follow its rules (inline panel or toast, banner for a form-level failure).
- On submit with errors: mark all controls as touched so every message shows, and move focus to the first invalid field.
- A service method for load and save, a mapper between the form value and the API model, and a model type.
- The unsaved-changes guard if B1 is yes.
- Tests for required fields, each special validator, and submit success and failure.
- Loading state while the record loads (edit) and an error state if loading fails.
