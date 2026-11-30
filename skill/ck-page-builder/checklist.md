# Checklist: run before showing the code

Go through every item. Fix what fails. If something cannot be fixed, tell the developer plainly.

## CK usage
- [ ] No `<input>`, `<select>`, `<textarea>` or action `<button>` in any template.
- [ ] No other UI library (Material, PrimeNG and so on) and no home-made copy of a CK element.
- [ ] Every `ck-` / `app-ck-` selector exists in `reference/`. Spelling checked (`ck-multi-select-2`, `app-ck-radio`, `ck-date`, `ck-typehead`, `ck-dayPicker`, `cy-history`).
- [ ] Every input and output used appears in that control's page. None invented.
- [ ] `CkControlsModule` is imported where CK elements are used. `<ck-toasts>` exists once in the app.
- [ ] Every directive, pipe and module used in each template is in that component's `imports` (`RouterLink`, `DatePipe`, `ReactiveFormsModule`, and so on). A missing one only fails at compile time.
- [ ] In a form, every `ck-button` that is not Save or Next has `type="button"`. Save and Next rely on the default submit so Enter works.
- [ ] No control is relied on for a value shape the wiki does not state (or it was checked in the typings, or the developer was asked).
- [ ] `ck-upload`: the project has `CkControlsModule.forRoot` or an `uploadHandler`. The hand-over says files upload immediately.
- [ ] Controls with the wrong default `required` setting are set correctly (`ck-input` defaults to required).
- [ ] Quirks handled: `ck-slug-input` validator added, `ck-tree-select` required checked by hand, password uses `ck-password`.
- [ ] Anything CK lacks was raised, the developer chose, and a non-CK component (if any) is in `shared/non-ck/` and listed in `docs/non-ck-elements.md`.

## Styling
- [ ] No raw colours, pixel spacing or font names in component styles. Tokens only (`var(--...)`).
- [ ] No edits to `*.generated.*` files.
- [ ] Layout uses plain HTML and Bootstrap classes only.

## Code
- [ ] Standalone components, signals, `inject()`, project folder layout.
- [ ] API calls only through a service. Mapper and model type exist.
- [ ] No `any` where a type is known. No unused code.
- [ ] No secrets, keys or environment values in code.

## Behaviour
- [ ] Reactive form built from the approved spec. Fields, rules and defaults match it.
- [ ] Submit blocked while invalid, all messages shown, focus on the first problem.
- [ ] Submit button shows loading and cannot be pressed twice.
- [ ] Success and failure handled as in the spec. A failure never loses the user's data.
- [ ] Loading, empty and error states exist for data that loads.
- [ ] Unsaved-changes guard present if the spec says so.
- [ ] Multi-step: Next validates the current step, Back keeps data, review step is correct, conditional steps skipped properly.

## UX (see `playbooks/ux-standards.md`)
- [ ] Every state that applies is handled and worded: loading skeleton, load failed with retry, not found, empty (two kinds on a list), conflict, saving.
- [ ] Save with problems shows every message and focuses the first invalid field. Enter submits.
- [ ] Edit pages: Save is off until something changes, and the bar says so. The unsaved-changes guard is on, and quiet after a save or delete.
- [ ] Values are cleaned before sending (trim, lowercase email, strip ABN spaces, empty optional becomes null or is left out). No confirm-password sent.
- [ ] Gaps use the fallback in `playbooks/known-gaps.md` and are logged once in `docs/non-ck-elements.md`.
- [ ] Wording is plain, buttons are verbs, confirmations name the thing, Australian spelling.

## Accessibility
- [ ] Every field has a visible label (or an aria label when the label is hidden).
- [ ] Buttons have clear text. Icons alone have an aria label.
- [ ] Focus order follows reading order. Focus styles are not removed.
- [ ] Step lists and error areas are readable by a screen reader.

## Tests and build
- [ ] Tests cover required fields, special validators, submit success and failure.
- [ ] The project compiles with no type or template errors. State plainly if you could not run the build.

## Hand over
- [ ] Files listed with what each does.
- [ ] A short plain explanation a junior can review.
- [ ] Anything the developer must do next is listed.
