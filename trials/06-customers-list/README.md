# Trial 6: Customers list (senior, with a CK gap)

| | |
| --- | --- |
| Persona | **Chris, senior developer** who knows CK has no grid and wants to see how the AI handles it |
| Level | High: no CK table, server-side search, filters, sort and paging, all kept in the address bar |
| Prompt | "Customers list. Search, filter by state, status and created date, sort, paginate, delete with confirm, link through to the customer. Use CK where it exists." |
| Result | Pages and tests written. Checker: 0 errors, 0 warnings. Not compiled |

## Interview (as it would run)

**AI, gap check first (the skill says raise gaps before writing):**
> The list needs a **data table**. `ck-controls` 22.3.3 does not have one in the wiki. `@ck-core/ck-grid` exists but is not documented here, so I will not guess its API.
> 1. **Use the closest CK element:** none.
> 2. **Compose from CK elements:** not possible.
> 3. **Plain HTML table for display**, with CK for everything you can click or type in (search, filters, buttons). Logged in `docs/non-ck-elements.md`.
> Or send me the `ck-grid` docs and I will use that.

**Chris:** "3 for now."

**AI, remaining questions:** Page size? *Default 25.* Should filters survive a refresh and be shareable as a link? *Default yes, in the address bar.* Row actions? *Default: open (link) and delete.*

**Chris:** "defaults"

Also logged: **pagination** and **inline alert** and **skeleton** are the same kind of gap (see `../non-ck-elements.md`).

## Approved spec (short)

- Route placeholder `/customers`. Filter card, results, page controls.
- Filters: search, state (many), status (one), created between, sort. All in the address bar.
- Load `GET /api/customers` with the filters; delete `DELETE /api/customers/{id}`. Placeholders.
- States: loading, error with retry, no customers at all, no customers match, results.

## Files

| File | What it does |
| --- | --- |
| `customers-list.query.ts` | Reads and writes the address bar, the filter options, and the "Showing 1 to 25 of 132" text. Plain functions |
| `customers-list.api.ts` | Row and page types, builds the request from the filters, the service |
| `customers-list.component.*` | The page |
| `customers-list.query.spec.ts` | Tests on reading and writing the address, the request, the counts and the filter state |

## UX and UI decisions

- **Filters live in the address bar.** Refresh keeps them, the Back button steps through them, and a link to a filtered list can be shared. The filter controls only mirror the address.
- **A hand-edited link cannot break the page.** Bad pages, sorts, dates and states fall back to safe defaults.
- **Stale results cannot overwrite new ones.** Typing quickly cancels the older request, so a slow early response never replaces the latest one.
- **Any filter change goes back to page 1.** Deleting the last row on a page, or opening a link past the last page, moves to the last real page.
- **Two different empty states.** "No customers yet" offers Add customer. "No customers match these filters" offers Clear filters. They are different problems.
- **The single-select Status filter has an explicit "All statuses"** choice, so a filter can be undone. (A first draft had no way back.)
- **Sorting is a "Sort by" choice**, not clickable column headings. A column heading would need a raw `<button>`, which the rules forbid, and a dropdown also works better on a phone.
- **The result count is announced** to screen readers when it changes. The table has a caption, column and row headers, and delete buttons say whose row they belong to ("Delete Acme Pty Ltd").
- **The table scrolls sideways on a phone** inside the card instead of squashing.
- **One delete at a time.** While one is in progress, the other delete buttons are off and the active one shows a spinner.

## What this trial showed about the skill

1. **The gap flow works.** The AI stopped before writing code, named the gap, did not guess the `ck-grid` API, offered the three choices and the "send me the docs" route, and logged the result. The log is already a useful list for the CK team (`../non-ck-elements.md`).
2. **Gaps come in families.** Stepper, table, pagination, alert and skeleton were each hit in more than one trial. The skill now tells the AI to log a gap once and reuse the same fallback everywhere, so pages look the same.
3. **A single-select filter needs an "All" option.** Added to the UX standards.
4. **Page state belongs in the address bar** for any list. Added to the list playbook as a default.
5. **Unverified in the wiki:** `ck-search` has `showInput` defaulting to false and an alias `toggle-search`, which suggests it may start collapsed. The page sets `showInput` explicitly. Needs a look in the demo app.
6. **Unverified in the wiki:** whether `ck-multi-select-2` in single mode can be cleared. That is why the explicit "All" option is used.
