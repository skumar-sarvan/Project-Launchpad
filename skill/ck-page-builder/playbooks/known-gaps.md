# Known gaps and the agreed fallback

These are things `@ck-core/ck-controls` 22.3.3 does not have. They came up repeatedly while building six pages. The rule is: **raise the gap, use the fallback below unless the developer chooses otherwise, and log it once** in `docs/non-ck-elements.md` (date, element, page that needed it, what was used, suggested CK element). Using the same fallback everywhere keeps every page looking the same and gives the CK team one clear list.

A fallback is plain HTML for layout and text, which the rules allow. It must never include a raw form control or a raw action `<button>`.

| Gap | Agreed fallback | Suggested CK element |
| --- | --- | --- |
| Stepper (progress steps) | An ordered list `<ol class="lp-steps">`, not clickable. Number or tick, step name, `aria-current="step"`, "completed" for screen readers. Styles in the page's own scss using Bootstrap variables | `ck-stepper` |
| Data table | A plain `<table class="table">` for display, inside `.table-responsive`, with a caption and header scopes. All interactive parts (search, filters, row buttons) are CK. **If the project has `@ck-core/ck-grid`, ask for its docs and use it. Never guess its API** | Document `ck-grid`, or add `ck-table` |
| Pagination | A `<nav>` with Previous and Next `ck-button`s (`type="button"`), and "Page n" text | `ck-pagination` |
| Inline alert or banner | A `.lp-banner` block (`lp-banner--error` or `--success`) with `role="alert"` or `role="status"`. CK only has toasts and dialogs | `ck-alert` |
| Loading skeleton | `.lp-skeleton` blocks shaped like the content, with hidden text "Loading ..." | `ck-skeleton` |
| Signature pad | Ask. Options: `ck-upload` of a signed image, or a custom component in `shared/non-ck/` | `ck-signature` |
| Rating, colour picker, rich text editor, chart | Ask. These are real choices (custom component or a library), not a layout fallback | |

Not gaps (plain HTML is allowed): `<fieldset>` and `<legend>`, `<dl>` summary lists, `<table>` for display, headings, Bootstrap badges, links.

Documents we still need before these pages can be built: `@ck-core/ck-grid` (data grids). `@ck-core/ck-auth` is covered by its own built-in skill (see the Login and password pages playbook).
