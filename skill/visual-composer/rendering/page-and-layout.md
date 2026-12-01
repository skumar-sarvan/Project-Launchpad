# Storefront render contract: Page, layout and shared behaviour

Read from the storefront (`src/app/cms/cms-page-renderer.*`, `core/services/content-hub.service.ts`, `core/helpers/cms-layout*.helper.ts`, `core/helpers/cms-box-style.helper.ts`, `core/resolvers/cms-page.resolver.ts`, `app.routes.ts`). Element-level contracts are in the other files in this folder.

## 1. From URL to page

| Step | Behaviour |
| --- | --- |
| Route `''` | Home. Calls `GET content-hub/slug/2/` (empty slug, trailing slash) |
| Route `:slug` | Calls `GET content-hub/slug/2/{slug}`. Registered after all app routes, so app routes win |
| Reserved slugs (never CMS) | cart, customers, orders, invoices, contact, blog, news, projects, category, categories, brands, checkout, not-found, pages, settings, search, wishlist, quote-request, quote-success, register, login, forgot-password, forget-password, verify-account, set-password, reset-password, my-account, password. `/products` itself **is** a CMS page; only `/products/:slug` is reserved |
| Other content types | `/blog/:slug` (0), `/news/:slug` (1), `/projects/:slug` (3) use the same renderer |
| Failure | No item, HTTP not found, or `bodyJson` that is not valid JSON gives the in-page 404 (and a 404 status on the server render) |

`bodyJson` may be a JSON **string** or an object. Empty or missing `bodyJson` is treated as an empty page `{ rows: [], counter: 0 }` (renders blank, not 404).

## 2. Normalisation on load (`normalizeComposer`)

- Elements hidden everywhere (`hidden`, or hidden on desktop, tablet and mobile) are removed. Same for rows and sections.
- Column `verticalAlign` is resolved. Row column gaps are normalised.
- Hidden columns stay in the row (so sibling widths are unchanged) but are skipped at render.
- `collapsed` is ignored. Only `hidden` removes content. Per-device hiding is CSS classes.
- **Mirrored rows:** root-level `rows` whose ids also appear inside any section are dropped. Root `rows` that are not in a section render after the sections (the legacy flat layout). **When writing JSON by hand, put rows inside `sections` and keep root `rows` as an exact copy (as the admin does) or leave it empty. Never put different rows at the root.**
- Legacy element types are migrated at element parse time (see each element file).
- Unknown element `type` renders a visible dashed box "Unsupported block type: <type>", not a crash. Use that as a signal of a wrong type key.

## 3. Layout rules

- **Columns:** `flex` weights are converted to 12 Bootstrap units with `flexWeightsToSpans`. Each column gets `col-12 col-md-{span}`, so everything stacks below `md` (768px). A weight of 0, missing or invalid counts as 1. Weights do not have to sum to 12 on the storefront (they are proportioned), but the admin enforces a maximum of 12, so keep them summing to 12.
- **Width modes** (`containerMode`, section or row): `page`, `boxed`, `full`, `flush`. A stored `fullwidth: true` with no mode resolves to `full` on the storefront (the admin resolves it as `flush`). The admin rewrites `flush` to `full` on save, so pages from the admin only contain `page`, `boxed` or `full`.
- **Background:** `bgColor` and `bgImage` on sections and rows. `bgImage` is wrapped as a CSS `url()`, set to cover, centred and no-repeat. `paddingTop` and `paddingBottom` only apply when greater than 0.
- **Design fields** (margins, side padding, tablet and mobile padding, border, radius, `textColor`) come through `cms-box-style.helper.ts`. Colours must match the safe pattern (hex, rgb/hsl, `var(--x)`, named colour). Invalid values are dropped silently.
- **Ids:** the wrapper `id` is `htmlId` if valid (`^[A-Za-z][\w:.-]*$`), else the internal id (`sec1`, `row1`, `col1`, `el1`). Element `htmlId` may also sit in `data.htmlId`. Duplicate ids on a page are not checked: keep them unique.
- **Visibility:** `hideOnDesktop`, `hideOnTablet`, `hideOnMobile` become CSS classes (breakpoints 1025px+, 641 to 1024px, 640px and below).
- **Full height:** `fullHeight: true` or the class `fit-screen` (or `fit_screen`) on a section or row gives a minimum height of the viewport minus `--site-header-height` (default 9.25rem). `equalHeight: true` stretches columns and enables column `verticalAlign` (top, middle, bottom).
- **Element wrapper:** each element is wrapped in `.cms-page__element` plus its `cssClass` and visibility classes, with `marginTop` and `marginBottom` applied.

## 4. Special `cssClass` values that change behaviour

`cssClass` is a space-separated string on a section, row, column or element. These values have built-in behaviour on this storefront (site-specific theme hooks, check before using):

| Class | Where | Effect |
| --- | --- | --- |
| `home-banner` | section | Home hero: decorative animated SVG lines, and on mobile the banner plus the section directly after it (the "USP band") are fitted to one viewport using the measured band height. Needs a following section |
| `inner-banner` | section | Fixed-height shell where columns fill the height and content aligns |
| `line-anim` | any node inside a section | Adds a scroll-triggered line-draw overlay to the section |
| `fit-screen` / `fit_screen` | section or row | Viewport-height minimum (above) |
| Other classes | any | Passed through; only effective if the storefront stylesheets define them (for example the `wpb-*` and `oz-btn` classes) |

Rows containing a `milestone` (or legacy `counter`) element get special stacking and gap handling (`cms-page__cols--milestones`).

## 5. Rules for hand-written `bodyJson`

1. Top level: `{ "sections": [...], "rows": [<flattened copy of every section's rows>], "counter": <integer> }`.
2. Every node has a unique string `id`. Use `secN`, `rowN`, `colN`, `elN`, and set `counter` at or above the highest N used so the editor does not reuse ids when the page is opened.
3. Section: `{ "id", "collapsed": false, "rows": [...] }` plus optional width, background and design fields.
4. Row: `{ "id", "collapsed": false, "cols": [...] }`. Column: `{ "id", "flex": <1-12>, "elements": [...] }`.
5. Element: `{ "id", "type": "<registered key>", "data": { "<key>": "<string>" } }`. **Every `data` value is a string.** Lists are JSON-encoded strings. Booleans are `"true"` / `"false"`. Numbers are strings.
6. Use only type keys that are in the storefront registry (section 1 of each element file). The admin palette has types the storefront does not render.
7. Fill every key the element's contract marks as required. Optional keys can be left out only where the contract says a default applies.
8. Image and file URLs must be reachable public URLs (blob URLs are rewritten by the admin on save; hand-written values should already be public).
9. Validate by loading the page in the admin editor first, then viewing it on the storefront.
