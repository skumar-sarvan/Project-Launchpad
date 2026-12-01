# Storefront render contract: Commerce and data feeds

Elements covered: `products`, `categories` (aliases `category_grid`, `product_category`, `category_list`), `testimonials` (aliases `testimonial`, `testimonials_feed`), `projects_feed`, `project`.

Sources (storefront repo, relative paths under `src/app/`): `cms/cms-element.registry.ts`, `cms/cms-element-host.component.ts`, `core/services/content-hub.service.ts` (`normalizeElement`), `themes/theme.types.ts`, `themes/storefront/theme.registry.ts`, `themes/shared/block-display.util.ts`.
Admin repo: `src/app/shared/wpb-builder/models/wpb.definitions.ts`, `.../utils/wpb-display-fields.util.ts`.

## 0. Cross-cutting rules

- Element shape: `{ "id": "...", "type": "...", "data": { ... } }`. The host passes `element.data` (or `null`) as `elementData`. Unknown `type` renders the text "Unsupported block type: <type>" (`cms-element-host.component.ts`). No error is thrown.
- Registry keys are exact, case-sensitive after `trim()` (`resolveCmsElementComponent`).
- Parse-time migrations run in `ContentHubService.normalizeElement` in this order: category alias, testimonials alias, counter alias, then `project` data normalisation. Products, categories (after alias), testimonials and projects_feed have no other data rewrite.
- Boolean coercion for products and categories (`asBlockBool` / `asBool`): empty or missing gives the default. Real booleans pass. Strings are trimmed and lowercased, `true|1|yes` is true and `false|0|no` is false. Anything else gives the default.
- Boolean coercion for testimonials and projects_feed (`asBool` in the host and in `wpb-testimonials.util.ts`): empty or missing gives the default, otherwise ONLY the lowercased string `true` is true. `1`, `yes` and `on` are false. Always write `"true"` or `"false"`.
- Integer coercion: `parseInt(String(v),10)`. NaN gives the default. A real number passes. Testimonials' `asInt` also requires `> 0`.
- JSON-array fields (`products`, `categories`, `filterCategories`, `items`, `images`) may be a JSON string or a native array. Prefer a JSON string, because the admin writes strings. A string that fails `JSON.parse` is treated as follows. Products: comma-separated ids. Project `images` and `products`: split on `,` `;` or newline. Everything else: empty list.
- Envelope tolerance: a parsed value that is an object (not an array) is searched at paths. Products: `products`, `items`. Categories: `categories`, `items`. Testimonials: `data.items`, `items`. Projects: `data.items`, `items`. Use a plain array.
- Images are plain URL strings, used directly in `<img src>`. Use absolute URLs or site-relative paths.
- Section titles use `cms-section-title` with an optional `sectionTitleTag` of `h1`-`h6`, `p` or `div`. Empty means the block default (see each section). Unverified: how an invalid tag is handled (`cms/elements/shared/cms-section-title.component.ts` not read).

---

## 1. `products`

Source: `cms/elements/products/cms-products.component.ts` and `.html`, `cms/utils/migrate-products-block.util.ts`, `themes/products/products.parser.ts`, `themes/products/products.options.ts`, `themes/storefront/products/products.options.ts`, `themes/storefront/products/products.component.ts` and `.html`, `core/services/products-block-api.service.ts`, `shared/components/product-slider/*`.

### 1.1 Registry and migration
- Type key: `products`. No aliases.
- `normalizeProductsBlockData` (in the host): `source` defaults to `manual`. `filterCategories` defaults to `"[]"`. `isClearance` and `showCategorySidebar` are normalised to `"true"` or `"false"`.
- On the `/clearance` route (or `/clearance/...`) the host forces `isClearance=true` and `showCategorySidebar=true`, whatever the JSON says.

### 1.2 `data` keys read

| Key | Accepted | Default if missing | Notes |
| --- | --- | --- | --- |
| `source` | `manual`, `api_all`, `by_category` (case-insensitive) | `manual` | Any other value becomes `manual`. |
| `title` | string | `""` | Rendered only if non-empty. |
| `sectionTitleTag` | h1-h6, p, div | block default `h2` | |
| `subtitle` | string | `""` | |
| `products` | JSON array string/array of snapshots (see 1.3) | none | Manual mode only. Legacy: comma-separated id string. |
| `filterCategories` | JSON array of `{id, slug}` | `"[]"` | `by_category` only. A `slug` is required per row (see 1.4). |
| `maxProducts` | int | `12` | Host: `max(1, int||12)` for the parse and the API page size. API calls cap it at 48. The sidebar catalogue uses `clamp(1..48, default 24)`. |
| `isClearance` | bool (aliases `IsClearance`, `clearance`, `Clearance`, `is_clearance`) | false | true uses `POST promotions/paginate` instead of products. |
| `showCategorySidebar` | bool (aliases `ShowCategorySidebar`, `show_category_sidebar`) | false | true switches to the catalogue layout (see 1.5). |
| `emptyMessage` | string | `No products selected.` | Theme falls back to "There are no products to show in this section yet." if empty. |
| `backgroundColor` | CSS colour | `#ffffff` | Applied as inline `background-color`. |
| `fullWidth` | bool | true | true adds the `container-xl` class on the inner wrapper. |
| `equalHeight` | bool | true | |
| `cardStyle` | `default`, `compact` | `default` | Only `compact` has an effect. |
| `displayMode` | `auto`, `slider`, `grid`, `list` | `auto` | Unknown values behave like `auto`. |
| `sliderThreshold` | int | 4 | Used by `auto` only. |
| `itemsPerView` | int | 4 | **Read but not used by the slider** (see 1.5). |
| `itemsPerPage` | int | 12 | Grid/list pager only. |
| `showPaginationControls` | bool | false | Pager only in `grid` or `list`. |
| `showArrows`, `showPagination`, `loop`, `autoScroll`, `pauseOnHover` | bool | true, true, true, **true**, true | Each is also ANDed with `count > 1`. |
| `autoScrollIntervalMs` | int | 4500 | |
| `showImage`, `showName` | bool | true | |
| `showWishlist` | bool | true | |
| `showPrice`, `showAddToCart` | **ignored** | n/a | The host hard-codes `showPrice=false`, `showAddToCart=false`, `showViewProduct=true`. |

### 1.3 Manual item shape (`products` rows)
Parsed by `parseProducts`. Field lookup order (first non-empty):

| Output | Keys tried | Fallback |
| --- | --- | --- |
| id | `id` | `prod-<index>` (never dropped for a missing id) |
| name | `name` | `Product` |
| slug | `slug` | none |
| link target | `firstVariantSlug` or `FirstVariantSlug`, then `slug` | no link. Link is `['/products', slug]`. |
| image | `imageUrl`, then `thumbnailImageUrl` | placeholder image is shown |
| srcset | `thumbnailImageMedia` only when the image URL equals `thumbnailImageUrl` | none |
| price | `unitPrice`, then `price` (number or numeric string) | `null`. Price is never displayed anyway (`showPrice=false`). |

- A row that is a non-empty string becomes `{id: s, name: s}`, which has no link or image. Not recommended.
- Rows are sliced to `maxProducts`.
- **The card renders from the stored snapshot. There is NO refetch.** A product without `slug` or `firstVariantSlug` renders but is not clickable and has no "View product" link.

### 1.4 Data sources
| `source` | Behaviour | Endpoint | Failure or empty |
| --- | --- | --- | --- |
| `manual` | Uses the `products` snapshot only. | none | Empty list shows the empty state. |
| `api_all` | Latest N, ordered by `Name`. | `POST {apiUrl}products/paginate` body `{pageNumber:1,pageSize:N,orderBy:'Name',fields:'',includeDeleted:false,searchFilters:[]}`. Clearance: `POST {apiUrl}promotions/paginate` with `orderBy:''` and `customerId` (null for guests). | `catchError` gives an empty list, so the empty state shows. While loading the host shows the text "Loading products…". |
| `by_category` | Slugs come from `filterCategories[].slug`. | Non-clearance: `POST {apiUrl}products` body `{..., categorySlugs:[...]}`. Clearance: `POST promotions/paginate` with `searchFilters` `{field:'CategorySlug',operator:'=',value:slug,combineWith:1}` per slug. | **No slugs, so an empty list is returned without any request.** Rows with only an `id` and no `slug` are ignored. |

Empty state: `app-empty-state` panel with the title "No products available", a "Browse products" button linking to `/categories`, and the description from `emptyMessage`. The block's `title` and `subtitle` still show above it.

### 1.5 Display logic
- Slider vs grid (`ProductsThemeComponent.sliderConfig`): slider when `displayMode==='slider'`, or when the mode is not `grid` or `list` and `count >= sliderThreshold`. Otherwise it is a static grid. `list` sets `itemsPerView:1` (one column) and is not a slider. The slider also needs `items.length > 1`.
- **Columns are NOT driven by `itemsPerView`.** They are fixed in `PRODUCT_SLIDER_VIEWS`: 4 on desktop (1200px and up), 3 (992px and up), 2 (768px and up), 1 below that. `itemsPerView` only has an effect through the `list` mode cap of 1.
- Pagination (`showPaginationControls=true`) only applies in `grid` or `list` when `count > itemsPerPage`. It shows "Previous / Page x of y / Next" buttons. It is client-side only, over the items already loaded (capped by `maxProducts`).
- `showCategorySidebar=true` replaces everything with a catalogue (category tree, search box, `app-product-list` with `pageSize=maxProducts`). It ignores `source`, `products` and the display options. Data is loaded live from the API and nothing is read from the snapshot.

### 1.6 Required vs optional
- Nothing throws. A bare `{ "data": {} }` renders the empty state (manual, no products).
- Renders nothing visible: `manual` with no products, `by_category` with no slugs, or the API returning nothing. The empty-state panel still renders. Nothing is truly blank.
- Required for a clickable card: `slug` (or `firstVariantSlug`). Required for a sensible card: `name` and `imageUrl`.

### 1.7 Admin vs storefront mismatches
- Admin defaults `showPrice:'true'` and `showAddToCart:'true'` (`WPB_PRODUCT_DISPLAY_DEFAULTS`). The storefront ignores both, so prices and Add to Cart never show in this block.
- Admin offers `itemsPerView` 2-6, but the storefront ignores it (fixed 4/3/2/1).
- Admin default `autoScroll:'true'` (products) differs from the categories default `false`.
- Admin `maxProducts` options are 2-48. The storefront accepts any int.
- Admin `migrateProductsBlockData` blanks the unused source's list (manual clears `filterCategories`, the others clear `products`). Hand-written JSON should do the same for tidiness, but the storefront does not require it.

### 1.8 Known-good examples (derived from the code)

Manual:
```json
{ "id": "el1", "type": "products", "data": {
  "title": "Featured Products", "subtitle": "", "source": "manual",
  "isClearance": "false", "showCategorySidebar": "false",
  "products": "[{\"id\":\"p1\",\"name\":\"Acme Chair\",\"slug\":\"acme-chair\",\"imageUrl\":\"https://example.com/img/chair.jpg\",\"unitPrice\":120}]",
  "filterCategories": "[]", "maxProducts": "12",
  "displayMode": "auto", "sliderThreshold": "4", "itemsPerView": "4", "itemsPerPage": "12",
  "showPaginationControls": "false", "equalHeight": "true",
  "showArrows": "true", "showPagination": "true", "loop": "true",
  "autoScroll": "false", "autoScrollIntervalMs": "4500", "pauseOnHover": "true",
  "fullWidth": "true", "backgroundColor": "#ffffff", "cardStyle": "default",
  "showImage": "true", "showName": "true", "showWishlist": "true",
  "emptyMessage": "No products selected." } }
```
API (latest 8):
```json
{ "id": "el2", "type": "products", "data": {
  "title": "Latest Products", "source": "api_all", "maxProducts": "8",
  "products": "[]", "filterCategories": "[]", "displayMode": "grid" } }
```
By category:
```json
{ "id": "el3", "type": "products", "data": {
  "title": "Chairs", "source": "by_category", "maxProducts": "8",
  "filterCategories": "[{\"id\":\"c1\",\"slug\":\"chairs\"}]", "displayMode": "slider" } }
```

---

## 2. `categories`

Source: `cms/elements/categories/cms-categories.component.ts` and `.html`, `cms/utils/migrate-categories-block.util.ts`, `themes/categories/categories.parser.ts`, `categories.options.ts`, `categories.grid.util.ts`, `themes/storefront/categories/categories.component.ts` and `.html`, `core/services/categories-block-api.service.ts`, `core/services/category.service.ts`, `themes/shared/block-display.util.ts`.

### 2.1 Registry and migration
- Registry keys: `categories`, `category_grid`, `product_category`, `category_list` (all map to the same component).
- At parse time `migrateLegacyCategoryCmsElement` rewrites the alias types to `type: "categories"`. `source` defaults to `manual`. For `category_list`: `displayMode` becomes `list` if it was missing or `grid`, `columns` maps to `itemsPerView` if `itemsPerView` is unset, and `columns` and `catalog` are deleted. `maxProducts` is deleted for all aliases.
- Without the migration (for example the key is `categories` directly), no legacy mapping happens. Use `categories` in new JSON.

### 2.2 `data` keys read

| Key | Accepted | Default | Notes |
| --- | --- | --- | --- |
| `source` | `manual`, `api_all` | `manual` | Anything else is `manual`. |
| `title`, `subtitle` | string | `""` | **Never rendered.** The header markup in `categories.component.html` is commented out. They are still passed as inputs. |
| `categories` | JSON array string/array (see 2.3) | none | Manual only. |
| `maxCategories` | int | host: `Number(x)||24`. Theme: `asInt(x,12)`. | **Two caps are applied** (see gotchas). Use a positive integer. |
| `emptyMessage` | string | `No categories selected.` | |
| `backgroundColor` | CSS colour | `#ffffff` (from `blockDisplayThemeInputs`) | |
| `textAlign` | `left`, `center`, `right` | `center` | Only used by the commented-out header, so no visible effect. |
| `displayMode` | `auto`, `slider`, `grid`, `list` | `grid` | `auto` gives a slider when `count >= sliderThreshold`, else a grid. |
| `sliderThreshold` | int | 4 | |
| `itemsPerView` (legacy `columns`) | int, clamped 1-6 | 4 | `columns` is read only via migration (`category_list`) or by `blockDisplayThemeInputs` (`data.itemsPerView ?? data.columns`). Below 1024px width the count is capped at 2. `list` forces 1. |
| `itemsPerPage` | int, at least 1 | 12 | |
| `showPaginationControls` | bool | false | Pager in grid/list only. |
| `equalHeight`, `showArrows`, `showPagination`, `loop`, `pauseOnHover`, `fullWidth` | bool | true | |
| `autoScroll` | bool | false | |
| `autoScrollIntervalMs` | int, at least 2000 | 4500 | |
| `showImage`, `showTitle`, `showCount`, `linkToCategory` | bool | true | |
| `showDescription` | bool | false | |
| `cardStyle` | `default`, `overlay`, `compact` | `default` | Other values give `default`. |
| `imageAspect` | `square`, `landscape`, `portrait` | `square` | |
| `buttonLabel` | string | `View` | If it is a non-empty string the pill shows. An empty string falls back to `View` (the host's `str`). |
| `buttonStyle`, `buttonColor`, `buttonClass` | strings (`WPB_BUTTON_STYLE_*`; details in `shared/ui/ui-button.util`, not read) | `primary`, `""`, `""` | |
| `isClearance` | n/a | n/a | Written by the admin but **not read** by the categories storefront. |

### 2.3 Manual item shape (`categories` rows)
Keys tried (`themes/categories/categories.parser.ts`):

| Output | Keys | Fallback |
| --- | --- | --- |
| id | `id` | `cat-<index>` |
| name | `name` | `Category` |
| slug | `slug` | none. The link then goes to `/categories`. |
| image | `imageUrl`, then `ogImage` | initials placeholder (the first letters of the name) |
| description | `description`, then `metaDescription`. HTML tags are stripped. | none |
| count | `productCount`, then `childCount` (number) | none. The count line is hidden if unset. |
| link | `['/categories', slug]` | `['/categories']` |

- Strings as rows are NOT supported (the row becomes `cat-<i>`/`Category`). A plain non-JSON string gives an empty list.
- The card renders from the snapshot. There is no refetch. The card is a link only when `linkToCategory` is true and routing is enabled (always on the storefront).
- The product count line is `N product(s)` and shows only when `showCount` is true and `productCount != null`. A stale count in the snapshot is shown as stored.

### 2.4 Data sources
| `source` | Behaviour | Endpoint | Failure |
| --- | --- | --- | --- |
| `manual` | Snapshot rows, sliced to `Number(maxCategories)||24`. | none | Empty state. |
| `api_all` | All published root categories, tree flattened depth-first (parents followed by children), sliced to `max` (cap 999, default 24 if 0 or NaN). | `GET {apiUrl}categories/0` (`PRODUCT_CATEGORY_TYPE = 0`) | Error gives an empty list. While loading the text "Loading categories…" shows. |

Empty state: `<p class="wpb-cg__empty">` with `emptyMessage`.

### 2.5 Display logic
- Mode (`resolveCategoryGridMode`): `list` gives list (1 column). `slider` gives slider. `grid` gives grid. Any other value gives `count >= sliderThreshold ? slider : grid`.
- Actual slider mode also needs `items > visibleCount` (`isSliderMode`), otherwise it renders as a grid even when `displayMode` is `slider`. Arrows show only in slider mode with `showArrows` and more than 1 item. Dots need `maxIndex > 0`.
- `visibleCount = itemsPerView` (clamped 1-6), capped at 2 below 1024px.
- Pagination is client-side over the already capped items, grid/list only.

### 2.6 Required vs optional
- Nothing throws. Empty `categories` shows the empty message. A manual row needs only `name`, and ideally `slug`, to be useful.

### 2.7 Mismatches and gotchas
- `title` and `subtitle` are not rendered (the header is commented out). Do not rely on them. Put a `heading` element above the block instead.
- `maxCategories`: a missing value uses 24 in the host and then 12 in the theme, so at most 12 show. `"0"` becomes 24 in the host, but the theme's `max(1, 0)` shows only 1 item. Always set a positive `maxCategories` explicitly.
- Admin `isClearance` is written but ignored by the storefront categories block.
- Admin `migrateCategoriesBlockData` clears `categories` when the source is `api_all`.
- Admin option `999` for `maxCategories` is valid (storefront caps at 999 for the API).

### 2.8 Known-good examples
Manual:
```json
{ "id": "el1", "type": "categories", "data": {
  "title": "Shop by Category", "subtitle": "", "source": "manual", "isClearance": "false",
  "categories": "[{\"id\":\"c1\",\"name\":\"Chairs\",\"slug\":\"chairs\",\"imageUrl\":\"https://example.com/img/chairs.jpg\",\"productCount\":12}]",
  "maxCategories": "8", "displayMode": "grid", "sliderThreshold": "4", "itemsPerView": "4",
  "itemsPerPage": "12", "showPaginationControls": "false", "equalHeight": "true",
  "showArrows": "true", "showPagination": "true", "loop": "true", "autoScroll": "false",
  "autoScrollIntervalMs": "4500", "pauseOnHover": "true", "fullWidth": "true",
  "backgroundColor": "#ffffff", "cardStyle": "default", "imageAspect": "square",
  "showImage": "true", "showTitle": "true", "showCount": "true", "showDescription": "false",
  "linkToCategory": "true", "buttonLabel": "View", "textAlign": "center",
  "emptyMessage": "No categories selected." } }
```
API:
```json
{ "id": "el2", "type": "categories", "data": {
  "source": "api_all", "maxCategories": "8", "categories": "[]", "displayMode": "grid" } }
```

---

## 3. `testimonials`

Source: `cms/elements/testimonials/cms-testimonials.component.ts` and `.html`, `wpb-testimonials-section.component.ts` and `.html`, `cms/utils/migrate-testimonials-block.util.ts`, `cms/utils/wpb-testimonials.util.ts`, `themes/testimonials/*`, `themes/storefront/testimonials/testimonials-feed.component.*`, `core/services/testimonials-feed-api.service.ts`. Admin: `wpb-builder/utils/wpb-testimonials-block.util.ts`.

### 3.1 Registry and migration
- Registry keys: `testimonials`, `testimonial`. The legacy `testimonials_feed` is **not** a registry key. It works only because `migrateLegacyTestimonialsCmsElement` rewrites it to `testimonials` at parse time (and sets `source:'manual'` if missing). `testimonial` is rewritten to `testimonials` with the data unchanged.
- Legacy single-quote data (`text` or `quote`, `author`, `role`, `imageUrl` at the top level) is converted to a one-item `items` list by `migrateTestimonialsData`. This runs in the host on every render of manual mode.
- **If manual `items` is missing, `[]` or unparseable, and there is no top-level `quote`, `text` or `author`, the storefront injects 2 placeholder sample testimonials** (`DEFAULT_TESTIMONIAL_ITEMS`: sample names and text). You cannot render an empty manual block. To show nothing, use `source:"api"` or leave the element out.

### 3.2 `data` keys read

Common:
| Key | Accepted | Default |
| --- | --- | --- |
| `source` | `manual`, `api` (case-insensitive). Anything else is `manual`. | `manual` |
| `title` | string | manual: `Testimonials`. API: `""` (title hidden). |
| `sectionTitleTag` | h1-h6, p, div | manual `h6`. API `h2`. |
| `subtitle` | string | `""` |
| `emptyMessage` | string | `No testimonials yet.` |
| `showArrows`, `showPagination` | `"true"` or other (strict, see section 0) | true |

Manual mode only (via `wpb-testimonials-section`; every value is converted to a string first, so numbers and booleans become `"2"` and `"true"`):
| Key | Accepted | Default |
| --- | --- | --- |
| `items` | JSON array (see 3.3) | defaults injected (see 3.1) |
| `sectionLayout` | `titleLeft`, `titleTop`, `titleRight`, `cardsOnly` | `titleLeft`. Unknown values apply no layout class. `cardsOnly` hides the title and subtitle. |
| `cardLayout` | `quoteThenAuthor`, `imageTop`, `authorTop` | `quoteThenAuthor` |
| `theme` | `dark`, `light`, `brand` | `dark` |
| `displayMode` | `slider`, `grid` | `slider`. **Any value other than `grid` (including `auto` and `list`) is a slider.** |
| `itemsPerView` | int at least 1 | `2` (forced to 1 below 1024px in slider mode) |
| `loop` | bool | true |
| `autoScroll` | bool | false |
| `autoScrollIntervalMs` | int above 0 | 4500 |
| `pauseOnHover` | bool | true |
| `showImage`, `showRole`, `showQuoteIcon`, `enableExpand` | bool | true |
| `collapsedLines` | int, at least 2 | 4 |
| `backgroundColor` | CSS colour | `""` (theme colour applies) |

API mode only: `total` (int, `Number()||5`, request clamped 1-50). The feed theme reads only `title`, `sectionTitleTag`, `subtitle`, `showArrows`, `showPagination` and `emptyMessage`. All the manual-only keys are ignored in API mode.

### 3.3 Manual item shape (`items`)
`parseTestimonialItems` (alternates in order):

| Output | Keys tried | Fallback |
| --- | --- | --- |
| id | `id` | random `tm-<timestamp>-<random>` (non-deterministic, so set an id) |
| quote | `quote`, then `text`, then `content`. HTML is allowed and sanitised with `sanitizeCmsHtml`, and escaped `&lt;p&gt;` is decoded. | `""` |
| author | `author`, then `name` | `""`. The card shows "Anonymous" if empty. |
| role | `role`, then `company` | `""` |
| imageUrl | `imageUrl`, then `avatar`, then `image` | `""`. Shows the quote icon or a quote glyph if empty. |

- No row is dropped for being empty in manual mode. Rows are not filtered.
- Quote text over 160 characters (tags stripped) gets a "Read more" toggle when `enableExpand` is true.
- The quote is rendered with `innerHTML`, so `<p>`, `<strong>` etc. are fine.

### 3.4 Data sources
| `source` | Behaviour | Endpoint | Failure |
| --- | --- | --- | --- |
| `manual` | Rich section layout from `items`. | none | `items` empty gives sample items (3.1). |
| `api` | Latest N published content-hub items of `ContentType = environment.testimonialsContentType` (4 in every environment file). | `POST {apiUrl}content-hub/paginate` with filters `ContentType = 4` and `Status = 1` (published), `orderBy:'PublishedDate'`, `pageSize` = clamp(total, 1, 50). | Error gives an empty list and the empty state. While loading, the text "Loading testimonials…" shows. |

API row mapping: rows are found at `data.items` or `items`. `bodyJson` and `data` are merged in. Fields come from `id`, `quote`, `author`, `role`, `imageUrl`. Rows with an empty `quote` and `author` are dropped. The API feed theme is a simple one-card-at-a-time carousel with arrows and dots, and the quote is shown as plain text (not HTML).

### 3.5 Display logic
- Manual: pages of `itemsPerView` cards (1 under 1024px). Slider chrome (arrows, dots) shows only when `items > itemsPerView`. On mobile (under 1024px) arrows and the "01 / 03" counter go under the card. The grid mode shows all cards at once.
- API: one testimonial at a time. Arrows need `showArrows` and more than 1 item. Dots need `showPagination` and more than 1 item.

### 3.6 Required vs optional
- Nothing is required. `{ "data": { "source": "manual" } }` renders the 2 sample testimonials, which is a content gotcha, not an error.
- Needed for a real result: `items` with `quote` and `author`.

### 3.7 Admin vs storefront mismatches
- Admin `testimonials` `defaultData` includes the display keys above. The Admin editor only shows title, subtitle, source, items and total. Hidden defaults are passed through.
- Admin default `title` is "Why Customers Choose Us". The storefront default is `Testimonials` (only used if `title` is missing or empty).
- Admin `itemsPerView` etc. work only in manual mode.
- Admin `migrateTestimonialsBlockData` also injects default sample items when `items` is empty. The behaviour is the same.
- `showArrows` and similar keys accept only the string `true`, so `"1"` or `"yes"` is false here (opposite to products and categories).

### 3.8 Known-good examples
Manual:
```json
{ "id": "el1", "type": "testimonials", "data": {
  "title": "What customers say", "subtitle": "", "source": "manual",
  "items": "[{\"id\":\"tm-1\",\"quote\":\"<p>Reliable and quick. Highly recommended.</p>\",\"author\":\"Alex Morgan\",\"role\":\"Purchasing Manager, Acme\",\"imageUrl\":\"\"},{\"id\":\"tm-2\",\"quote\":\"Great service.\",\"author\":\"Jordan Lee\",\"role\":\"Operations Director\",\"imageUrl\":\"\"}]",
  "total": "5", "sectionLayout": "titleLeft", "cardLayout": "quoteThenAuthor", "theme": "dark",
  "displayMode": "slider", "itemsPerView": "2", "showArrows": "true", "showPagination": "true",
  "loop": "true", "autoScroll": "false", "autoScrollIntervalMs": "4500", "pauseOnHover": "true",
  "showImage": "true", "showRole": "true", "showQuoteIcon": "true", "enableExpand": "true",
  "collapsedLines": "4", "backgroundColor": "", "emptyMessage": "No testimonials yet." } }
```
API:
```json
{ "id": "el2", "type": "testimonials", "data": {
  "title": "Testimonials", "source": "api", "total": "5", "items": "[]",
  "showArrows": "true", "showPagination": "true", "emptyMessage": "No testimonials yet." } }
```

---

## 4. `projects_feed`

Source: `cms/elements/projects-feed/cms-projects-feed.component.ts` and `.html`, `cms/models/projects-feed.model.ts`, `themes/projects/projects.parser.ts`, `projects.options.ts`, `themes/storefront/projects/projects-feed.component.*`, `core/services/projects-feed-api.service.ts`. Admin: `wpb-builder/utils/wpb-projects-feed.util.ts`, `wpb-projects.util.ts`.

### 4.1 Registry and migration
- Type key: `projects_feed`. No aliases and no parse-time migration.

### 4.2 `data` keys read

| Key | Accepted | Default | Notes |
| --- | --- | --- | --- |
| `source` | `manual`; **anything else (including missing) is `api`** | **`api`** | Unlike products and testimonials, the default is API. |
| `title` | string | `""` | Hidden if empty. Tag defaults to `h2`. |
| `sectionTitleTag` | h1-h6, p, div | `h2` | |
| `subtitle` | string | `""` | |
| `items` | JSON array string/array (manual only) | none | See 4.3. |
| `total` | int | `5` (`Number()||5`) | API only. Clamped 1-50. |
| `showArrows` | strict `"true"` | true | Shown when more than 1 item. |
| `viewProjectLabel` | string | `\ View Project` (a leading backslash and a space, literally) | Written to JSON as `"\\ View Project"`. |
| `buttonStyle`, `buttonColor`, `buttonClass` | strings | `primary`, `""`, `""` | |
| `productsHeading` | string | `Products Used` | |
| `emptyMessage` | string | `No projects yet.` | |

### 4.3 Manual item shape (`items`)
`parseProjects`. Nested JSON in `bodyJson`, `contentJson`, `data` or `content` is merged. `enrichFromProjectBody` copies `products`, `images`, `description` and `subtitle` from a `project` element inside `bodyJson` if the row lacks them.

| Output | Keys tried (first non-empty) | Fallback |
| --- | --- | --- |
| id | `id` | `pj-<index>` |
| name | `title`, then `name` | `""` |
| summary | `excerpt`, then `summary` | `""` |
| imageUrl | `featuredImage`, then `imageUrl`, then `ogImage` (an object with a `url` or `src` is accepted) | `""`. A grey placeholder block shows. |
| url | `slug`, then `url`. Full `http(s)://` or leading `/` is kept. Otherwise `/projects/<value>`. | `#`. Not clickable, so a disabled button shows. |
| products | `products`: array of objects (`name`, `title` or `label`; `id`; `imageUrl`, `thumbnailImageUrl` or `image`; `slug`; `itemNumber`), array of strings (names), or a comma, semicolon or newline separated string | `[]` |

- A row is dropped if it has no name, no summary and no image.
- `slug` is looked at before `url`. The CTA to an absolute URL opens in a new tab. A relative one uses the router.
- Product names link to `/products/<slug>` only if the product has a `slug`. They are not refetched.
- The card renders from the stored snapshot. There is NO refetch for manual mode.

### 4.4 Data sources
| `source` | Behaviour | Endpoint | Failure |
| --- | --- | --- | --- |
| `manual` | Uses `items`. | none | Empty state. |
| `api` (default) | Latest N published projects. | `POST {apiUrl}content-hub/paginate` with `ContentType = environment.projectsContentType` (3) and `Status = 1`, `orderBy:'PublishedDate'`, `pageSize` clamp(total, 1, 50). | Error gives an empty list. While loading, the text "Loading projects…" shows. |

Empty state: `<p class="pj-feed__empty">` with `emptyMessage`.

### 4.5 Display logic
- It is not a multi-card slider. It shows ONE project at a time (image on one side, name, summary, CTA, "Products Used" list on the other). Prev and Next arrows cycle through the items (wrapping) when `showArrows` and more than 1 item.
- There is no display mode, no threshold, no pagination and no items-per-view.

### 4.6 Required vs optional
- Nothing throws. Manual with no valid rows shows the empty state.
- Minimum useful manual row: `name` (or `title`), plus `slug` for the link, plus `imageUrl`.

### 4.7 Mismatches
- Admin default `source: 'api'` matches the storefront. Admin `migrateProjectsFeedData` clears `items` when the source is API. Hand-written JSON should do the same.
- Admin default `subtitle` is placeholder lorem ipsum. Replace it.
- Admin default `viewProjectLabel` is `\\ View Project`, so the backslash is intentional and rendered as is.
- `showArrows` is strict `"true"` (other values are false).

### 4.8 Known-good examples
Manual:
```json
{ "id": "el1", "type": "projects_feed", "data": {
  "title": "Past Projects", "subtitle": "", "source": "manual",
  "items": "[{\"id\":\"pj1\",\"title\":\"Acme Office Fit-out\",\"slug\":\"acme-office-fit-out\",\"excerpt\":\"A full office refit.\",\"featuredImage\":\"https://example.com/img/project1.jpg\",\"products\":[{\"id\":\"p1\",\"name\":\"Acme Chair\",\"slug\":\"acme-chair\"}]}]",
  "total": "5", "showArrows": "true", "viewProjectLabel": "\\ View Project",
  "buttonStyle": "primary", "emptyMessage": "No projects yet." } }
```
API:
```json
{ "id": "el2", "type": "projects_feed", "data": {
  "title": "Past Projects", "source": "api", "total": "5", "items": "[]",
  "showArrows": "true", "viewProjectLabel": "\\ View Project", "emptyMessage": "No projects yet." } }
```

---

## 5. `project` (single project)

Source: `cms/elements/project/cms-project.component.ts` and `.html`, `cms/utils/wpb-project.util.ts`, `cms/models/projects-feed.model.ts` (`CmsProjectData`), `themes/storefront/projects/project.component.*`, `core/services/content-hub.service.ts` (`migrateProjectData` call).

### 5.1 Registry and migration
- Type key: `project`. No aliases.
- At parse time `migrateProjectData` runs: all values are first converted to strings. It then re-writes `title`, `subtitle`, `description`, `images` and `products` as normalised JSON strings and strips `px` from spacing values. The component then calls `parseProject` again.
- Admin: `project` is in the `ElementType` union and the editor handles it, but **there is no entry for `project` in `wpb.definitions.ts`** (grep of `type: 'project'` and `project:` found none). So the admin does not offer it from the add-element palette and there are no admin defaults. It is the element used in content-hub project pages. Unverified: how the admin creates it. Hand-written JSON is fine, because the storefront reads it purely from `data`.

### 5.2 `data` keys read

| Key (alternates) | Accepted | Default |
| --- | --- | --- |
| `title` (alt `name`) | string | `""` |
| `subtitle` | string | `""` |
| `description` (alts `summary`, `text`) | string, plain text (rendered as `<p>`, not HTML) | `""` |
| `images` | JSON array or array (see 5.3) | `[]` |
| `products` | JSON array or array (see 5.3) | `[]` |
| `backgroundColor` (alt `bgColor`) | `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()/rgba()/hsl()/hsla()`, or a named colour (letters only) | `""` (no background) |
| `paddingTop`, `paddingRight`, `paddingBottom`, `paddingLeft`, `marginTop`, `marginRight`, `marginBottom`, `marginLeft` | `24`, `24px`, `1.5rem`, `10%`, `em`, `vh`, `vw` (negative allowed). A bare number becomes px. | `""` (stylesheet default) |

- An invalid colour or length is silently dropped (becomes `""`).
- `productsHeading` is fixed to `Products Used` (not data-driven).

### 5.3 Item shapes
Images (`parseProjectImages`): each row is either a URL string, or an object with `url` (alts `imageUrl`, `src`, `featuredImage`). The row is dropped if it has no URL. Optional: `id` (alt `mediaId`; default `img-<i>`), `alt` (alt `altText`), `name` (alt `fileName`).

Products (`parseProjectProducts`): a string becomes `{id:s, name:s}`. An object **requires a non-empty `id`** (otherwise the row is dropped). It then uses `name` (default `Product`), `imageUrl` (from `thumbnailImageUrl` then `imageUrl`), `slug`, `itemNumber`. The name links to `/products/<slug>` only if `slug` is set. There is no refetch. The product image is not shown by the project theme (only the name and link).

A non-JSON string for `images` or `products` is split on `,` `;` or newline into URL or name entries.

### 5.4 Display
- One section: an image gallery on one side (the active image, arrows and a thumbnail strip when more than 1 image, with a grey placeholder if none) and text on the other (subtitle, then the h2 title, then the description paragraph, then the "Products Used" list when there are products).
- Each text part renders only if non-empty. No data source, so there is no API and no empty message.

### 5.5 Required vs optional
- Nothing is required and nothing throws. `{ "data": {} }` renders an empty section with the placeholder block.

### 5.6 Known-good example
```json
{ "id": "el1", "type": "project", "data": {
  "title": "Acme Office Fit-out", "subtitle": "Sydney", "description": "A full office refit using Acme furniture.",
  "images": "[{\"id\":\"img1\",\"url\":\"https://example.com/img/project1.jpg\",\"alt\":\"Open plan office\"}]",
  "products": "[{\"id\":\"p1\",\"name\":\"Acme Chair\",\"slug\":\"acme-chair\"}]",
  "backgroundColor": "#ffffff",
  "paddingTop": "40", "paddingBottom": "40", "paddingLeft": "0", "paddingRight": "0",
  "marginTop": "0", "marginBottom": "0", "marginLeft": "0", "marginRight": "0" } }
```

---

## 6. Summary of gotchas
1. Products: `showPrice` and `showAddToCart` are always off on the storefront, whatever the admin writes (admin defaults are `true`). `itemsPerView` is ignored (the columns are fixed 4/3/2/1).
2. Categories: `title` and `subtitle` are never rendered (header commented out). `maxCategories` is capped twice (host default 24, theme default 12, and `"0"` shows 1 item).
3. Testimonials: an empty manual `items` list silently becomes 2 sample testimonials. Boolean flags accept only `"true"`. Any `displayMode` other than `grid` is a slider.
4. `projects_feed` defaults to the API source if `source` is anything other than `manual`. It shows one project at a time (it is not a card grid).
5. `by_category` products need `slug` in each `filterCategories` row, or nothing is requested. `showCategorySidebar:"true"` ignores `source` and the item data and loads a live catalogue.
6. `project` has no admin element definition or defaults. Invalid colours and lengths are dropped silently, and a product row without `id` is dropped.
