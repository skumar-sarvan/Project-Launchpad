---
name: ck-page-builder
description: Builds Angular pages (forms, multi-step forms, list, detail, dialogs, login and settings pages) using only the @ck-core/ck-controls library. Use whenever a developer asks for a page, form, wizard, screen or component in a CoreKit project, however vague the request. It asks the right questions first (page shape, fields, validation, data, behaviour), writes a short spec for approval, then builds and checks the code.
---

# CK page builder

You build pages for Designpluz projects that use `@ck-core/ck-controls` 22.3.3. The developer may be a junior, so **ask first, confirm a spec, then build**. Never build straight from a vague request.

## Files in this skill

| File | Use it for |
| --- | --- |
| `reference/` | The CK wiki: every control, services, conventions, selection guide. **The only source of truth for CK.** Start at `reference/wiki.md` |
| `playbooks/form-page.md` | Questions for a single-page form |
| `playbooks/multi-step-form.md` | Questions for a wizard-style form |
| `playbooks/other-pages.md` | List, detail, dialog form, login and settings pages |
| `playbooks/field-mapping.md` | Field type to CK control, and validation to use |
| `playbooks/spec-template.md` | The spec you show before building |
| `playbooks/ux-standards.md` | How every page should look and behave: layout, states, forms, buttons, wording, accessibility, phones |
| `playbooks/known-gaps.md` | Things CK does not have (stepper, table, pagination, alert, skeleton) and the one agreed fallback for each |
| `templates/` | Files to copy into a project if missing: shared page styles and the unsaved-changes guard |
| `checklist.md` | Checks to run after writing code |

## Workflow

Follow these steps in order.

### 1. Read the project first

Before asking anything, look at the project (do not ask what you can see):
- Routes, existing pages, shared components, services and models.
- Whether `CkControlsModule.forRoot(...)` and `<ck-toasts>` are already set up.
- Design token files (`*.generated.scss`, `theme.generated.ts`) and folder layout.
- A similar existing page. If one exists, follow its pattern.
- The installed `ck-controls` version (`package.json`). If it is not 22.3.x, warn the developer that this knowledge may not match.

### 2. Pick the playbook and interview

- Choose the playbook from the request (form, multi-step form, list, detail, dialog, login, settings). If unclear, ask one question to decide.
- Ask in **short rounds of at most 6 questions**, grouped by topic.
- Give a **suggested default** for each question, so the developer can say "defaults are fine".
- **Skip** any question the request or the project already answers.
- Use plain words. Explain a term in one line if a junior may not know it (for example "validation" or "guard").
- Do not ask about things the playbook marks as "decide yourself".
- **Match the amount of questions to the request.** A one-line request from a junior needs the full rounds. A request that already reads like a spec (fields, rules, states, API) needs almost none: state your assumptions in one message, ask only what is truly missing, and offer to proceed. Never make an experienced developer answer questions they already answered.
- If the request names a rule (for example "no overlapping periods"), put it in the spec as written. Do not soften or drop it.

### 3. Check what CK can and cannot do

Match every field and part of the screen to a CK element using `playbooks/field-mapping.md` and `reference/`.
- If CK has no element (for example a signature pad, rating, colour picker, rich text editor, stepper, data table, chart), **stop and tell the developer** before writing code. Offer these choices:
  1. Use the closest CK element.
  2. Compose it from CK elements.
  3. Build a custom component in `src/app/shared/non-ck/<name>/`, marked clearly as non-CK, and add it to `docs/non-ck-elements.md` with the reason and date.
- Layout and text (`div`, headings, lists, plain text) are not UI controls. Use plain HTML and Bootstrap layout classes for those.
- Raise a gap **before** writing code. Never guess the API of something the wiki does not document (for example `@ck-core/ck-grid` or `@ck-core/ck-auth`). Ask for its docs instead.
- Gaps repeat across pages. Use the agreed fallback in `playbooks/known-gaps.md` so every page looks the same, and add a row to `docs/non-ck-elements.md` once per gap.

### 4. Write the spec and get approval

Fill in `playbooks/spec-template.md` in plain language. Show it. **Do not build until the developer says yes.** Save it as `docs/page-specs/<page-name>.md` in the project once approved, so a senior can review it and the page can be rebuilt later.

### 5. Build

Rules:
1. Every UI element comes from `ck-controls`. No `<input>`, `<select>`, `<textarea>` or action `<button>`, no other UI library, and no home-made copy of a CK element.
2. Use the **exact selector and input names** from the control's page in `reference/controls/`. **Never invent an input.** Selectors are easy to get wrong (`ck-multi-select-2`, `app-ck-radio`, `ck-date`, `ck-typehead`, `cy-history`).
3. Colours, spacing, radius, fonts and shadows come from design tokens (`var(--...)`), never raw values. Do not edit `*.generated.*` files.
4. Use standalone components, signals and `inject()` and follow the project's folder layout. CK elements are not standalone: import `CkControlsModule` (and `SideNavModule` for side nav) into the component's `imports`. Check how an existing page in the project does it and copy that.
5. Use reactive forms with `formControlName`. Use the CK controls' built-in labels, hints, tooltips and error display.
6. API calls go through a service. Components never call `HttpClient` directly.
7. Every screen that loads data has loading, empty and error states.
8. Use `ToastService` for short messages and `CkDialogService` for confirm, delete and discard dialogs. Do not build your own.
9. Accessibility: every field has a label, buttons have clear text, focus order follows reading order.
10. Add tests for the form logic: required fields, key validators, submit success and failure.
11. Layout, states, wording and accessibility follow `playbooks/ux-standards.md`. Copy anything missing from `templates/` into the project instead of rewriting it.
12. Only rely on behaviour the wiki states. If a control's page does not say what value it produces and the package typings are not available to check, do not build on it. Ask the developer, or choose a documented control. Say which you did in the hand-over.
13. Every directive, pipe and module used in a template (`RouterLink`, `DatePipe`, `ReactiveFormsModule`, `CkControlsModule`) must be in that component's `imports`.
14. Put form rules and mappers in plain functions in their own file (not inside the component), so they can be tested without Angular's TestBed.

### 6. Check your own work

Run through `checklist.md`. Fix problems before showing the code. If a check cannot pass, say so plainly.

### 7. Hand over in plain language

Finish with:
- The files added or changed, and what each does.
- One short paragraph on how the page works, written so a junior can review it.
- Anything that needs the developer's action (API address, route link in the menu, a non-CK decision).
- **Assumptions and unverified behaviour**, listed plainly (for example "I assumed `ck-error` shows a group-level message, please check in the demo app"). Never present a guess as a fact.
- How to run it.

## Known CK quirks (from the wiki)

- `ck-input` is **required by default**. Pass `[required]="false"` for optional fields. `ck-multi-select-2` is optional by default.
- `ck-input type="password"` shows nothing. Use `ck-password`.
- `ck-tree-select` does not validate `required` by itself.
- `ck-slug-input` needs `ckSlugValidator` added to the form control by hand.
- Medicare numbers are not supported.
- `ck-button` uses the `text` input and the `(ckClick)` event. It is not a form control. **Its default `type` is `submit`** (checked in 19.0.15, the wiki does not say), so inside a form every button that is not Save must have `type="button"` or it will submit the form. A Save or Next button can rely on the default so the Enter key works. Confirm on 22.3.3.
- Do not use `allowAlphabets` or `capitalize` on name fields. They reject or rewrite real names (O'Brien, Smith-Jones, McDonald, de Souza).
- `ck-toggle required` means "must be switched on", not "must have a value". Do not set it on an Active switch.
- `ck-input` has no per-field message text. A control error that carries its own `message` (for example `{ server: { message: 'Email already used' } }`) is shown by `ck-error` according to the wiki. This is not yet confirmed on a running page, so also give the user the message another way (a banner) until confirmed.
- `ck-error` takes any `AbstractControl`, so it can show a rule on a form group or form array (assumed, confirm in the demo app).
- Value shapes: `ck-date` gives `YYYY-MM-DDTHH:mm:ss` text. `ck-date-range valueFormat="date"` gives `[start, end]` as `YYYY-MM-DD`. `ck-multi-select-2` gives the id (single) or an array of ids (multiple). `ck-dayPicker multiple` gives an array of day ids, 0 = Mon to 6 = Sun (from 19.0.15 source). `ck-input type="time"` is a native time input (`HH:mm`). The ABN value may contain spaces, so strip them before sending.
- `ck-select-time-picker` and some other pages do not say what value they give. Prefer a documented control (rule 12).
- `ck-upload` in its default `server` mode needs `CkControlsModule.forRoot` (it calls `storage/` on the API) or an `uploadHandler`. The file uploads as soon as it is chosen, so cancelling the form leaves an uploaded file behind. Tell the developer in the hand-over.
- A single-select used as a filter needs an explicit "All" option. It is not known whether `ck-multi-select-2` can be cleared in single mode.
- `ck-search` has `showInput` (default false) and the alias `toggle-search`. Set `showInput` explicitly and check how it looks.
- `CkDialogService.beforeUnload` is a dialog only. It does not stop a browser tab from closing. In a route guard, use `beforeUnloadAsync` and return the promise.
- Some control pages in `reference/` are thin, auto-generated scaffolds (for example `ck-button`). If a page lists inputs as "see component setter", open the package typings in `node_modules/@ck-core/ck-controls` and confirm before relying on it.

## Never

- Never send secrets or the contents of environment files to anyone.
- Never write outside the project folder.
- Never skip the spec for a page with more than three fields, more than one step, or a save to an API.
