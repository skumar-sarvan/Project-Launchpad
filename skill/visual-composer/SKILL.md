---
name: visual-composer
description: How the Visual Composer (WPB builder) works in an Angular CMS admin app and its public storefront. Covers the page JSON model, the element (module) system, how to add or change a module, how pages are saved, and how the storefront renders them. Use when building, changing or debugging the composer, a composer module, or a page's `bodyJson`.
---

# Visual Composer (WPB builder)

Reference skill written from a real admin app and its matching storefront (read 2026-12-01). Names of the client projects are left out on purpose. Paths are relative to each app's `src/app`.

**Read order:** this file first, then [INDEX.md](INDEX.md) to find a module by palette group (each group has its own file in `reference/`). To record a new or changed module, follow [ADDING-A-MODULE.md](ADDING-A-MODULE.md).

## 1. What it is

A drag-free, modal-driven page builder. An editor builds a page from **parent sections → rows → columns → elements**. The result is saved as JSON (`bodyJson`) on a content-hub "Page" record. A separate public storefront app reads that JSON and renders it.

| Piece | Lives in | Job |
| --- | --- | --- |
| `wpb-builder` | admin `shared/wpb-builder/` | Layout and state. Emits a `WpbState`. Knows nothing about APIs |
| `app-cms-page` | admin `shared/cms-page/` | The page form shell (title, slug, SEO, publishing rail, categories). No API calls |
| Host (`pages-create`, `pages-list`) | admin `pages/` | API calls, permissions, routing |
| Module packs | admin `shared/cms-modules/<id>/` | One folder per optional block. Registered in one file |
| Renderer (`app-cms-page-renderer`) | storefront `cms/` | JSON to public UI. No editor code |
| Theme registry | storefront `themes/` | Skinnable UI for feed-style blocks |

Ownership rule (do not break it): host owns the API and permissions, `app-cms-page` owns the form, `wpb-builder` owns layout and `bodyJson`, the renderer owns public output.

## 2. The data model

Source: `wpb-builder/models/wpb.models.ts`.

```
WpbState { sections: WpbSection[], rows: WpbRow[] (flat copy), counter }
  WpbSection  { id, rows[], design + visibility + container settings }
    WpbRow    { id, cols[], design + visibility + container settings }
      WpbColumn { id, flex, elements[], design + visibility }
        WpbElement { id, type, data: Record<string,string>, htmlId?, cssClass?, marginTop?, marginBottom?, visibility }
```

Rules that matter:

- **Every element value is a string.** `element.data` is `Record<string, string>`. Booleans are `'true'`/`'false'`, numbers are `'12'`, and lists are **JSON strings** (for example `data.items = '[{"id":"fb-1",...}]'`). Never put objects or numbers in `data`.
- **12-unit grid.** Column `flex` values in a row must sum to at most 12. Spans become Bootstrap `col-md-*` on the storefront (below `md` everything stacks to `col-12`). The layout presets are in `LAYOUTS` (`wpb.definitions.ts`): `[12]`, `[6,6]`, `[4,4,4]`, `[3,3,3,3]`, `[1,1,1,1,1]` (five equal), `[8,4]`, `[4,8]`, `[9,3]`, `[3,9]`, `[5,7]`, `[7,5]`, `[3,6,3]`.
- **Sections are the canonical layer.** `rows` at the top level is a flat copy kept for older readers. `normalizeWpbState()` wraps legacy flat rows into one section each and re-syncs `rows` from `sections`. Always run state through it.
- **Ids** are `sec1`, `row1`, `col1`, `el1` (counter per prefix, resynced on load).
- **Empty state** is `{ sections: [], rows: [], counter: 0 }`. No dummy data.
- **Collapse is editor-only.** `collapsed` is always saved as `false`. A saved `true` from an old page must be ignored by the public site.

### Container (width) modes

`containerMode` on a section or row. `resolveRowContainerMode()` resolves it, including the old `fullwidth: true` flag.

| Mode | Row background | Content width |
| --- | --- | --- |
| `page` (default) | page width | page width |
| `boxed` | full-bleed | page width |
| `full` | full-bleed | full width with side padding |
| `flush` | full-bleed | full width, no side padding |

Known quirk: the editor shows "Full Width Content" as `flush`, the API handles `flush` inconsistently, so **on save `flush` is rewritten to `full` with `fullwidth: true`**. The two helper copies (admin and storefront) differ slightly on how they map a stored `full`, so check both when touching this.

### Design and visibility (shared by sections, rows, columns)

Source: `utils/wpb-design.util.ts`. The storefront mirrors it in `cms-box-style.helper.ts`. **Keep ranges and breakpoints in sync across both apps.**

- Box style: `marginTop/Bottom` (-200 to 400), `paddingLeft/Right/Top/Bottom` (0 to 400), tablet and mobile top/bottom overrides, `borderWidth` (0 to 20), `borderStyle` (solid, dashed, dotted), `borderColor`, `borderRadius` (0 to 200), `textColor`.
- Row and section extras: `bgColor`, `bgImage`, `containerMode`, `columnGapX/Y`, `fullHeight`, `equalHeight`, `htmlId`, `cssClass`.
- Column extras: `verticalAlign` (top, middle, bottom, only effective when the parent stretches), `bgColor`, `htmlId`, `cssClass`.
- Visibility: `hidden`, `hideOnDesktop` (1025px and up), `hideOnTablet` (641 to 1024px), `hideOnMobile` (640px and below).
- Colours must match a safe pattern (hex, rgb/hsl, `var(--x)` or a named colour). `htmlId` must match `^[A-Za-z][\w:.-]*$`. CSS classes are filtered to valid tokens. Never allow input that can break out of a CSS declaration.

## 3. Elements (modules)

An element is defined by an `ElementDef` (`wpb.models.ts`):

```ts
interface ElementDef {
  label: string; icon: string;            // inline SVG
  fields: FieldDef[];                     // the edit-modal form
  defaultData: Record<string,string>;     // what a new element starts with
  isCode?: boolean; isGlobal?: boolean;
  preview: (data) => string;              // short text/HTML shown on the canvas
}
interface FieldDef { key; label; type: FieldType; options?; mediaMode?: 'image'|'document'; headingTagKey?; headingTagDefault? }
```

`FieldType` values: `text`, `textarea`, `code`, `select`, `media`, `image_list`, `color`, plus list editors (`accordion`, `faq_list`, `testimonial_list`, `team_member_list`, `delivery_charge_list`, `banner_slide_list`, `logo_slide_list`, `feature_box_list`, `feature_slide_list`) and pickers (`product_picker`, `project_picker`, `category_picker`, `location_picker`, `form_picker`).

Palette groups (`EL_GROUPS`): **Content** (raw_html, text_block, heading, button, image), **Media** (video, map, social_icons, locations, banner_slider, plus modules like logo_carousel), **Design** (separator, spacer), **Commerce** (products, categories), **Components** (icon_text, icon_box, feature_slider, testimonials, projects_feed, cta_box, progress_bar, accordion, global_section, plus modules like milestone, team, delivery_charges, faq, flipbook, form).

Full field lists, defaults and the JSON shape of each list are in the group files listed in [INDEX.md](INDEX.md).

### Shared field sets (reuse these, do not re-type them)

In `utils/wpb-display-fields.util.ts`, `wpb-button-style.util.ts`, `wpb-section-title.util.ts`:

- `sectionTitleField(label, defaultTag)`: a title text field with a heading-tag picker. The tag is saved as `data.sectionTitleTag` (empty means the block's default).
- `WPB_BUTTON_STYLE_FIELDS` and `_DEFAULTS`: `buttonStyle` (primary, secondary, custom), `buttonColor`, `buttonClass`.
- `WPB_DISPLAY_MODE_FIELDS`: `displayMode` (auto, slider, grid, list), `sliderThreshold`, `itemsPerView`, `itemsPerPage`, `showPaginationControls`, `equalHeight`.
- `WPB_SLIDER_FIELDS`: `showArrows`, `showPagination`, `loop`, `autoScroll`, `autoScrollIntervalMs`, `pauseOnHover`.
- `WPB_SECTION_LAYOUT_FIELDS`: `fullWidth`, `backgroundColor`, `emptyMessage`.
- `WPB_PRODUCT_CARD_FIELDS` / `WPB_CATEGORY_CARD_FIELDS` and the matching `*_DISPLAY_DEFAULTS`.

### Legacy keys and migrations

Old saved pages must keep working. `utils/wpb-migrate-legacy-blocks.util.ts` runs from `normalizeWpbState()`:

- `category_grid`, `product_category`, `category_list` become `categories`.
- `testimonial` (singular) becomes `testimonials`.
- `counter` becomes `milestone`.
- `icon_box` is the **Feature Boxes** block (the type key was kept for back-compat); `feature_boxes` is an alias on the storefront.
- Each block has a `migrate*Data()` util (for example `migrateIconBoxData`, `migrateFaqData`) that fills missing keys. Never remove or rename a data key without adding a migration.

## 4. Module packs (how to add a block)

Goal: copy a folder and add one line in each app's registry.

**Admin side** (`shared/cms-modules/`):

```
cms-modules/
  registry.ts                      <- the only file you edit to register
  types/admin-module-manifest.types.ts
  <id>/admin.module.ts             <- manifest
  <id>/definition.ts               <- ElementDef + previewInputs helper
```

```ts
interface AdminModuleManifest {
  id: string;                 // element type saved in bodyJson, snake_case
  group: string;              // must match an existing EL_GROUPS label
  definition: ElementDef;
  previewComponent?: Type<unknown>;                    // live canvas preview
  previewInputs?: (data) => Record<string, unknown>;   // data -> @Input()s
  previewFeedChip?: (data) => boolean;                 // true = compact chip instead of live preview
  wideFieldTypes?: string[];                           // custom field types needing a wide modal
}
```

Steps:

1. Scaffold: `node scripts/scaffold-cms-module.mjs --id=my_block --label="My Block" --group=Components` (add `--website` to also scaffold the storefront side).
2. Fill `definition.ts` (fields, `defaultData`, `preview`). Put parse, stringify, `migrate*Data` and `*PreviewLabel` helpers in `wpb-builder/utils/wpb-<name>.util.ts`.
3. Add the manifest to `ADMIN_MODULE_MANIFESTS` in `registry.ts`. The registry then wires the palette (`EL_DEFS` and groups via `mergeModuleGroups`), the canvas preview (`NgComponentOutlet`), the feed chip, and wide modal fields.
4. Still manual: add the id to `ElementType` (and any new `FieldType`) in `wpb.models.ts`; if you add a new `FieldType`, add an `@case` for its editor in `dialogs/wpb-edit-modal.component.ts` (and list it in `wideFieldTypes` if it needs width).

**Storefront side** (`cms-modules/`):

1. Host component in `cms/elements/<id>/` (implements `CmsElementComponent`: an `elementData` input).
2. Parser in `themes/<id>/` and the theme UI in `themes/storefront/<id>/` when the block is feed-style.
3. `cms-modules/<id>/storefront.module.ts` with `{ id, cmsHost, themeEntries: { default: { <id>: ThemeComponent, <id>Options: OPTIONS } } }`.
4. One line in `cms-modules/registry.ts` (`STOREFRONT_MODULE_MANIFESTS`). `cms-element.registry.ts` and `themes/storefront/theme.registry.ts` merge it automatically. Hosts read theme slots with `getThemeModuleEntry<T>(theme, 'key')`.

Core (non-module) blocks are registered directly in `cms/cms-element.registry.ts` (`CORE_CMS_ELEMENT_REGISTRY`) and the admin's `CORE_EL_DEFS`.

**Both repos must agree** on the element `type` key and the `data` keys. The admin `EL_DEFS` and the storefront registry are mirrors. Preview in the builder and the storefront deliberately share `wpb-*` CSS class names so they stay aligned.

## 5. The builder component and service

- `<wpb-builder [initialState]="..." (stateChange)="...">`. Provides its own `WpbBuilderService` (one instance per builder).
- The service (`services/wpb-builder.service.ts`) holds a `WpbState` signal, an undo/redo history (max 50 snapshots) and the modal state. Notable members:
  - State: `loadState(state)`, `getState()`, `initDefaultContent()`, `undo()`, `redo()`, `pushHistory()`, `contentCommitted$` (the host uses it to mark the form dirty).
  - Layout: `addParentSection`, `addRow`, `applyRowLayout`, `addColumn`, `resizeColumn`, `deleteSection/Row/Column`, `duplicateSection/Row/Column`, `moveSection/Row/Column`, `reorderSections/Rows`, `moveRowToSection`.
  - Elements: `makeElement(type)` (clones `defaultData`; throws on an unknown type), `beginAddElement`, `saveElementEdit`, `deleteElement`, `duplicateElement`, `moveElement`, `moveElementToColumn`, `moveElementBefore`.
  - Settings: `updateSectionSettings`, `updateRowSettings`, `updateColumnSettings`, `toggle*Hidden`.
  - Editor-only UI: `collapsedIds`, `collapseAll`, `expandAll` (never saved, never in undo).
- Dialogs: `wpb-layout-picker` (layouts and the row/column settings modals), `wpb-el-picker` (palette with search), `wpb-edit-modal` (one form per element; large, around 4,000 lines), `wpb-confirm-dialog` (delete and discard).
- Canvas previews: each element shows `def.preview(data)` or, for modules with `previewComponent`, a live `NgComponentOutlet`. HTML previews are passed through `stripUnsafeHtml`.
- `wpb-edit-modal` image fields: `FieldType` `media` gives a pasteable URL plus **Browse library** (`MediaBrowserModalComponent.open`, single image). `mediaMode: 'document'` switches to the PDF library.
- `vc-component` is old parallel code and is unused. Extend `wpb-builder`, not `vc-component`.

## 6. Saving and loading (content-hub API)

Source: `shared/cms-page/cms-page.model.ts`, `services/content-hub.service.ts`.

- Save: `POST content-hub` via `ContentHubService.SaveContent(toContentHubSavePayload(...))`.
- List: `POST content-hub/paginate`. Get and delete: `GetContent(id)`, `DeleteContent(id)`.
- Storefront read: `GET content-hub/slug/{type}/{slug}`. Page is type **2** (an empty slug means the home page: `.../slug/2/`). Content types in code (`ContentHubContentTypeEnum`): Blog 0, News 1, Page 2, Project 3. Older docs and rule files in the repos say Page is 0, and that is stale.
- Map with `fromContentHubApi` and `toContentHubSavePayload`. `bodyJson` is `JSON.stringify(WpbState)`.
- Before saving, state is cloned, run through `normalizeWpbStateMedia` (rewrites image URLs with `toBlobPublicUrl`, including nested list items), migrated, and `flush` becomes `full`.
- Rules:
  - `metaDescription` is required (falls back to excerpt, then title).
  - Never send a future `publishedDate`. A published page with no earlier date gets "now minus 5 minutes" to survive clock skew.
  - New records send an all-zero GUID as `id`. Do not invent server-owned audit fields (`tenantId`, `createdBy`, and so on).
  - `contentType = ContentHubContentTypeEnum.Page` (2). Admin `ContentHubStatusEnum`: Draft 1, Review 2, Scheduled 3, Published 4, Archived 5. **Unresolved conflict:** the storefront list queries filter `Status = 1` as "published", and its own constant says Draft 0 / Published 1. Check the API's real enum before relying on status values when creating pages outside the admin form.
  - `isIndexPage` is only honoured for Page content.
- Permissions: use `getGridActions(PermissionId.Pages, { view, edit, delete })`. Access means View only; Manage means Edit and Delete; Add Page only when `canWrite`. Edit and view route is `/pages/:id`.
- UI: follow the product-create patterns (Collapse All and Expand All, collapsible cards, slug field, `ck-toggle`).

## 7. Storefront rendering

Source: storefront `cms/` and `core/helpers/cms-layout.helper.ts`.

```html
<app-cms-page-renderer [page]="page" breakpoint="md" />
```

- Each row renders an outer **shell** (background and vertical padding) and an inner content wrapper, chosen by `containerMode` (see the table in section 2). `bgColor`, `bgImage`, `paddingTop/Bottom` come from the row JSON.
- Column spans: `rowColsToBootstrapClasses` / `flexWeightsToSpans` distribute weights across 12 units so spans always sum to 12 (minimum 1 each).
- Elements: `cms-element-host` looks up `resolveCmsElementComponent(type)` in `CMS_ELEMENT_REGISTRY` and passes `elementData`. Unknown types render nothing.
- Routing: `/` loads slug `home`. `/{slug}` loads a CMS Page. App routes (`/products`, `/cart`, and so on) are registered first and win. Reserved single segments skip the CMS call and 404. Unknown slug or bad body gives an in-page 404. Only content-hub type 0 (Page) is loaded on the flat slug route.
- Feed blocks (testimonials, projects, products, categories, logo carousel) resolve data in the host then output a **theme component** from the registry. Field maps live in `themes/storefront/<block>/<block>.options.ts`.
- DevTools tip: filter the Network tab for `content-hub` (with the hyphen).

## 7b. Will it render? Read the render contracts before writing a page

The admin palette and the storefront do not match. Before generating or editing page JSON, read the storefront contracts in `rendering/`:

| File | Covers |
| --- | --- |
| [rendering/page-and-layout.md](rendering/page-and-layout.md) | URL to page, normalisation, layout, special classes, rules for hand-written `bodyJson` |
| [rendering/content-media.md](rendering/content-media.md) | raw_html, text_block, heading, button, image, video, map, social_icons, locations, banner_slider, logo_carousel, separator, spacer |
| [rendering/commerce-feeds.md](rendering/commerce-feeds.md) | products, categories, testimonials, projects_feed, project |
| [rendering/components.md](rendering/components.md) | icon_box, icon_text, feature_slider, milestone, team, delivery_charges, faq, flipbook, form, and the admin-only types |

Headline rules (details and sources are in those files):

- **Admin-only types render "Unsupported block type" on the storefront:** `social_icons`, `cta_box`, `progress_bar`, `accordion`, `global_section`. Do not put them in a page. Use `faq` instead of `accordion`.
- **All `data` values must be strings.** Several blocks call `.trim()` on values, so a number or boolean throws.
- **Booleans** must be lowercase `'true'` / `'false'`. Testimonials treat anything but `'true'` as false.
- **Silent sample content:** an empty video `url`, an empty locations list or an empty manual testimonials list is replaced with built-in samples. Do not leave them empty and expect a blank block.
- **Settings the storefront ignores:** products `showPrice`, `showAddToCart` (always off) and `itemsPerView`; categories `title` and `subtitle` (never shown); locations `title`, `subtitle`, `state`, `side`.
- **Map** needs numeric `latitude` and `longitude`.
- **`raw_html` strips iframes.** Use the video and map blocks for embeds.
- **Rows go inside `sections`.** Root `rows` must be an exact copy or empty.
- **More sample-content traps:** `icon_box`, `feature_slider`, `team`, `delivery_charges` and `faq` show built-in samples when the list is missing, `"[]"` or invalid JSON. Only `icon_text` and `flipbook` show a real empty state.
- **List fields are JSON strings, never arrays.** `team`, `faq` and `delivery_charges` break if given a real array.
- **Admin settings with no effect:** `icon_text` `textTag` (the storefront reads per-item `titleTag`), `feature_slider` `titleTag` outside h1 to h6, and the `leftToRight` animation (becomes `slide`).
- **FAQ:** `openByDefault: "false"` still opens the item (any non-empty string is true), and answers are rendered as unsanitised HTML.
- **Milestone** shows 0 in the server or no-JS render unless `animateOnScroll` is `"false"`.
- **Flipbook** is browser-only. Cross-origin PDFs go through a proxy that allows only a short list of hosts, so other hosts need CORS.
- **Form** needs a real published `formId`. A `formSlug` alone shows an error and fields cannot be defined in the page JSON.
- **Substitutes:** use heading, text_block and button for `cta_box`; `faq` for `accordion`; milestone or raw_html for `progress_bar`.

## 8. How to work on it safely

- Add behaviour by adding a module, not by editing the core switch statements.
- Keep `element.data` string-only. Add a `migrate*Data()` for every shape change and call it in the preview, the editor and the storefront parser.
- Change both apps together. If the admin `defaultData` gains a key, the storefront parser must tolerate it missing (older pages) and the admin must tolerate old pages.
- Keep sanitising: `raw_html` is stripped of unsafe markup on both sides, colours and ids and classes are validated before they reach a style or attribute.
- Do not hard-code brand colours in storefront elements. Use theme tokens or element data.
- Test by round trip: build in the composer, save, load, and confirm the storefront renders the same JSON. Use an old saved page to check migrations.
- Known gaps from the project's own roadmap (do not assume they exist): no `schemaVersion` on `WpbState`, no content-type registry, `global_section` is a name-only stub, no reusable block library, no real link picker.

## 9. Checklist when asked to change the composer

1. Which layer does it belong to (host, form shell, builder, module, renderer, theme)?
2. Does an existing shared field set or util already cover it?
3. New data key: default added, migration added, storefront parser tolerant?
4. New element: manifest, registry line (both apps), `ElementType`, edit-modal `@case` if a new field type, palette group, icon.
5. Does the canvas preview still render for old and empty data?
6. Does save then reload then render give identical output?
