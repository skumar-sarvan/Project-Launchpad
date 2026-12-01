# Group: Components

Richer blocks. Module packs (registered in `cms-modules/registry.ts`) are marked "module pack".

## icon_box (Feature Boxes)
- Type key kept as `icon_box` for back-compat. Storefront alias: `feature_boxes`.
- Fields: section title (tag picker), `titleHighlight`, `subtitle`, `items` (`feature_box_list`), `columns` (2 to 6), `equalHeight`, `showIcon`, `iconSize` (32 to 64), `textAlign`, `cardStyle` (plain, bordered, elevated), `accentColor`, `backgroundColor`, `emptyMessage`.
- Defaults: title `'Why Choose Us'`, `titleHighlight 'Us'`, `columns '4'`, `iconSize '48'`, `textAlign 'center'`, `cardStyle 'plain'`, `accentColor '#e11d48'`.
- Item JSON: `id`, `iconUrl?`, `iconEmoji?`, `title`, `text`, `textTag?`, `linkUrl?`. Util: `wpb-feature-boxes.util.ts` (`migrateIconBoxData`).

## icon_text (Icon Text)
- Fields: `items` (`feature_box_list`), `columns` (2 to 6), `textTag` (h1 to h6, p, div, span). Defaults: `columns '5'`, `textTag 'span'`. Same item shape as Feature Boxes.

## feature_slider (Feature Slider)
- Fields: section title, `description`, `buttonText`, `buttonUrl`, button style, `introLayout` (titleLeft, titleTop, none), `slides` (`feature_slide_list`), `titleTag`, `showImages`, `animation` (`FEATURE_SLIDER_ANIMATIONS`), `showCounter`, `showArrows`, `loop`, `autoplay`, `autoplayIntervalMs`, `pauseOnHover`, `accentColor`, `backgroundColor`, `emptyMessage`.
- Defaults: title `'The Difference'`, `introLayout 'titleLeft'`, `titleTag 'h3'`, `animation 'leftToRight'`, `autoplay 'false'`, interval `5000`, `accentColor '#0f172a'`.
- Slide JSON: `id`, `iconUrl?`, `iconEmoji?`, `title`, `subtitle`, an image field, `linkUrl?`. Util: `wpb-feature-slider.util.ts` (`migrateFeatureSliderElementsInState` runs on save).

## testimonials (Testimonials)
- Replaces the single `testimonial` type (migrated).
- Visible fields: section title, `subtitle`, `source` (manual, api), `items` (`testimonial_list`), `total` (1 to 12, from API).
- Hidden defaults the storefront reads: `sectionLayout 'titleLeft'`, `cardLayout 'quoteThenAuthor'`, `theme 'dark'` (dark, light or brand), `displayMode 'slider'`, `itemsPerView '2'`, arrows, pagination, loop, `autoScroll`, `showImage`, `showRole`, `showQuoteIcon`, `enableExpand 'true'`, `collapsedLines '4'`, `backgroundColor`, `emptyMessage`.
- Item JSON: `id`, `quote` (stored as HTML), `author`, `role`, `imageUrl`.
- Storefront: `testimonials` host, plus `testimonials_feed` data host that outputs a theme component. Field map in `themes/storefront/testimonials/testimonials.options.ts`.

## projects_feed (Projects)
- Fields: section title, `subtitle`, `source` (api or manual), `total` (1 to 12), `items` (`project_picker`), `showArrows`, `viewProjectLabel`, button style, `emptyMessage`.
- Defaults: title `'Past Projects'`, `source 'api'`, `total '5'`, `items '[]'`.
- Picked project JSON: `id`, `name`, `summary`, `imageUrl`, `url` (built with `projectUrlFromSlug`), plus optional `slug`, `excerpt`, `featuredImage`, `images`, `products`, `bodyJson`. Utils: `wpb-projects.util.ts`, `wpb-projects-feed.util.ts`.
- Storefront also has a single `project` element (parser reads `images` and `products` JSON, then renders through the theme). Util: `wpb-project.util.ts`.

## cta_box (Call to Action)
- Fields: `title`, `text` (textarea), `btn_text`, `btn_url`. Defaults: `'Ready to Start?'`, `'Get in touch today.'`, `'Contact Us'`, `'/contact/'`.

## progress_bar (Progress Bar)
- Fields: `label`, `value` (0 to 100), `color`. Defaults: `'Skill'`, `'75'`, `'#0558A9'`.

## accordion (Accordion)
- Fields: `items` (`accordion`), `allowMultiple`, `style` (default, bordered, flush), `icon` (chevron, plus).
- Item JSON: `id`, `title`, `content`, `openByDefault`. Util: `wpb-accordion.util.ts` (migrates old `title1`/`body1` keys).

## global_section (Global Section)
- Name-only stub (`name`). Not a real reusable block library yet. Flagged `isGlobal`.

## milestone (Milestone) — module pack
- Replaces `counter` (migrated). Manifest group `Components`, feed chip in the canvas.
- Fields: `number`, `prefix`, `suffix`, `label` (textarea), `durationMs` (800 to 2200), `theme` (dark, light), `accentColor`, `animateOnScroll`.
- Defaults: `number '23'`, `suffix '+'`, `label 'Years Established'`, `durationMs '1400'`, `theme 'dark'`, `accentColor '#e31c23'`.
- Util: `wpb-milestone.util.ts` (number parsing, fraction digits, formatting). Provides `milestonePreviewInputs` for a live preview.

## team (Team) — module pack
- Wide field `team_member_list`. Fields: section title, `items`, `theme` (light, dark), `showRole`, `imageSize` (px).
- Defaults: `theme 'light'`, `showRole 'true'`, `imageSize '200'`, `emptyMessage`. Member JSON: `id`, `quote`, `name`, `role`, `imageUrl`. Util: `wpb-team.util.ts`.

## delivery_charges (Delivery Charges) — module pack
- Wide field `delivery_charge_list`. Fields: `states` (JSON), `columns` (1 to 4), `theme` (light, dark).
- State JSON: `id`, `title`, `extraText?`, `rows[]` of `{ id, area, charge }`. Util: `wpb-delivery-charges.util.ts`.

## faq (FAQ) — module pack
- Wide field `faq_list`. Fields: `items`, `showNumbers`, `allowMultiple`, `toggleIcon` (media). Items share the accordion shape (`id`, `title`, `content`, `openByDefault`). Util: `wpb-faq.util.ts`.

## flipbook (PDF Flipbook) — module pack
- Fields: `pdfUrl` (media, `mediaMode 'document'`), `height` (px), `spread` (double, single), `enableSound`, `soundUrl`, `showControls`.
- Defaults: `height '640'`, `spread 'double'`, `enableSound 'true'`, `showControls 'true'`. Storefront loader: `cms/utils/pdf-flipbook.loader.ts`.

## form (Form) — module pack
- Field: `formId` (`form_picker`, a published form). Stored: `formId`, `formSlug`, `formTitle`, `formSnapshot`, `formDefinitionUrl`, `emptyMessage`.
- Storefront: `cms/elements/form/` plus `cms-modules/form/storefront.module.ts`. Form models in `cms/models/cms-form.models.ts` (with conditional-logic helper `cms-form-conditional.ts`).
