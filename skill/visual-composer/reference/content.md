# Group: Content

Basic text and media blocks. Core blocks (defined in the admin's `CORE_EL_DEFS`, registered in the storefront's `CORE_CMS_ELEMENT_REGISTRY`). Every value is a string.

## raw_html (Raw HTML)
- Fields: `code` (type `code`).
- Defaults: `code = '<h2>Your heading</h2>\n<p>Your content here.</p>'`.
- Storefront: sanitised HTML. Unsafe markup is stripped on both sides.

## text_block (Text Block)
- Fields: `text` (textarea). Defaults: `text = 'Add your text content here.'`.
- Storefront: plain text. Old data may use `blocks` instead of `text`.

## heading (Custom Heading)
- Fields: `text`, `tag` (h1 to h6), `align` (left, center, right), `color`.
- Defaults: `text 'Your Heading'`, `tag 'h2'`, `align 'left'`, `color ''`.

## button (Button)
- Fields: `label`, `url`, `target` (`_self`, `_blank`), `style` (primary, secondary, custom), `buttonColor`, `buttonClass`, `size` (small, medium, large).
- Defaults: `label 'Click Here'`, `url '#'`, `target '_self'`, `style 'primary'`, `size 'medium'`.
- Storefront also accepts `buttonClasses`. `utils/wpb-button.util.ts` has `migrateButtonElementsInState`, run before saving.

## image (Single Image)
- Fields: `src` (media), `alt`, `size` (thumbnail, medium, large, full), `align` (left, center, right).
- Defaults: `src ''`, `alt 'Image'`, `size 'full'`, `align 'center'`.
- Empty `src` shows a "No image selected" placeholder in the canvas.
