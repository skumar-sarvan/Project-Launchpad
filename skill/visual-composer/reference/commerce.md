# Group: Commerce

Both blocks load data from the shop API on the storefront. The admin stores only picked items and display settings. Shared field sets come from `utils/wpb-display-fields.util.ts`.

## products (Products)
- Fields: section title (with tag picker, default H2), `subtitle`, `source` (`manual`, `api_all`, `by_category`), `isClearance` (true loads promotions via `POST /api/v1/promotions/paginate`), `showCategorySidebar` (true makes the storefront render a category tree plus product grid), `products` (`product_picker`), `filterCategories` (`category_picker`), `maxProducts` (2 to 48), then display-mode, slider, product-card and section-layout fields.
- Defaults: title `'Featured Products'`, `source 'manual'`, `isClearance 'false'`, `showCategorySidebar 'false'`, `products '[]'`, `filterCategories '[]'`, `maxProducts '12'`, plus `WPB_PRODUCT_DISPLAY_DEFAULTS` (`displayMode 'auto'`, `sliderThreshold '4'`, `itemsPerView '4'`, `itemsPerPage '12'`, auto-scroll on at 4500 ms, `fullWidth 'true'`, `backgroundColor '#ffffff'`, show image, name, price, add to cart and wishlist all on).
- Picked product JSON (`WpbPickedProduct`): `id`, `name`, `imageUrl?`, `slug?`, `itemNumber?`, `shortDescription?`, `unitPrice?`, `thumbnailImageUrl?`, `isParent?`, `variationCount?`, `firstVariantSlug?`. Utils: `wpb-products.util.ts`, `wpb-products-block.util.ts`.
- Card fields: `cardStyle` (default, compact), `showImage`, `showName`, `showPrice`, `showAddToCart`, `showWishlist`.

## categories (Categories)
- Replaces the old `category_grid`, `category_list` and `product_category` types (migrated on load).
- Fields: `title`, `subtitle`, `source` (`manual`, `api_all`), `isClearance`, `categories` (`category_picker`), `maxCategories` (2 to 24, or 999 for all), display-mode, slider and category-card fields, section layout, button style.
- Category card fields: `cardStyle` (default, overlay, compact), `imageAspect` (square, landscape, portrait), `showImage`, `showTitle`, `showCount`, `showDescription`, `linkToCategory` (links to `/categories/{slug}`), `buttonLabel`, `textAlign`.
- Defaults: title `'Shop by Category'`, `displayMode 'grid'`, `itemsPerView '4'`, `maxCategories '8'`, `cardStyle 'default'`, `imageAspect 'square'`, `buttonLabel 'View'`, `textAlign 'center'`.
- Picked category JSON (`WpbPickedCategory`): `id`, `name`, `path?`, `slug?`, `imageUrl?`, `productCount?`, `description?`, `parentId?`, and category SEO fields. Utils: `wpb-categories.util.ts`, `wpb-categories-block.util.ts`.
