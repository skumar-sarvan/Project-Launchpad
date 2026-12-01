# Group: Media

## video (Video Player)
- Fields: `url` (YouTube, Vimeo, Twitch, Dailymotion or MP4), `title`. Storefront also reads `poster`.
- Defaults: a sample YouTube URL, `title 'Video'`. Storefront uses `app-video-player`.

## map (Google Maps)
- Fields: `address` (textarea), `latitude`, `longitude`, `pinIcon` (media), `comingSoon` (true/false), `showAddressOnClick` (true/false), `zoom` (8, 10, 12, 14, 16, 18), `height` (px), `mapType` (roadmap, satellite, hybrid, terrain).
- Defaults: empty address and coordinates, `comingSoon 'false'`, `showAddressOnClick 'true'`, `zoom '14'`, `height '420'`, `mapType 'roadmap'`.
- Util: `wpb-google-map.util.ts` (`migrateGoogleMapData`, parse helpers for coordinate, zoom, height). Storefront loader: `cms/utils/google-maps-loader.ts`.

## social_icons (Social Icons)
- Fields: `icons` (comma-separated names). Default `'Twitter, Facebook, LinkedIn, Instagram'`.

## locations (Locations)
- Fields: `mapImage` (media), `pinIcon` (media), `mapPosition` (center, left, right), `locations` (type `location_picker`), `accentColor`.
- Defaults: `mapPosition 'left'`, `accentColor '#2f80ed'`, `locations` = JSON array, `defaultOpenId` = first location id.
- Location item JSON: `id`, `name`, `state` (one of NSW, QLD, SA, TAS, VIC, WA, ACT, NT), address lines, `poBox`, `phone`, `email`, `tradingHours`, `pinX` and `pinY` (0 to 100 percent on the map image), `side` (left or right), `pinIcon?`, `comingSoon`, `defaultOpen`.
- Util: `wpb-locations.util.ts` has validation (`validateLocationItem`, phone and email checks) and `resolveDefaultOpenId`.

## banner_slider (Banner Slider)
- Fields: `slides` (type `banner_slide_list`), `height` (320, 420, 520, 640, 720), `overlayOpacity` (0, 0.2, 0.35, 0.5, 0.65), `showArrows`, `showDots`, `loop`, `autoplay`, `autoplayIntervalMs` (3000 to 9000), `pauseOnHover`, shared button-style fields, `emptyMessage`.
- Slide JSON: `id`, `imageUrl`, `title`, `description`, `buttonText`, `buttonUrl`, `contentAlign` (left, center, right), `contentVertical` (top, middle, bottom).
- Defaults: height `420`, overlay `0.35`, arrows and dots on, loop on, autoplay off, interval `5000`.

## logo_carousel (Logo / Image Carousel) — module pack
- Manifest: group `Media`, `wideFieldTypes ['logo_slide_list']`, always shows the compact feed chip in the canvas (the real carousel is a storefront theme component).
- Fields: section title (with tag picker), `source` (manual, api), `slides` (`logo_slide_list`), `total` (6 to 32, brands loaded from the API).
- Slide JSON: `id`, `imageUrl`, `alt`, `linkUrl`, `openInNewTab`.
- Hidden defaults (storefront reads them): `preset` (`default` or `logo_strip`), `maxLogos 24`, `itemsPerView 5`, `itemsPerViewMobile 2`, `scrollStep 1`, `transitionDurationMs 450`, `animationType` (slide or fade), arrows, pagination, loop, autoplay (`4500` ms), `pauseOnHover`, `imageHeight 80`, `objectFit` (contain or cover), `grayscale`, `grayscaleHover`, `gap 24`, `backgroundColor`, `emptyMessage`.
- `logo_strip` preset values: 6 per view, 3 on mobile, autoplay 3500 ms, grayscale with hover colour, image height 64, gap 32, no arrows or dots.
- Storefront files: `cms/elements/logo-carousel/`, `themes/storefront/logo-carousel/`, `cms-modules/logo-carousel/storefront.module.ts`.
