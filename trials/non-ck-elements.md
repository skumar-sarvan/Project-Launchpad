# Non-CK elements

This stands in for the `docs/non-ck-elements.md` file the skill creates in a project. It lists everything built without a CK element, so the CK team can see what to add to `@ck-core/ck-controls`.

| Date | Element | Needed by | What was used instead | Suggested CK element |
| --- | --- | --- | --- | --- |
| 2026-11-30 | Step list (progress steps) | Trial 4, onboarding wizard | A plain ordered list with Bootstrap classes and tokens. Not clickable. Marked with `aria-current` | `ck-stepper` |
| 2026-11-30 | Data table | Trial 6, customers list | A plain HTML table (display only). `@ck-core/ck-grid` exists but is not in the wiki | Document `ck-grid`, or add a simple `ck-table` |
| 2026-11-30 | Pagination | Trial 6, customers list | Previous and Next `ck-button`s with a "Page n" label | `ck-pagination` |
| 2026-11-30 | Inline alert banner | All six trials | A `.lp-banner` block with `role="alert"` and Bootstrap theme colours. CK only has toasts and dialogs | `ck-alert` |
| 2026-11-30 | Loading skeleton | Trials 3, 5, 6 | A `.lp-skeleton` block that respects reduced motion | `ck-skeleton` |

Not gaps, so not listed: the `<fieldset>` and `<legend>` grouping, `<dl>` summary lists, `<table>` for display, and Bootstrap badges. These are layout and text, which the rules allow in plain HTML.
