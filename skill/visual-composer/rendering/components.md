# Storefront render contract: Components and modules

Scope: icon_box, icon_text, feature_slider, cta_box, progress_bar, accordion, global_section, milestone, team, delivery_charges, faq, flipbook, form.

Sources (storefront repo, `src/app/...`): `cms/cms-element.registry.ts`, `cms/cms-element-host.component.ts`, `core/services/content-hub.service.ts`, `cms/elements/<name>/`, `cms/utils/wpb-*.util.ts`, `cms-modules/registry.ts`.
Admin repo: `src/app/shared/wpb-builder/models/wpb.definitions.ts`, `src/app/shared/cms-modules/<id>/definition.ts`.

Status: derived from reading the code; nothing was run. Anything marked "unverified" was not confirmed.

## 0. Global rules that apply to every element

- An element is `{ "id": "...", "type": "...", "data": { ... } }`. The host passes `element.data` to the component as `elementData` (`cms-element-host.component.ts`).
- Unknown or unregistered `type` renders a visible grey dashed paragraph: `Unsupported block type: <type>`. It does not throw, but visitors see it.
- Type lookup is exact after `trim()` and case-sensitive (`cms-element.registry.ts`).
- Write every `data` value as a string (numbers, booleans and JSON included). Booleans are `"true"` / `"false"`.
- Lists (`items`, `slides`, `states`) should be written as a JSON string (a string containing JSON). Real arrays are accepted by only some elements:
  - Accepted: icon_box, feature_slider (stringified by `normalizeElement` and by the host), icon_text (accepted natively, but see the alternate-key note in section 2).
  - NOT accepted: team, faq, delivery_charges. The host does `String(value)`, giving `"[object Object]"`, which fails JSON parsing and falls back to the built-in sample content.
- `content-hub.service.ts` `normalizeElement` runs before render. It rewrites `counter` to `milestone`, and runs data migrations for `icon_box`, `feature_boxes`, `feature_slider` and `milestone` only. For those, `null` values are dropped and non-string values are `JSON.stringify`-ed.
- The `str(value, fallback)` helper used by most hosts treats `null`, `undefined` and `""` as missing and substitutes the fallback. You cannot set a value to empty to override a non-empty default (for example milestone `label`, flipbook `emptyMessage`).
- Elements hidden on all devices are removed before render (`isHiddenEverywhere`). Not covered here.

### Default-content trap (important)

icon_box, feature_slider, team, delivery_charges and faq substitute built-in sample content when `items` / `slides` / `states` is missing, empty (`"[]"`), invalid JSON, or parses to zero rows. Their `emptyMessage` is therefore effectively never shown. Always supply at least one valid item or visitors see placeholder text. icon_text, flipbook and form show a real empty state instead.

---

## 1. icon_box (alias: feature_boxes)

- Registry: `icon_box` and `feature_boxes` are both registered, same component (`CmsFeatureBoxesComponent`).
- Source: `cms/elements/feature-boxes/`, `cms/utils/wpb-feature-boxes.util.ts`. Admin writes `icon_box` (label "Feature Boxes").

### Keys read

| Key | Accepted values / coercion | Default when missing or empty |
|---|---|---|
| `title` | text (HTML-escaped) | `""` (no header) |
| `sectionTitleTag` | `h1`-`h6`, `p`, `div`; invalid falls back | `h2` |
| `titleHighlight` (alias `highlightText`) | phrase inside `title`; first case-insensitive match is wrapped in a highlight span | none |
| `subtitle` | text | none |
| `items` | JSON array string (shape below) | 4 built-in sample boxes (see trap) |
| `columns` | integer, clamped 2-6 | `4` |
| `equalHeight` | `true/1/yes` or `false/0/no` | `true` |
| `showIcon` | same boolean rule | `true` |
| `iconSize` | integer px, clamped 24-96 | `48` |
| `textAlign` | `left`, `center`, `right` | `center` |
| `cardStyle` | `plain`, `bordered`, `elevated` | `plain` |
| `accentColor` | CSS colour string (bound as a CSS variable) | `#e11d48` |
| `backgroundColor` | CSS colour string | none |
| `emptyMessage` | text | `No feature boxes yet.` (effectively unreachable, see trap) |

### Item shape (each array row)

Canonical: `id`, `iconUrl`, `iconEmoji`, `title`, `text`, `titleTag`, `linkUrl`.
Accepted alternates (first non-null wins): `iconUrl` <- `iconSrc` <- `imageUrl`; `iconEmoji` <- `emoji` <- `icon`; `title` <- `heading`; `text` <- `description` <- `desc`; `titleTag` <- `tag` <- `headingTag`; `linkUrl` <- `url` <- `link`.
Missing `id` gets a random one. Missing `title`, `text` and so on become `""` (all fields are coerced with `String()`).

### Required / failure behaviour

- No key is strictly required. Missing, invalid or empty `items` renders the 4 default sample boxes, not an empty state. Invalid JSON does not throw.
- Legacy shape: if `data` has an `icon` key at all (even empty), the element is treated as one legacy box. `{icon,title,text}` become a single item and the section `title` is cleared. Do not include an `icon` key.
- Icon shows only if `showIcon` is true and the item has `iconUrl` or `iconEmoji`. `iconUrl` wins over the emoji.

### Gotchas

- Item `titleTag` is parsed but NOT used. The card name is always an `<h3>`. Only the section title honours `sectionTitleTag`.
- Card is an `<a href>` when `linkUrl` is non-empty. The URL is used as-is (no rewriting or sanitising here).
- `iconUrl` goes straight into `<img src>` with no URL resolver. Use absolute or root-relative URLs.
- Text uses interpolation (escaped). No HTML in `text` or `title`.
- SSR-safe.

### Admin vs storefront

Admin defaultData: `title "Why Choose Us"`, `titleHighlight "Us"`, `columns "4"`, `equalHeight "true"`, `showIcon "true"`, `iconSize "48"`, `textAlign "center"`, `cardStyle "plain"`, `accentColor "#e11d48"`, `emptyMessage "No feature boxes yet."`. These match the storefront defaults. Admin icon-size options are 32-64; storefront accepts 24-96.

### Example

```json
{
  "id": "el1",
  "type": "icon_box",
  "data": {
    "title": "Why choose acme",
    "titleHighlight": "acme",
    "sectionTitleTag": "h2",
    "subtitle": "",
    "items": "[{\"id\":\"fb-1\",\"iconEmoji\":\"🚚\",\"title\":\"Fast delivery\",\"text\":\"Reliable delivery options.\",\"linkUrl\":\"\"},{\"id\":\"fb-2\",\"iconEmoji\":\"✅\",\"title\":\"Quality assured\",\"text\":\"Carefully selected products.\",\"linkUrl\":\"\"}]",
    "columns": "2",
    "equalHeight": "true",
    "showIcon": "true",
    "iconSize": "48",
    "textAlign": "center",
    "cardStyle": "plain",
    "accentColor": "#e11d48",
    "backgroundColor": "",
    "emptyMessage": "No feature boxes yet."
  }
}
```

---

## 2. icon_text

- Registry: `icon_text` registered (`CmsIconTextComponent`). No alias.
- Source: `cms/elements/icon-text/`, `cms/utils/wpb-icon-text.util.ts` (reuses the feature-box item code). Not covered by `normalizeElement`. No sample items.

### Keys read

| Key | Accepted values / coercion | Default |
|---|---|---|
| `items` | JSON array string, OR a real array (both accepted) | none, shows empty state |
| `columns` | integer clamped 1-6 | `5` |
| `showIcon` | boolean rule (`true/1/yes`, `false/0/no`) | `true` |
| `iconSize` | integer px clamped 20-96 | `40` |
| `textAlign` | `left`, `center`, `right` (case-insensitive) | `left` |
| `emptyMessage` | text | `No items yet.` |

### Item shape

Same fields as icon_box: `id`, `iconUrl`, `iconEmoji`, `title`, `text`, `titleTag`, `linkUrl`.

- When `items` is a JSON string, the alternates also work (`iconSrc`/`imageUrl`, `emoji`/`icon`, `heading`, `description`/`desc`, `tag`/`headingTag`, `url`/`link`).
- When `items` is a real array, the alternates are NOT mapped. Use the canonical names only. A row missing `title` then gets `Feature N`.
- Item `titleTag` IS honoured here: `h1`-`h6` give that heading, anything else (including `p`, `div`) gives a `<span>`.

### Required / failure

- Missing `items`, `[]` or invalid JSON shows the empty-state paragraph (`emptyMessage`). Does not throw.

### Gotchas

- The icon image `alt` is set to the item title.
- The whole item becomes `<a href>` when `linkUrl` is set. URL used as-is.
- Text uses interpolation (escaped). No HTML.

### Admin vs storefront mismatch

- Admin writes `textTag` (options `h1`-`h6`, `p`, `div`, `span`; default `span`). **The storefront never reads `textTag`.** Heading level comes only from each item's `titleTag`.
- Admin writes only `items`, `columns`, `textTag`. Storefront uses its own defaults for `showIcon`, `iconSize`, `textAlign`, `emptyMessage`.
- Admin column picker offers 2-6; storefront accepts 1-6.

### Example

```json
{
  "id": "el2",
  "type": "icon_text",
  "data": {
    "items": "[{\"id\":\"it-1\",\"iconEmoji\":\"🚚\",\"title\":\"Free shipping\",\"text\":\"On orders over $100\",\"titleTag\":\"h3\",\"linkUrl\":\"\"},{\"id\":\"it-2\",\"iconEmoji\":\"💬\",\"title\":\"Support\",\"text\":\"Friendly help\",\"titleTag\":\"h3\",\"linkUrl\":\"\"}]",
    "columns": "2",
    "showIcon": "true",
    "iconSize": "40",
    "textAlign": "left",
    "emptyMessage": "No items yet."
  }
}
```

---

## 3. feature_slider

- Registry: `feature_slider` registered (`CmsFeatureSliderComponent`). No alias.
- Source: `cms/elements/feature-slider/`, `cms/utils/wpb-feature-slider.util.ts`. `normalizeElement` and the host both run `migrateFeatureSliderData`.

### Keys read

| Key | Accepted values / coercion | Default |
|---|---|---|
| `title` | text (escaped) | none |
| `sectionTitleTag` | `h1`-`h6`, `p`, `div` | `h2` |
| `description` | text | none |
| `buttonText` | text; if empty there is no button | none |
| `buttonUrl` | URL used as `<a href>` as-is. If empty the button is a non-link `<span>` | none |
| `buttonStyle`, `buttonColor`, `buttonClass` | passed to the shared UI-button helper (`resolveUiButtonClasses` / `resolveUiButtonStyles`). Allowed values not verified | `primary`, `""`, `""` |
| `introLayout` | `titleLeft`, `titleTop`, `none`; else `titleLeft` | `titleLeft` |
| `titleTag` | slide-title tag. Only `h1`-`h6` accepted; `p`/`div`/`span` fall back | `h3` |
| `slides` | JSON array string (shape below). A JSON object string `{ "slides": [...], "showImages": "...", "animation": "..." }` is also accepted | 3 built-in sample slides (see trap) |
| `showImages` | boolean rule. A value inside a bundled `slides` object wins over `data.showImages` | `true` |
| `animation` | normalised (case-insensitive, strips spaces, `_`, `-`): `fade`/`crossfade` give fade; `bottomtotop`/`slideup`/`slidup` give bottomToTop; `toptobottom`/`slidedown` give topToBottom; `none`/`slide`/`horizontal`/`lefttoright` give slide; anything else gives slide | `slide` |
| `showCounter` | boolean rule | `true` |
| `showArrows` | boolean rule; forced false if fewer than 2 slides | `true` |
| `loop` | boolean rule; forced false if fewer than 2 slides | `true` |
| `autoplay` | boolean rule; forced false if fewer than 2 slides | `false` |
| `autoplayIntervalMs` | integer, minimum 2000 | `5000` |
| `pauseOnHover` | boolean rule | `true` |
| `accentColor` | CSS colour | `#0f172a` |
| `backgroundColor` | CSS colour | none |
| `emptyMessage` | text | `Add slides to this feature slider.` (unreachable, see trap) |

### Slide shape

Canonical: `id`, `iconUrl`, `iconEmoji`, `title`, `subtitle`, `imageUrl1`, `imageUrl2`, `linkUrl`.
Alternates: `iconUrl` <- `iconSrc`; `iconEmoji` <- `emoji` <- `icon`; `title` <- `heading`; `subtitle` <- `text` <- `description`; `imageUrl1` <- `image1` <- `imageUrl`; `imageUrl2` <- `image2`; `linkUrl` <- `url` <- `link`.
Missing `title` becomes `Slide N` (N = position). Other missing fields become `""`.

### Required / failure

- Empty, invalid or `[]` slides give the 3 default sample slides ("Built for professionals" and so on), not an empty state.
- Nothing throws.

### Gotchas

- A slide's `subtitle` is rendered nested inside its title element. A slide with an empty `title` shows no subtitle (template structure).
- At viewport width 1000px or less (`matchMedia('(max-width: 1000px)')`, browser only) the intro block (title, description, button) is NOT rendered, and slides collapse to a static layout with one shared image pair (it prefers a slide that has both images). SSR renders the desktop layout first, then the browser switches.
- Autoplay, timers and `matchMedia` are guarded by `isPlatformBrowser`. The server renders slide 1.
- `imageUrl1`, `imageUrl2`, `iconUrl` and `linkUrl` are used as-is (no URL rewriting).

### Admin vs storefront mismatch

- Admin `titleTag` options include `p`, `div`, `span`. The storefront honours only `h1`-`h6`, else `h3`.
- Admin default `animation: "leftToRight"` is not a canonical storefront value but is normalised to `slide`. The admin option list comes from `FEATURE_SLIDER_ANIMATIONS` (exact contents not read: unverified).
- Admin defaults include `buttonUrl "#"`, `buttonText "Learn more"`, `title "The Difference"`.

### Example

```json
{
  "id": "el3",
  "type": "feature_slider",
  "data": {
    "title": "The difference",
    "sectionTitleTag": "h2",
    "description": "What sets acme apart.",
    "buttonText": "Learn more",
    "buttonUrl": "/about",
    "buttonStyle": "primary",
    "buttonColor": "",
    "buttonClass": "",
    "introLayout": "titleLeft",
    "titleTag": "h3",
    "slides": "[{\"id\":\"fs-1\",\"iconEmoji\":\"🏗️\",\"title\":\"Built for professionals\",\"subtitle\":\"Engineered for demanding jobs.\",\"imageUrl1\":\"\",\"imageUrl2\":\"\",\"linkUrl\":\"\"},{\"id\":\"fs-2\",\"iconEmoji\":\"🤝\",\"title\":\"Partnership\",\"subtitle\":\"Dedicated support.\",\"imageUrl1\":\"\",\"imageUrl2\":\"\",\"linkUrl\":\"\"}]",
    "showImages": "false",
    "animation": "slide",
    "showCounter": "true",
    "showArrows": "true",
    "loop": "true",
    "autoplay": "false",
    "autoplayIntervalMs": "5000",
    "pauseOnHover": "true",
    "accentColor": "#0f172a",
    "backgroundColor": "",
    "emptyMessage": ""
  }
}
```

---

## 4. cta_box - NOT RENDERED on storefront

- Not in the core registry, not in `cms-modules/registry.ts`, and no other reference exists in storefront `src/app` (searched). The visitor sees `Unsupported block type: cta_box`.
- Admin defines it (`wpb.definitions.ts`: keys `title`, `text`, `btn_text`, `btn_url`) but it is admin-only.
- Use instead: a `heading` (title) + `text_block` (description) + `button` (action) stacked in one column, or a single `raw_html` block. See the reference for those elements for their keys.

## 5. progress_bar - NOT RENDERED on storefront

- Not registered anywhere in the storefront (searched). The visitor sees `Unsupported block type: progress_bar`.
- Admin keys (admin-only): `label`, `value` (0-100), `color`.
- Use instead: a `raw_html` block with simple markup. `sanitizeCmsHtml` strips `<script>`, `<iframe>`, `on*=` attributes and `javascript:` URLs, and does not strip inline `style`; full styling support was not verified (unverified). Or use a `milestone` for a numeric stat.

## 6. accordion - NOT RENDERED on storefront

- Not registered anywhere in the storefront (searched). The visitor sees `Unsupported block type: accordion`.
- Admin keys (admin-only): `items`, `allowMultiple`, `style`, `icon`.
- Use instead: `faq` (section 11). Same collapsible pattern, with `allowMultiple`, optional numbering, per-item default-open and HTML answers.

## 7. global_section - NOT RENDERED on storefront

- Not registered anywhere in the storefront (searched). The visitor sees `Unsupported block type: global_section`. The admin definition has `isGlobal: true` and one key `name`, but nothing in the storefront resolves a global section from an element.
- Use instead: place the real content blocks directly on the page; duplicate them if they must repeat. Any other global mechanism (for example header or footer configuration) is outside this file: unverified.

---

## 8. milestone (alias: counter)

- Registry: `milestone` and `counter` are both registered (`CmsMilestoneComponent`). `normalizeElement` rewrites `counter` to `milestone`, then applies `migrateMilestoneData`.
- Source: `cms/elements/milestone/`, `cms/utils/wpb-milestone.util.ts`. One card per element (use sibling columns for several).

### Keys read

| Key | Accepted values / coercion | Default |
|---|---|---|
| `number` | string. Characters other than digits, `.` and a leading `-` are stripped to get the numeric target (`"1,500+"` becomes 1500). Decimals keep their precision. Unparsable gives 0 | `0` |
| `prefix` | text shown before the number | `""` |
| `suffix` | text shown after the number (`+`, `%`) | `""` |
| `label` | text | `Milestone` (also used when you send `""`) |
| `durationMs` | integer, minimum 200 | `1400` |
| `theme` | `dark` or `light`; else `dark` | `dark` |
| `accentColor` | CSS colour | `#e31c23` |
| `animateOnScroll` | boolean rule | `true` |

### Required / failure

- Nothing is required. An empty element shows `0` with the label `Milestone`. Does not throw.

### Gotchas

- Number formatting follows the authored string. Thousands grouping is used if the string contains `,` or the value is 1000 or more. Fraction digits follow the authored decimals. At tablet and mobile width (max 1024px, browser only) values of 1,000,000 or more are shortened to `1M` / `1.5M`.
- SSR and no-JS: the server HTML shows `0` when `animateOnScroll` is true. It counts up in the browser via IntersectionObserver. Set `animateOnScroll: "false"` to show the final value immediately (useful for crawlers and screenshots). Users with reduced-motion also see the final value.
- `label: ""` cannot blank the label, because the host substitutes `Milestone`. Always give a real label.
- Legacy `counter` data uses `number`, `label`, `suffix`, all of which are read here.

### Admin vs storefront

Admin milestone defaults: `number "23"`, `prefix ""`, `suffix "+"`, `label "Years Established"`, `durationMs "1400"`, `theme "dark"`, `accentColor "#e31c23"`, `animateOnScroll "true"`. Storefront defaults match. Admin `label` is a textarea. Line-break rendering is unverified. The admin legacy `counter` definition writes `number "1234"`, `label "Happy Clients"`, `suffix "+"` only.

### Example

```json
{
  "id": "el8",
  "type": "milestone",
  "data": {
    "number": "1500",
    "prefix": "",
    "suffix": "+",
    "label": "Happy clients",
    "durationMs": "1400",
    "theme": "dark",
    "accentColor": "#e31c23",
    "animateOnScroll": "false"
  }
}
```

---

## 9. team

- Registry: `team` registered (`CmsTeamComponent`). No alias. No `normalizeElement` step.
- Source: `cms/elements/team/`, `cms/utils/wpb-team.util.ts`.

### Keys read

| Key | Accepted values / coercion | Default |
|---|---|---|
| `title` | text; no header when empty | `""` |
| `sectionTitleTag` | `h1`-`h6`, `p`, `div` | `h2` |
| `items` | **JSON string only** (a real array breaks, see below) | 2 built-in placeholder members (see trap) |
| `theme` | `light` or `dark`; else `light` | `light` |
| `showRole` | only the string `true` (case-insensitive) is true. `"false"`, `"0"`, `"no"` and any other text are false. Empty/missing gives true | `true` |
| `imageSize` | integer px, minimum 120, no maximum | `200` |
| `emptyMessage` | text | `No team members yet.` (unreachable, see trap) |

### Member shape

Canonical: `id`, `quote`, `name`, `role`, `imageUrl`.
Alternates: `quote` <- `text` <- `bio` <- `content`; `name` <- `author`; `role` <- `title` <- `jobTitle`; `imageUrl` <- `avatar` <- `image`.
Missing fields become `""`.

### Required / failure

- Missing, empty, invalid-JSON or `[]` `items` gives 2 placeholder members with sample quotes (the empty state is never shown).
- A real JSON array (not a string) is converted with `String()` to `[object Object]`, fails to parse, and the placeholders appear. Always send a string.

### Gotchas

- `quote` is HTML. Entities such as `&lt;p&gt;` are decoded, then `sanitizeCmsHtml` strips `<script>`, `<iframe>`, `on*=` handlers and `javascript:` URLs, and the result is trusted. If there are no tags, plain text is wrapped in `<p>` (blank line gives a new paragraph, newline gives `<br>`).
- No photo gives an empty placeholder circle. `imageUrl` is used as-is, lazy-loaded.
- Image `alt` and `title` are `"Name, Role"`.

### Admin vs storefront

Admin defaults: `title ""`, `theme "light"`, `showRole "true"`, `imageSize "200"`, `emptyMessage "Add team members to this section."`. These match.

### Example

```json
{
  "id": "el9",
  "type": "team",
  "data": {
    "title": "Meet the team",
    "sectionTitleTag": "h2",
    "items": "[{\"id\":\"team-1\",\"quote\":\"We grow when our customers grow.\",\"name\":\"Alex Example\",\"role\":\"Director\",\"imageUrl\":\"\"},{\"id\":\"team-2\",\"quote\":\"Service is everything.\",\"name\":\"Sam Example\",\"role\":\"Manager\",\"imageUrl\":\"\"}]",
    "theme": "light",
    "showRole": "true",
    "imageSize": "200",
    "emptyMessage": ""
  }
}
```

---

## 10. delivery_charges

- Registry: `delivery_charges` registered (`CmsDeliveryChargesComponent`). No alias.
- Source: `cms/elements/delivery-charges/`, `cms/utils/wpb-delivery-charges.util.ts`. No external API; purely data-driven.

### Keys read

| Key | Accepted values / coercion | Default |
|---|---|---|
| `title` | text (rendered in `<h2>`, no tag option) | `""` |
| `states` | **JSON string only** (shape below) | 3 built-in sample regions (see trap) |
| `columns` | integer clamped 1-4 | `3` |
| `theme` | `light` or `dark`; else `light` | `light` |
| `emptyMessage` | text | `No delivery charges configured.` (unreachable, see trap) |

### States shape

Array of regions: `{ id, title, extraText, rows: [ { id, area, charge } ] }`.
Alternates: state `title` <- `name` <- `label`; `extraText` <- `description` <- `note`; row `area` <- `deliveryArea` <- `region`; row `charge` <- `freight` <- `price`.
`area` and `charge` are free text (for example `$65`, `POA`). There is no numeric parsing.

### Required / failure

- Missing, `[]` or invalid JSON `states` gives the 3 built-in sample regions (example rates). Always send real data.
- A region with `rows: []` or no `rows` gets one placeholder row with area `Area 1` and an empty charge.
- A real array (not a string) breaks (`[object Object]`) and falls back to the sample regions.

### Gotchas

- Fixed column headings `Delivery Area` and `Freight Charge`, and a built-in truck icon in each card header. Not configurable.
- When the number of regions is at most `columns`, rows are padded so the cards align.
- Text uses interpolation (escaped). No HTML.

### Admin vs storefront

Admin defaults: `columns "3"`, `theme "light"`, `emptyMessage "Add delivery charge regions."`, `states` = sample data. These match. Admin has no `title` field; the storefront reads one if present.

### Example

```json
{
  "id": "el10",
  "type": "delivery_charges",
  "data": {
    "title": "Delivery charges",
    "states": "[{\"id\":\"dc-1\",\"title\":\"Region A\",\"extraText\":\"\",\"rows\":[{\"id\":\"dc-1-1\",\"area\":\"Metro\",\"charge\":\"$65\"},{\"id\":\"dc-1-2\",\"area\":\"All other areas\",\"charge\":\"POA\"}]}]",
    "columns": "3",
    "theme": "light",
    "emptyMessage": ""
  }
}
```

---

## 11. faq

- Registry: `faq` registered (`CmsFaqComponent`). No alias.
- Source: `cms/elements/faq/`, `cms/utils/wpb-faq.util.ts`.

### Keys read

| Key | Accepted values / coercion | Default |
|---|---|---|
| `title` | text (rendered in `<h2>`, no tag option) | `""` |
| `items` | **JSON string only** (shape below) | 2 built-in sample Q&As (see trap) |
| `showNumbers` | only `false` (case-insensitive) hides numbers; anything else shows them | `true` |
| `allowMultiple` | only `true` (case-insensitive) is true | `false` |
| `toggleIcon` (legacy: `toggleIconClosed`, `toggleIconOpen`) | image URL (SVG/PNG), used as-is in `<img>`. If empty, a built-in chevron-in-circle is used | `""` |
| `emptyMessage` | text | `No FAQ questions configured.` (unreachable, see trap) |

### Item shape

Canonical: `id`, `title`, `content`, `openByDefault`.
Alternates: `title` <- `question`; `content` <- `answer` <- `body`; `openByDefault` <- `defaultOpen`.

**`openByDefault` is evaluated with `!!value` on the raw JSON value.** Use a JSON boolean `true` / `false`, or omit it. The string `"false"` or `"0"` is truthy and opens the item.
Missing `title` and `content` become `""`.

### Required / failure

- Missing, `[]` or invalid JSON `items` gives the 2 sample Q&As, not an empty state.
- A real array instead of a string breaks and falls back to the samples.

### Gotchas

- **Answers (`content`) are rendered as raw HTML via `bypassSecurityTrustHtml` with NO sanitising and NO entity decoding.** Escaped markup (`&lt;p&gt;`) would show literally. Author trusted HTML only (`<p>`, `<ul>`, `<a>`). Scripts would run if included.
- Question `title` is interpolated (escaped). No HTML in questions.
- With `allowMultiple: "false"`, several items with `openByDefault: true` all start open. The one-at-a-time rule applies only after the first click.
- The number badge is `01`, `02`, and so on, by array position.
- Legacy `accentColor` is deleted and ignored.

### Admin vs storefront

Admin defaults: `showNumbers "true"`, `allowMultiple "false"`, `toggleIcon ""`, `emptyMessage "Add FAQ questions."`, `items` = sample data. Admin has no `title` field; the storefront reads one if present. The exact admin serialisation of `openByDefault` is unverified.

### Example

```json
{
  "id": "el11",
  "type": "faq",
  "data": {
    "title": "Frequently asked questions",
    "items": "[{\"id\":\"faq-1\",\"title\":\"Where do you deliver?\",\"content\":\"<p>We deliver Australia-wide.</p>\",\"openByDefault\":true},{\"id\":\"faq-2\",\"title\":\"How long does delivery take?\",\"content\":\"<p>Typically 3 to 5 business days.</p>\",\"openByDefault\":false}]",
    "showNumbers": "true",
    "allowMultiple": "false",
    "toggleIcon": "",
    "emptyMessage": ""
  }
}
```

---

## 12. flipbook

- Registry: `flipbook` registered (`CmsFlipbookComponent`). No alias.
- Source: `cms/elements/flipbook/`, `cms/utils/wpb-flipbook.util.ts`, `cms/utils/pdf-flipbook.loader.ts`, `core/helpers/media-url.helper.ts` (`resolvePdfUrl`), `src/server.ts` (`/pdf-proxy`).
- Browser only: the PDF loads after first render in the browser (`afterNextRender` plus `isPlatformBrowser`). Server HTML contains only the empty or loading shell.

### Keys read

| Key | Accepted values / coercion | Default |
|---|---|---|
| `pdfUrl` (legacy alias `pdf`, only used when the host passes it) | URL to a PDF (see URL handling). Empty means no PDF | `""` |
| `height` | integer px; must be 160 or more, else `640` | `640` |
| `spread` | `single`; anything else is double. Double falls back to single when the stage is narrower than 760px | `double` |
| `enableSound` | false for `false`, `no`, `0`, `off`; otherwise true | `true` |
| `soundUrl` | audio URL; if empty uses the built-in `/sounds/page-flip.wav?v=2` | `""` |
| `showControls` | `false` hides the arrows; anything else shows them | `true` |
| `emptyMessage` | text shown when `pdfUrl` is empty | `Upload a PDF catalog in the block settings.` |

Note: the host component binds only `pdfUrl`, not `pdf`, so use `pdfUrl`.

### Required / failure

- `pdfUrl` is effectively required. Empty shows the `emptyMessage` paragraph (`role=status`).
- Load failures show an error paragraph (`role=alert`) and log a console error. Nothing throws to the page:
  - HTTP 403/404 or empty: "The PDF catalog file could not be found. Check the file URL in the CMS."
  - Network, CORS, `pdf-proxy` or `PDF HTTP` errors: "Failed to load the PDF catalog. Check the file URL and CORS settings."
  - Zero pages: "Could not read any pages from this PDF."
  - Viewer engine failure: "The flipbook viewer failed to start. Please refresh and try again."
- External dependencies: `pdfjs-dist` (dynamic import; worker at `<origin>/pdf.worker.min.mjs`), the `page-flip` library, `/left-arrow.svg`, and an optional sound file.

### URL handling (`resolvePdfUrl`)

- `&amp;` is decoded to `&`.
- A relative value (no scheme, no leading `/`) is prefixed with the API base URL (`environment.apiUrl`). A leading `/` stays root-relative. `//host/x` becomes `https://host/x`.
- `data:` and `blob:` pass through. `#fragment` is stripped. SAS query tokens are kept.
- `http://` is upgraded to `https://`, except for `localhost` and `127.0.0.1`.
- Cross-origin PDFs are fetched through the same-origin `GET /pdf-proxy?url=...`. The proxy only allows `https` URLs whose host ends in `.blob.core.windows.net`, `.azureedge.net`, `.azurewebsites.net` or `.dataknot.io`. Other hosts get a 400 from the proxy and then fall back to a direct browser fetch, which needs CORS enabled on that host. Prefer a PDF from the CMS media library (blob storage) or a same-origin path.

### Gotchas

- Not SEO-visible: the pages are canvas-rendered images in the browser.
- Large PDFs are heavy; pages are rasterised on demand (width capped at 2000px).
- Fullscreen moves the viewer to `body`.

### Admin vs storefront

Admin defaults: `pdfUrl ""`, `height "640"`, `spread "double"`, `enableSound "true"`, `soundUrl ""`, `showControls "true"`, `emptyMessage "Upload a PDF catalog in the block settings."`. These match.

### Example

```json
{
  "id": "el12",
  "type": "flipbook",
  "data": {
    "pdfUrl": "https://example.blob.core.windows.net/media/catalogue.pdf",
    "height": "640",
    "spread": "double",
    "enableSound": "false",
    "soundUrl": "",
    "showControls": "true",
    "emptyMessage": "Upload a PDF catalog in the block settings."
  }
}
```

The host in `pdfUrl` above is a placeholder. A real, reachable PDF URL is required.

---

## 13. form (module pack), including the renderer

- Registry: `form` is NOT in the core registry. It is registered through the module pack: `cms-modules/registry.ts` lists `formStorefrontModule` (`cms-modules/form/storefront.module.ts`, `id: 'form'`, host `CmsFormComponent`). `CMS_MODULE_HOST_REGISTRY` is merged into `CMS_ELEMENT_REGISTRY`, so `type: "form"` renders. No alias. (`logo_carousel` is the other module pack.)
- Source: `cms/elements/form/` (`cms-form.component.ts`, `cms-form-renderer.component.ts`, `form-validation.util.ts`), `core/services/forms-public-api.service.ts`, `core/services/form-builder-public.mapper.ts`, `cms/models/cms-form.models.ts`, `cms/models/cms-form-conditional.ts`, `core/spam-protection/*`.
- The element only references a form. Fields, validation and settings are defined in the admin Form Builder and fetched live.

### Keys read (`CmsFormComponent`)

| Key | Behaviour | Default |
|---|---|---|
| `formId` | ID of a published FormBuilder form. This drives the live fetch | `""` |
| `formSlug` | Only counts as "a form source" (it stops the empty state). It does NOT load anything by itself | `""` |
| `formSnapshot` | JSON string of a full form record. Used as the offline fallback, and as the whole source when `formId` is empty. Must parse and contain `id` and `definition.fields`, otherwise it is treated as null | `""` |
| `formDefinitionUrl` | Read and passed on, but `FormsPublicApiService.getPublishedForm` ignores it. Do not rely on it | `""` |
| `formTitle` | Not read by the storefront | `""` |
| `emptyMessage` | Shown when no form source is set | `Select a published form in the block settings.` |

Values are read as `String(...).trim()`; no other coercion.

### Required / failure behaviour

- No `formId`, `formSlug` or `formSnapshot` shows the empty message box (`role=status`).
- `formSlug` only (no `formId` or `formSnapshot`) shows "Published form could not be loaded." (the slug cannot load anything).
- With `formId`, two GETs go to the Website API (`environment.apiUrl`): `form-builders/{id}` and `form-builder/{id}/setting` (a setting failure is tolerated). The form must be published (status text `published` or statusId 4). A draft or unknown form yields null, then the `formSnapshot` fallback is used if valid, otherwise "Published form could not be loaded.". Any HTTP error behaves the same. Failures are not cached.
- The snapshot fallback is NOT checked for `status`, so a draft snapshot would render.
- While loading, a skeleton shows. The renderer is lazy (`@defer (on viewport)`), so a form below the fold loads only when scrolled near, with a skeleton until then.
- Fields whose API `moreInfo.fieldType` is missing are dropped silently.
- The submit button label comes from the form setting `submitButtonText` (default `Submit`).

### Renderer behaviour (`CmsFormRendererComponent`)

- Field types handled in the template:
  - Text-like: `single_line`, `name`, `email` (`type=email`), `phone` (`type=tel`), `website` (`type=url`), `hidden`.
  - `paragraph`, `rich_text` (textarea; rows from `typeSettings.rows`, max 20; default 4, rich_text 6).
  - `dropdown` (single, or multi with `typeSettings.multi`), `multiple_choice` (radios), `checkboxes`, `consent`, `numbers`, `password`.
  - `date_time` (`typeSettings.mode`: `date`, `time` or `both`).
  - `file_upload`, `rating` (`typeSettings.max` 2-10, default 5), `likert` (`typeSettings.rows` and `columns`).
  - `address` (parts via `typeSettings.line1`, `line2`, `city`, `state`, `zip`, `country`; a part shows unless set to `false`; line1 always shows).
  - Layout: `html`, `content`, `section_divider`, `page_break`. Plus `submit`.
  - Any other type (for example `signature`) falls to the default text input.
- `html` and `content` layout fields are rendered as trusted raw HTML (`bypassSecurityTrustHtml`, not sanitised). The content comes from the form builder.
- File upload has no upload endpoint. Only the chosen file names are submitted as text. Type, size and count checks run in the browser.
- Layout: `size` small, medium, large gives `col-12 col-md-4`, `col-12 col-md-6`, `col-12`. Top and bottom text inputs use the placeholder as the visible label (label kept for screen readers). Groups, date fields and left/right positions show the label.
- Visibility: `visibility: admin_only` fields are not rendered. `hidden` visibility renders only for field type `hidden`.

### Validation (`form-validation.util.ts`)

- `required` (or type `consent`): trimmed non-empty. `checkboxes` needs at least 1 ticked. `consent` must be ticked. `numbers` and `rating` use plain required.
- `email`: `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`. `phone`: digits, spaces and `+ ( ) . -`, with 6-15 digits. `website`: `example.com`, `www.example.com/x` or http(s) URLs.
- `validation.minLength` / `maxLength` (any field when above 0). `validation.min` / `max` (only `numbers`). `validation.pattern` (regex; an invalid regex is silently ignored). `validation.errorMessage` overrides any message.
- Email `typeSettings.confirmation` adds a confirm box that must match.
- A required address needs every shown part except line 2. A required likert needs every row answered.
- Messages show only after the field is touched or the form is submitted. Focus moves to the first invalid field.

### Conditional logic (`cms-form-conditional.ts`)

- A field's `conditional` is `{ enabled, action, whenFieldKey, operator, value }`. It is ignored unless `enabled` is true and `whenFieldKey` is non-empty.
- `action`: `1` / `show` or `2` / `hide` (default show).
- `operator`: numeric 1-10, or strings: `equals`, `not_equals`, `contains`, `not_contains`, `empty`, `not_empty`, `greater_than`, `less_than`, `starts_with`, `ends_with` (aliases such as `==`, `!=`, `>`, `<`, `is`, `gt`, `lt` also work). Default `equals`. Text comparisons ignore case.
- `whenFieldKey` matches a field's input name or key, or its id.
- A hidden field is disabled: not validated and not submitted. Chains are resolved.
- The numeric enum mapping is flagged in code as "to confirm with the API team" and the admin builder does not author conditions yet. Treat conditions as unverified.

### Submission and spam protection

- Submit: `POST {environment.commandUrl}form-builder-submissions` with body `{ id: EMPTY_GUID, formBuilderId, userId (signed-in user id or empty guid), submissions: [{ key, typeId, value: string[] }] }`. Dropdown, address and likert values are flattened to text. The API sends the emails.
- Client checks, in order (`SpamGuard`):
  1. Honeypot (form setting `honeypot`, default true). A filled hidden field pretends success and sends nothing.
  2. Minimum fill time (`minSubmitSeconds`, default 3 seconds, from site settings). An earlier submit shows "That was quick! Please check your details, then submit again." The next click works.
  3. Content filter (site setting on by default; per-form `contentFilter: false` opts out). Default blocked-word list plus the site list, max links (default 2; link patterns `http(s)://`, `www.`, `[url`, `<a`), optional non-Latin blocking. Website and email fields are exempt from the link count. File, signature, password and hidden fields are not scanned.
  4. Cloudflare Turnstile: only when the site setting `turnstileEnabled` and a site key are present AND the form `humanCheck` is not false (default on). The token is sent in header `X-Turnstile-Token`. Site spam settings come from `GET {apiUrl}spam-protection-settings`. If that fails, defaults apply (Turnstile off, filter on).
- Success: the confirmation comes from the form's `formSubmissionActionId` and `formSubmissionActionValue` (1 redirects to the value, 2 or 3 shows a message), else setting `confirmations[0]`, else a default thank-you text. A message is rendered as trusted HTML for 8 seconds and the form resets. A redirect that is a page slug or path uses the router. An absolute `http(s)` URL does a full navigation.
- HTTP 429 disables the submit button for 15 seconds. Other errors show a friendly message.

### Gotchas

- A page author cannot define fields in the page JSON. The fields must exist in a published form built in the admin Form Builder, and the page needs its `formId`. Without a real `formId`, the block can only show the empty state.
- Submission and Turnstile run client-side only.
- The renderer pulls in `@ck-core/ck-controls`. Styling relies on the theme and Bootstrap grid classes.

### Admin vs storefront

Admin defaultData: `formId ""`, `formSlug ""`, `formTitle ""`, `formSnapshot ""`, `formDefinitionUrl ""`, `emptyMessage "Select a published form in the block settings."`. The admin UI exposes only `formId` (form picker) and `emptyMessage`. Whether the picker also fills slug and title is unverified. The storefront no longer uses `formDefinitionUrl` or `formTitle`.

### Example

The `formId` below is a placeholder. A real published form id is required.

```json
{
  "id": "el13",
  "type": "form",
  "data": {
    "formId": "11111111-1111-1111-1111-111111111111",
    "formSlug": "",
    "formTitle": "",
    "formSnapshot": "",
    "formDefinitionUrl": "",
    "emptyMessage": "Select a published form in the block settings."
  }
}
```
