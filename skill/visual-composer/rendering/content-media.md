# Storefront render contract: Content and Media

Scope: raw_html, text_block, heading, button, image, video, map, social_icons, locations, banner_slider, logo_carousel, separator, spacer.
Sources: storefront repo `src/app/...` (paths below are relative to it) and admin repo `src/app/shared/...` (marked "admin:"). Anything not confirmed in code is marked "unverified".

## 0. How an element reaches its component (applies to all)

- Registry: `cms/cms-element.registry.ts` (core keys) merged with `cms-modules/registry.ts` (module keys: `logo_carousel`, `form`). Lookup is `String(type).trim()`, case-sensitive, exact.
- Unknown type: `cms/cms-element-host.component.ts` shows a dashed box "Unsupported block type: <type>". It does not throw, but the block is useless.
- The component receives `element.data` as `elementData`, untouched. There is no generic coercion. Only these types are re-normalised in `core/services/content-hub.service.ts` (`normalizeElement`): categories/testimonials/counter legacy, icon_box, feature_slider, milestone, project. None of the 13 elements here are.
- **All `data` values must be strings.** Most components call `.trim()` directly on the value (heading, text_block, image, button, video, separator). A number or boolean there throws a TypeError. Banner, locations, map and logo_carousel `String()` their values, but still write strings everywhere.
- Element-level (outside `data`): `cssClass`, `htmlId`, `marginTop`, `marginBottom` (numbers, clamped -200..400 px), `hidden`, `hideOnDesktop/Tablet/Mobile`. An element with `hidden: true`, or hidden on all three devices, is removed before rendering (`content-hub.service.ts`). Source: `cms/cms-page-renderer.component.*`, `core/helpers/cms-box-style.helper.ts`.
- `bodyJson` can be an object or a JSON string; invalid JSON makes the whole page a 404 (`parseBodyJson`).
- "True" strings differ per element. Banner: only lowercase `'true'` is true. Map `showAddressOnClick`: anything other than `'false'` is true; map `comingSoon`: only `'true'` is true. Logo carousel accepts `true/1/yes` and `false/0/no`.

## Summary table

| Admin type | Storefront key | Registered? |
| --- | --- | --- |
| raw_html | `raw_html` | yes |
| text_block | `text_block` | yes |
| heading | `heading` | yes |
| button | `button` | yes |
| image | `image` | yes |
| video | `video` | yes |
| map | `map` | yes (no `google_map` alias) |
| social_icons | none | **NO. Admin-only. Renders "Unsupported block type: social_icons". Do not use.** |
| locations | `locations` | yes |
| banner_slider | `banner_slider` | yes |
| logo_carousel | `logo_carousel` | yes (module pack) |
| separator | `separator` | yes |
| spacer | `spacer` | yes |

---

## raw_html

- Component: `cms/elements/raw-html/cms-raw-html.component.ts`; sanitiser `cms/utils/cms-html.util.ts`.
- Data keys: `code` (string). Missing/empty renders an empty `div.cms-raw-html` (no error).
- Processing order (`sanitizeCmsHtml`): (1) HTML-entity decode, up to 3 passes, only if the string contains `&lt; &gt; &#60; &#62; &#x3c; &#x3e;` (so `&lt;p&gt;` becomes real `<p>`; you cannot show literal escaped tags); (2) remove `<script>...</script>` (needs closing tag; an unclosed `<script>` is NOT removed); (3) remove every `<iframe ...>` and `</iframe>` tag; (4) remove ` on*=` attributes (needs whitespace before `on`); (5) `href`/`src` starting with `javascript:` become `#`; (6) `<a class="anchorlinks">` gets an empty `<span></span>` prepended.
- Then `bypassSecurityTrustHtml`, so everything else is kept as written: `<style>`, inline `style`, `<svg>`, `<form>`, `<video>`, `<object>`, `<embed>`, `data:` URLs.
- Gotchas:
  - **iframes are stripped**: YouTube/Maps embeds in raw_html will not work. Use `video` or `map` elements.
  - `<script>` never executes (stripped, and innerHTML would not run it anyway).
  - No URL rewriting; URLs are used as written.
  - Styling: only `.cms-raw-html :where(h1..h4,p){margin-top:0}` and `p:last-child{margin-bottom:0}`; global site CSS applies to the markup.
  - SSR-safe.
- Admin mismatch: none (admin default `<h2>Your heading</h2>\n<p>Your content here.</p>`).

```json
{ "id": "el1", "type": "raw_html", "data": { "code": "<h2>Welcome to Acme</h2>\n<p>Quality services since day one.</p>" } }
```

## text_block

- Component: `cms/elements/text-block/cms-text-block.component.ts`; same sanitiser as raw_html.
- Data keys: `text` (string, trimmed). Admin preview also tolerates `blocks`; **the storefront does not read it**.
- Empty (after trim) renders nothing at all.
- Despite the README ("plain text"), the value is sanitised and rendered as **HTML** via innerHTML, with the same entity-decode and strip rules as raw_html. Plain text containing `<` or `&lt;` is parsed as markup.
- Styling gotcha (`cms-text-block.component.scss`): the muted colour, 15.68px size, 1.65 line height and `white-space: pre-wrap` apply only to `.cms-text-block p`. Text not wrapped in `<p>` gets the surrounding site styles and newlines collapse. Wrap paragraphs in `<p>` for the intended look.
- Admin mismatch: none (admin default `Add your text content here.`, a plain textarea).

```json
{ "id": "el2", "type": "text_block", "data": { "text": "<p>Acme delivers reliable service across Australia.</p>" } }
```

## heading

- Component: `cms/elements/heading/cms-heading.component.ts`.
- Data keys:

| key | accepted | default / fallback |
| --- | --- | --- |
| `text` | any string, **plain text** (interpolated; HTML is shown literally, not rendered) | `''` (an empty heading element still renders) |
| `tag` | `h1`..`h6` (lowercase, exact) | anything else or missing gives `h2` |
| `align` | `left` / `center` / `right` | other values or missing: no `text-align` set |
| `color` | any CSS colour string | none; set via ngStyle, invalid values silently ignored |

- Class `cms-heading`, margin 0, line-height 1.25, weight 600. Uppercase tag such as `H2` is NOT accepted (falls back to h2).
- Admin: fields/default match (`text:'Your Heading', tag:'h2', align:'left', color:''`). No mismatch.

```json
{ "id": "el3", "type": "heading", "data": { "text": "Our Services", "tag": "h2", "align": "center", "color": "" } }
```

## button

- Component: `cms/elements/button/cms-button.component.{ts,html}`; style helper `shared/ui/ui-button.util.ts`.
- Data keys:

| key | accepted | default / behaviour |
| --- | --- | --- |
| `label` | string | **required: empty label renders nothing** |
| `url` | string | missing gives `#` |
| `target` | `_blank` gives `_blank` (+ `rel="noopener noreferrer"`); any other non-empty value gives `_self`; empty gives no attribute | none |
| `style` | `primary`, `outline` (aliases `secondary`, `ghost`), `custom`, `text` (alias `link`), `danger` (`destructive`, `error`), `warning` (`warn`), `info`; case-insensitive | `primary`. If `style` is empty and `buttonClass` contains `whiteBtn`, style becomes `outline` |
| `buttonColor` | CSS colour | used only when style is `custom` (sets `--ui-btn-*` vars; empty gives `var(--primary-color)`) |
| `buttonClass` (legacy alias `buttonClasses`, checked first) | space-separated class names | appended verbatim to the `<a>` classes |
| `size` | `small` / `medium` / `large` | other/missing gives `medium` (class `cms-btn-size-*`) |

- Link handling:
  - `#frag` (length > 1): plain `<a href>` (same-page anchor).
  - Starts with a single `/` (not `//`, not `#`): Angular `routerLink` (client-side navigation). A `#fragment` is split off and passed as router fragment.
  - Everything else (`https://...`, `mailto:`, `tel:`, `//cdn...`, and relative paths with no leading slash like `about`): plain `<a href>`. Relative paths without a leading `/` resolve against the current URL; always use a leading `/` for internal pages.
  - Always rendered as an `<a>` with a `span.cms-button__label` and an arrow component; never a `<button>`.
- Admin mismatch: admin writes `style` as `primary|secondary|custom` (`secondary` maps to outline: fine). Admin preview also reads `linkTarget`; the storefront does not. Admin default label `Click Here`, url `#`.

```json
{ "id": "el4", "type": "button", "data": { "label": "Contact us", "url": "/contact", "target": "_self", "style": "primary", "buttonColor": "", "buttonClass": "", "size": "medium" } }
```

## image

- Component: `cms/elements/image/cms-image.component.{ts,html,scss}`.
- Data keys:

| key | accepted | default / behaviour |
| --- | --- | --- |
| `src` | URL string | **required: empty renders nothing** |
| `alt` | string | empty gives alt `Image`; `title` attribute only set when alt is non-empty |
| `size` | `thumbnail` (max 150px), `medium` (300px), `large` (600px), `full` (100%) | other/missing gives `full` |
| `align` | `left` / `center` / `right` | other/missing gives `center` |

- `src` is bound as-is: no query stripping, no relative-to-API resolution, always `loading="lazy"`. A broken URL shows a broken image; nothing validates it. Use absolute URLs or site-root paths (`/...`).
- At widths <= 1024px alignment is forced to centre and `medium`/`large` become 100% width.
- No link, caption or width/height keys exist. Extra keys are ignored.
- Admin: default `{src:'', alt:'Image', size:'full', align:'center'}`. No mismatch.

```json
{ "id": "el5", "type": "image", "data": { "src": "https://example.com/images/acme-team.jpg", "alt": "The Acme team", "size": "large", "align": "center" } }
```

## video

- Component: `cms/elements/video/cms-video-element.component.ts` -> `shared/components/video-player/video-player.component.*`; URL parser `core/helpers/video-url.helper.ts`.
- Data keys: `url`, `title`, `poster` (all strings).

| key | behaviour |
| --- | --- |
| `url` | **Empty/missing does NOT render empty: the player falls back to a hard-coded public sample MP4.** Always supply it. |
| `title` | default `Video`; used for img alt, modal title, iframe title |
| `poster` | default is the site's placeholder logo image (`PRODUCT_PLACEHOLDER_IMAGE`, a site logo SVG defined in `core/app.constants.ts`). **The poster is NOT derived from the YouTube thumbnail**, so supply `poster` or the brand placeholder shows. |

- Rendering: a poster button with a play icon (`/play-icon.svg`); clicking opens a modal. The iframe/video loads only after the click.
- URL parsing (`parseVideoUrl`): bare 11-char YouTube id; YouTube watch/youtu.be/shorts/embed/live; Vimeo (numeric id); Twitch clip/video/channel; Dailymotion; Facebook; Instagram; TikTok (`/video/<id>`); Wistia; Loom; Streamable; any URL whose path contains `/embed` or `/player` is used as the iframe src directly; direct files ending `.mp4 .webm .ogg .ogv .mov .m4v` play in a `<video controls autoplay>`; any other http(s) URL (or unparseable string) gives an "External link / Open video" panel (opens a new tab), not playback.
- Embed URLs force `autoplay=1`.
- Admin mismatch: admin has only `url` and `title` (no `poster`). Admin default url is a sample YouTube watch URL.

```json
{ "id": "el6", "type": "video", "data": { "url": "https://www.youtube.com/watch?v=abcdefghijk", "title": "Acme introduction", "poster": "https://example.com/images/acme-video-poster.jpg" } }
```

## map (Google Maps)

- Registry key: `map` only. Components: `cms/elements/google-map/cms-google-map.component.ts` (host) and `wpb-google-map.component.ts`; util `cms/utils/wpb-google-map.util.ts`; loader `cms/utils/google-maps-loader.ts`.
- Data keys:

| key | accepted | default / behaviour |
| --- | --- | --- |
| `latitude`, `longitude` | numeric strings (`Number()`), **no range check** | **REQUIRED.** Missing/non-numeric: map is not drawn and the text "Enter a valid latitude and longitude for this map." is shown |
| `address` | string | `''`; shown in the pin popup (HTML-escaped, `\n` becomes `<br>`) |
| `title` | string | `''`; marker tooltip and popup heading. **Not an admin field**, but the storefront reads it |
| `pinIcon` | image URL | `''` = default Google pin; a custom icon is scaled to fit max 36x52 px |
| `comingSoon` | `'true'` | default `'false'`; true gives map background only, no pin/popup/controls, "Coming Soon" overlay |
| `showAddressOnClick` | `'false'` disables | default `'true'` (popup opens on pin click) |
| `zoom` | integer string | default 14, clamped 1..21 |
| `height` | integer px string | default 420; **values under 200 or non-numeric reset to 420**; capped at 350 (<=1024px) and 280 (<=640px) |
| `mapType` | `roadmap`, `satellite`, `hybrid`, `terrain` | other gives `roadmap` |

- Dead aliases: `lat`/`lng` are handled in `migrateGoogleMapData`, but the host passes only `latitude`/`longitude`, so `lat`/`lng` do nothing.
- External dependency: loads `https://maps.googleapis.com/maps/api/js?key=...` in the browser (after render) using `environment.googleMapsApiKey` (set in every storefront environment file; it is not data you supply). A missing/failed key or blocked network shows "Could not load Google Maps. Check the API key and network access." The page does not crash. Key restrictions / CSP: unverified.
- SSR: server output is only the container with "Loading map..." text; the map exists only after hydration.
- Admin: defaults `address:'', latitude:'', longitude:'', pinIcon:'', comingSoon:'false', showAddressOnClick:'true', zoom:'14', height:'420', mapType:'roadmap'`. **The admin default has empty lat/lng, which renders the error message until set.** Admin zoom options 8/10/12/14/16/18.

```json
{ "id": "el7", "type": "map", "data": { "latitude": "-33.8688", "longitude": "151.2093", "address": "Level 1, 100 Example Street\nSydney NSW 2000", "title": "Acme Head Office", "pinIcon": "", "comingSoon": "false", "showAddressOnClick": "true", "zoom": "15", "height": "420", "mapType": "roadmap" } }
```

## social_icons

- **Not rendered by the storefront.** No registry entry; no component; no occurrence of `social_icons` anywhere in the storefront `src`. The element shows "Unsupported block type: social_icons".
- Admin only: `data.icons` = comma-separated names (default `Twitter, Facebook, LinkedIn, Instagram`) (admin `wpb-builder/models/wpb.definitions.ts`).
- Alternative: build social links with `button` elements, or `raw_html` with `<a>` + inline SVG.

## locations

- Component: `cms/elements/locations/cms-locations.component.ts` -> `wpb-locations-section.component.{ts,html}`; util `cms/utils/wpb-locations.util.ts`.
- Block data keys:

| key | behaviour |
| --- | --- |
| `locations` | JSON string array (an actual array is also accepted: non-string values are `JSON.stringify`d). **Missing/empty/invalid JSON/non-array silently falls back to one built-in sample location (a placeholder head office with sample address, phone and email).** Never leave this empty. |
| `mapImage` | image URL for the map background. If empty, a hard-coded **Australia outline SVG** is drawn. Supply `mapImage` for any other map. |
| `pinIcon` | default pin icon URL; per-location `pinIcon` overrides. No icon gives a coloured dot. |
| `mapPosition` | `'right'` puts the map on the right; **anything else (including admin's `center`) is `left`** |
| `defaultOpenId` | id of the location to open first; ignored if the id is unknown or coming-soon |
| `accentColor` | CSS colour; default `#2f80ed`; sets `--wpb-loc-accent` |
| `title` | default `Locations`; **used only for aria-label / alt text, not shown visibly** (no heading is rendered) |
| `subtitle` | read but **not rendered** in the template |

- Location item JSON (exact property names, via `createLocationItem`):

| property | accepted / default |
| --- | --- |
| `id` | string; missing gets a generated `loc_<timestamp>_<i>` (unstable). Provide stable unique ids. |
| `name` | default `Location N`; accordion heading |
| `address1` (alias `address`), `address2`, `poBox` (alias `po_box`) | strings; each line shown only if non-empty |
| `phone`, `email` | shown as `tel:` (non-digits except `+` stripped) / `mailto:` links when non-empty |
| `tradingHours` | text; split into days/time by a regex ending in `h:mm am/pm` (optionally a range); if no match, all text goes to the time line |
| `pinX`, `pinY` | number or numeric string, % of map width/height, clamped 0..100, default 50 |
| `comingSoon` | true / `1` / `'1'` / `'true'` / `'yes'` / `'coming soon'`, or `status: "coming soon"`; item listed disabled with "Coming Soon", no details, pin disabled |
| `defaultOpen` | true/1/yes; only one open at a time (see below) |
| `pinIcon` | per-location icon URL |
| `mapLabel` (default = `name`), `showMapLabel` (`false` hides), `labelX`, `labelY` (% absolute), `labelOffsetX` (default -0.5), `labelOffsetY` (default 3.5), `labelAnchor` (`start`/`center`/`end`; aliases `left`/`right`/`middle`) | label text over the map; offsets clamp -100..100 |
| `state` | normalised to an AU state code (invalid gives `NSW`) but **not rendered** |
| `side` | `left`/`right`, **not rendered** |

- Open state: the first location matching `defaultOpenId`, else one flagged `defaultOpen`, else the first non-coming-soon item is open. Only non-coming-soon items can open. Clicking an open item does nothing (no collapse).
- Layout: map and list side by side; pins are absolutely positioned by percentages over `mapImage`, so pin coordinates only make sense for the supplied image.
- SSR-safe.
- Admin mismatch: admin `mapPosition` options `center|left|right` (`center` gives left). Admin has no `title`/`subtitle` fields. Admin default `locations` is the sample list and `defaultOpenId` the first id.

```json
{ "id": "el8", "type": "locations", "data": { "mapImage": "https://example.com/images/acme-map.png", "pinIcon": "", "mapPosition": "left", "accentColor": "#2f80ed", "defaultOpenId": "loc-1", "locations": "[{\"id\":\"loc-1\",\"name\":\"Sydney Office\",\"address1\":\"1 Example Street\",\"address2\":\"Sydney NSW 2000\",\"phone\":\"02 5550 0000\",\"email\":\"hello@acme.example\",\"tradingHours\":\"Mon-Fri 9:00am-5:00pm\",\"pinX\":80,\"pinY\":60,\"comingSoon\":false,\"defaultOpen\":true},{\"id\":\"loc-2\",\"name\":\"Melbourne Office\",\"pinX\":70,\"pinY\":80,\"comingSoon\":true}]" } }
```

## banner_slider

- Component: `cms/elements/banner-slider/cms-banner-slider.component.ts` -> `wpb-banner-slider.component.{ts,html}`; util `cms/utils/wpb-banner-slider.util.ts`.
- Block data keys (empty string falls back to the default):

| key | accepted | default |
| --- | --- | --- |
| `slides` | JSON string array (a real array is also accepted) | none: see empty state |
| `height` | integer px | 420, minimum 200 (lower values are raised to 200; non-numeric gives 420) |
| `overlayOpacity` | number 0..0.9 | `0.35` (clamped) |
| `showArrows`, `showDots`, `loop` | `'true'`/`'false'` | `true` (all forced false when only one slide) |
| `autoplay` | `'true'` | `false` |
| `autoplayIntervalMs` | integer ms | 5000, minimum 2000 |
| `pauseOnHover` | `'true'`/`'false'` | `true` |
| `buttonStyle` | same style names as button (`primary`, `secondary`/`outline`, `custom`, ...) | `primary` |
| `buttonColor` | CSS colour | only used when `buttonStyle` is `custom` |
| `buttonClass` | class names | appended to each slide CTA |
| `emptyMessage` | string | `Add slides to this banner.` |

- Slide item JSON (`parseBannerSlides`; first name is canonical, the rest are accepted aliases):

| property | aliases | default / accepted |
| --- | --- | --- |
| `id` | | missing gets a random id (tracking only) |
| `imageUrl` | `image`, `src` | `''`: no image, slide shows the dark slate `#1e293b` background plus overlay |
| `title` | `heading` | `''` = no title (rendered as `<h2 class="wpb-bn__title">`) |
| `description` | `desc`, `text` | `''` = hidden (plain text) |
| `buttonText` | `btnLabel`, `cta` | **empty means no button at all** |
| `buttonUrl` | `url`, `link` | `#` |
| `contentAlign` | `align`, `position` | `left` / `center` / `right`; invalid gives `left` |
| `contentVertical` | `vertical` | `top` / `middle` / `bottom`; invalid gives `middle` |

- Empty state: invalid JSON, a non-array, or `[]` all show the empty message box (no error). A single slide shows no arrows/dots.
- Gotchas:
  - **Background image URL goes through `pureMediaUrl`: query string and `#hash` are stripped** (SAS/token URLs lose their token). `data:` and `blob:` are kept.
  - The CTA is a plain `<a href>` (full page load, no router). Use absolute site paths.
  - Slide titles are `h2`, not `h1`; the block adds no `h1`.
  - Arrows load `/left-arrow.svg` and `/right-arrow.svg` from the site root.
  - Autoplay runs only in the browser.
- Admin: defaults match the storefront defaults (`height 420`, `overlayOpacity 0.35`, `buttonStyle primary`, `emptyMessage 'Add slides to this banner.'`); default `slides` = two sample slides with empty `imageUrl` and `buttonUrl '#'`. Admin `height` options 320/420/520/640/720; `overlayOpacity` options 0/0.2/0.35/0.5/0.65.

```json
{ "id": "el9", "type": "banner_slider", "data": { "slides": "[{\"id\":\"s1\",\"imageUrl\":\"https://example.com/images/acme-hero-1.jpg\",\"title\":\"Welcome to Acme\",\"description\":\"Quality products for professionals.\",\"buttonText\":\"Shop now\",\"buttonUrl\":\"/products\",\"contentAlign\":\"left\",\"contentVertical\":\"middle\"},{\"id\":\"s2\",\"imageUrl\":\"https://example.com/images/acme-hero-2.jpg\",\"title\":\"New arrivals\",\"description\":\"\",\"buttonText\":\"\",\"buttonUrl\":\"#\",\"contentAlign\":\"center\",\"contentVertical\":\"middle\"}]", "height": "520", "overlayOpacity": "0.35", "showArrows": "true", "showDots": "true", "loop": "true", "autoplay": "true", "autoplayIntervalMs": "5000", "pauseOnHover": "true", "buttonStyle": "primary", "buttonColor": "", "buttonClass": "", "emptyMessage": "" } }
```

## logo_carousel

- Registry key: `logo_carousel` (module pack: `cms-modules/logo-carousel/storefront.module.ts`; theme entry merged in `themes/storefront/theme.registry.ts`, present). Host `cms/elements/logo-carousel/cms-logo-carousel.component.ts`, presenter `wpb-logo-carousel.component.*`, parser `themes/logo-carousel/logo-carousel.parser.ts`, options `themes/storefront/logo-carousel/logo-carousel.options.ts`, preset `cms/utils/logo-carousel-preset.util.ts`.
- Data keys (empty string falls back to the default shown):

| key | accepted | default |
| --- | --- | --- |
| `source` | `manual`; `api`, `api_brands`, `brands` all mean API | `manual` |
| `slides` | JSON string array (array, or object with `slides`/`items`, also accepted) | none: empty state |
| `total` (alias `maxLogos`) | number | 12. **Also caps manual slides: only the first `total` slides are shown.** API mode clamps 1..100 |
| `title`, `sectionTitleTag` | string; tag `h1..h6`, `p`, `div` | no title; tag default `h2` |
| `preset` | `default` / `logo_strip` | `default`. `logo_strip` supplies: itemsPerView 6, itemsPerViewMobile 3, transitionDurationMs 600, showArrows false, showPagination false, autoplay true, autoplayIntervalMs 3500, imageHeight 64, grayscale true, gap 32. Explicit keys in `data` override it, and an empty-string key in `data` also overrides the preset with the plain default (unverified edge) |
| `itemsPerView` / `itemsPerViewMobile` | integer; mobile value applies at viewport <= 1024px | 5 / 2 (reduced to slide count if fewer slides) |
| `scrollStep` | integer >= 1 | 1 |
| `transitionDurationMs` | integer | 450 (min 150) |
| `animationType` | `slide` / `fade` | `slide` |
| `showArrows`, `showPagination`, `loop`, `pauseOnHover`, `grayscaleHover` | `true`/`false` (also 1/yes/0/no) | all `true` |
| `autoplay`, `grayscale` | same | `false` |
| `autoplayIntervalMs` | integer | 4500 (min 1500) |
| `imageHeight` | px integer | 80 (min 32) |
| `objectFit` | CSS `object-fit` (`contain`/`cover`) | `contain` |
| `gap` | px integer | 24 |
| `backgroundColor` | CSS colour | `#ffffff` (a white background is always applied) |
| `emptyMessage` | string | `Add logos or images to this carousel.` |

- Slide item JSON (manual): canonical `{ id, imageUrl, alt, linkUrl, openInNewTab }`. Accepted aliases per the storefront theme field map: `imageUrl` (`image`, `logoUrl`), `alt` (`name`), `linkUrl` (`brandUrl`, `url`), `openInNewTab` (true or `'true'`). **`src` is NOT accepted as the image key on the storefront** (the first parse uses the theme map, which omits it), although the admin-side parser tolerates it. `id` defaults to `lc-<index>`; `alt` defaults to `Logo`.
- **A slide with an empty `imageUrl` is kept and rendered as a text placeholder showing its `alt`** (e.g. "Logo 1"); it is not skipped. The admin default creates five such slides. Always set `imageUrl`.
- Empty state: no slides (or invalid JSON) shows `emptyMessage`. Arrows are hidden when all logos fit in one view or there is one slide. Pagination dots only when more than one page.
- API mode (`source: api`): calls the brands API (`POST brands/paginate` via `LogoCarouselBlockApiService`); brands without an image are dropped; on error the empty state shows; a "Loading logos..." line appears while loading. Avoid for hand-authored pages unless live brand data is wanted.
- Image URLs are used as-is (no query stripping). The link is a plain `<a href>`; `target="_blank"` and `rel` only when `openInNewTab`.
- Admin: `cms-modules/logo-carousel/definition.ts` defaults match the host defaults except `maxLogos: '24'` (only a fallback when `total` is absent) and `preset: 'default'`. The simple editor exposes only title, source, slides, total.

```json
{ "id": "el10", "type": "logo_carousel", "data": { "title": "Our partners", "source": "manual", "total": "12", "preset": "logo_strip", "slides": "[{\"id\":\"lc-1\",\"imageUrl\":\"https://example.com/logos/partner-a.png\",\"alt\":\"Partner A\",\"linkUrl\":\"\",\"openInNewTab\":false},{\"id\":\"lc-2\",\"imageUrl\":\"https://example.com/logos/partner-b.png\",\"alt\":\"Partner B\",\"linkUrl\":\"https://partner-b.example\",\"openInNewTab\":true}]" } }
```

## separator

- Component: `cms/elements/separator/cms-separator.component.ts` (`<hr class="cms-separator">`).
- Data keys: `style` (`solid`/`dashed`/`dotted`/`double`, else `solid`), `color` (CSS colour, default `#e5e5e5`), `thickness` (`Number()` of the string, must be finite and > 0 else 1; `'2'` works, `'2px'` becomes 1; applied as px).
- Never empty; always renders. Admin default matches (`solid`, `#e5e5e5`, `'1'`).

```json
{ "id": "el11", "type": "separator", "data": { "style": "solid", "color": "#e5e5e5", "thickness": "1" } }
```

## spacer

- Component: `cms/elements/spacer/cms-spacer.component.ts` (`<div class="cms-spacer" aria-hidden="true">` with fixed px height).
- Data keys: `height`: `parseInt` of the string; missing, non-numeric, zero or negative gives **32**. `'48px'` gives 48 (units ignored; px assumed); `'2rem'` gives 2 (px). Use plain integers. No upper clamp.
- Admin default `'32'`. No mismatch.

```json
{ "id": "el12", "type": "spacer", "data": { "height": "48" } }
```

---

## Mismatch checklist (admin writes vs storefront reads)

- `social_icons`: admin-only, no storefront component.
- `video.poster`: storefront reads it, admin has no field; without it a brand placeholder shows (no YouTube thumbnail derivation).
- `map.title`: storefront reads it, admin has no field. Admin default lat/lng are empty, which shows an error until set. `lat`/`lng` aliases are dead.
- `locations.mapPosition`: admin offers `center`; storefront treats it as `left`. `title`/`subtitle`: read but not visibly rendered.
- `locations.locations` empty/invalid silently shows a built-in sample location, and no `mapImage` shows an Australia outline.
- `logo_carousel`: admin default slides have empty images (render as text placeholders); `total` also truncates manual slides; storefront ignores `src` as an image key.
- `button`: admin `linkTarget` (preview only) is not read; storefront reads `target`.
- `text_block`: rendered as HTML, not plain text.
