# ck-side-nav (SideNavModule)

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/side-nav/` — `ck-side-nav/ck-side-nav.component.*`, `side-nav-item/side-nav-item.component.*`, `model/nav-item.ts`, `model/nav-item.utils.ts`, `service/nav.service.ts`, `side-nav.module.ts`; `src/lib/service/viewport.service.ts`

## A. Overview

| | |
|---|---|
| **Selectors** | `ck-side-nav` (shell) and `app-side-nav-item` (one item; also usable alone, e.g. a top nav) |
| **Classes** | `CkSideNavComponent`, `SideNavItemComponent` |
| **Module** | `SideNavModule` (declares + exports both; imports `CommonModule` and `CkControlsModule`). **Not** part of `CkControlsModule` — import it separately |
| **Standalone** | No (`standalone: false`) |
| **Change detection** | `OnPush`, signal-based inputs/outputs (`input()`, `model()`, `output()`) |
| **Related** | `NavService` (`providedIn: 'root'`), `ViewportService` (`providedIn: 'root'`), `NavItem`, `iconTypeEnum`, `isNavItemActive`, `navItemMatchScore`, `isExternalRoute` |
| **Not a form control** | No `ControlValueAccessor` |

### Purpose

A collapsible sidebar that renders a tree of `NavItem`s: **rail** (icon-only with hover/focus flyouts) on desktop, **drawer** (off-canvas overlay with backdrop) on phone/tablet. Active route highlighting, accordion groups, description tips, external links, callbacks, icons from CSS classes / image URLs / HTML / SVG.

### When to use

- App navigation shells; also `app-side-nav-item` alone for hover-open top menus (`onHover`, `isTopNav`).

### When not to use

| Need | Use instead |
|---|---|
| Tabs / breadcrumbs | **Not supported** |
| Permission filtering | `NavItem.permission` is declared but **not read** by the components — use `canShow` |

---

## B. Installation and setup

```ts
import { CkControlsModule, SideNavModule } from '@ck-core/ck-controls';
import { RouterModule } from '@angular/router';

@NgModule({
  imports: [
    RouterModule,                     // the item uses the Router
    CkControlsModule.forRoot({ /* CkControlsConfig */ } as any),
    SideNavModule,
  ],
})
export class ShellModule {}
```

(`CkControlsModule.forRoot` once in the root module; in feature modules import `CkControlsModule` and `SideNavModule`.)

Requirements: Bootstrap Icons CSS (`bi-list`, `bi-x-lg`, `bi-chevron-left/right`) for the built-in toggle and arrows, and an Angular `Router` (the item injects it, and `NavService` listens to router events).

```scss
@use '@ck-core/ck-controls/src/lib/styles/ck-theme.scss' as *;
```

```ts
// nav model
import { NavItem, iconTypeEnum } from '@ck-core/ck-controls';

navItems: NavItem[] = [
  { index: 0, displayName: 'Dashboard', iconName: 'bi bi-speedometer2', route: '/dashboard' },
  { index: 1, displayName: 'Products', iconName: 'bi bi-box', description: 'Catalogue and stock',
    children: [
      { index: 0, displayName: 'List', iconName: '', route: '/products' },
      { index: 1, displayName: 'Settings', iconName: '', route: '/products/settings' },
    ] },
];
```

---

## C. Inputs

### `ck-side-nav`

| Input | Type | Default | Notes |
|---|---|---|---|
| `items` | `readonly NavItem[]` | **required** | Top-level items |
| `collapsed` | `boolean` (two-way `model`) | `false` | Rail: `true` = icon-only. Drawer: `true` = closed. Use `[(collapsed)]` |
| `layout` | `'auto' \| 'rail' \| 'drawer'` | `'auto'` | `auto` → drawer when `ViewportService.isHandset()` (< 992px), else rail |
| `ariaLabel` | `string` | `'Main navigation'` | Host `aria-label` (`role="navigation"`) |
| `showToggle` | `boolean` | `true` | Built-in collapse / menu button (`booleanAttribute`) |
| `closeOnNavigate` | `boolean` | `true` | Drawer closes after a leaf is chosen (`booleanAttribute`) |

Content projection: `[ckSideNavHeader]` (above the items) and `[ckSideNavFooter]` (below).

When the layout flips between rail and drawer the component resets `collapsed`: entering drawer → `true` (closed); entering rail → `false` (expanded).

### `app-side-nav-item`

| Input | Type | Default | Notes |
|---|---|---|---|
| `item` | `NavItem` | **required** | |
| `parent` | `NavItem \| null` | `null` | Set automatically for nested items |
| `siblings` | `readonly NavItem[]` | `[]` | Pass the top-level array so opening one group closes the others and the most specific active match wins |
| `depth` | `number` | `0` | Nesting level; set automatically |
| `collapsed` | `boolean` | `false` | Icon rail mode (only top-level, depth 0, becomes a flyout) |
| `onHover` | `boolean` | `false` | Open submenus on hover instead of click |
| `isTopNav` | `boolean` | `false` | Close open submenu on outside click (horizontal nav) |

### `NavItem`

| Field | Type | Notes |
|---|---|---|
| `displayName` | `string` | Label |
| `iconName` | `string` | Meaning depends on `iconType`; empty = no icon |
| `iconType` | `iconTypeEnum` | `icon` (CSS classes, default), `url` (image URL; `.svg` is fetched, cached and inlined to inherit `currentColor`), `html` (sanitised HTML; `<svg>` is stripped), `svg` (raw SVG markup via `ckInlineSvg`) |
| `description` | `string` | Tip text. Collapsed rail: shown with the name in the flyout. Expanded: shown alone on hover (fine pointers only) |
| `tooltip` | `string` | Fallback for `description` |
| `route` | `string \| any[]` | `'/products?type=a'`, `['/products', id]`, an absolute URL (opens in `target`, default `_blank`), or `'#'`/empty → emit `select` |
| `target` | `'_self' \| '_blank'` | For absolute URLs |
| `childRoute` | `string[]` | Extra routes that also mark the item active |
| `children` | `NavItem[]` | Sub items (nested to any depth) |
| `hasChildren` | `boolean` | **Deprecated**; derived from `children` (`false` forces leaf behaviour) |
| `callback` | `() => void` | Runs *instead of* navigating |
| `disabled` | `boolean` | Disables the button |
| `comingSoon` | `boolean` | Adds a "Coming soon" badge |
| `canShow` | `() => boolean` | Evaluated when bound; `false` hides the item |
| `permission` | `string` | Declared; **not used** |
| `index` | `number` | Required in the type; used as the track key |
| `expanded`, `active` | `boolean` | UI state managed by the component |
| `onHover` | `boolean` | **Deprecated**; use the input on `app-side-nav-item` |

---

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `ck-side-nav` → `select` | `NavItem` | A leaf with route `'#'` / empty was activated (bubbles from nested items) |
| `ck-side-nav` → `collapsedChange` | `boolean` | Two-way `model` change (toggle, backdrop click, auto close, layout switch) |
| `app-side-nav-item` → `select` | `NavItem` | Same, from one item |

Navigation itself is done with `Router.navigateByUrl` / `Router.navigate` (arrays) or `window.open` (absolute URLs); there is no "navigated" output — use `Router` events or `NavService.currentUrl`.

---

## E. Validation and patterns

Not applicable (no form control).

**Active matching** (`isNavItemActive`): a route matches when its path equals the URL path or is a path prefix; a route with a query (`/products?type=a`) matches only when those parameters are present. The most specific match among siblings wins (e.g. on `/forms/settings`, "Settings" beats "List" at `/forms`). An item is active if it, any of its `childRoute`s, or any descendant matches. `'#'`, empty and external routes never match.

---

## F. Examples

### 1. App shell

```ts
export class AppComponent {
  collapsed = false;
  navItems: NavItem[] = [ /* see above */ ];
  onNavSelect(item: NavItem) { console.log('selected', item.displayName); }
}
```

```html
<ck-side-nav [items]="navItems" [(collapsed)]="collapsed" layout="auto" (select)="onNavSelect($event)">
  <div ckSideNavHeader><img src="assets/logo.svg" alt="Logo" height="32" /></div>
  <div ckSideNavFooter>v1.0.0</div>
</ck-side-nav>
<main class="content"><router-outlet></router-outlet></main>
```

### 2. Icons of every type

```ts
navItems: NavItem[] = [
  { index: 0, displayName: 'CSS icon', iconName: 'bi bi-house', route: '/' },
  { index: 1, displayName: 'Image', iconName: '/assets/icons/orders.svg', iconType: iconTypeEnum.url, route: '/orders' },
  { index: 2, displayName: 'Inline SVG', iconName: '<svg viewBox="0 0 24 24"><path d="M3 3h18v18H3z"/></svg>', iconType: iconTypeEnum.svg, route: '/x' },
];
```

### 3. Callback, external link, coming soon, conditional

```ts
{ index: 5, displayName: 'Sign out', iconName: 'bi bi-box-arrow-right', callback: () => this.auth.logout() },
{ index: 6, displayName: 'Docs', iconName: 'bi bi-book', route: 'https://docs.example.com', target: '_blank' },
{ index: 7, displayName: 'Reports', iconName: 'bi bi-graph-up', comingSoon: true, disabled: true },
{ index: 8, displayName: 'Admin', iconName: 'bi bi-shield', route: '/admin', canShow: () => this.user.isAdmin },
```

### 4. Force a layout

```html
<ck-side-nav [items]="navItems" layout="rail" [showToggle]="false" [(collapsed)]="collapsed"></ck-side-nav>
<ck-side-nav [items]="navItems" layout="drawer" ariaLabel="Site menu"></ck-side-nav>
```

### 5. Top nav with hover submenus

```html
<nav class="topbar">
  @for (item of navItems; track item.index) {
    <app-side-nav-item [item]="item" [siblings]="navItems" [onHover]="true" [isTopNav]="true"></app-side-nav-item>
  }
</nav>
```

### 6. Open / close the drawer from your header

Bind `[(collapsed)]` to a field and toggle it from your own button; in drawer mode `collapsed = true` is closed.

---

## G. Styling

Theme variables (set on the `ck-side-nav` host, a parent or `:root`):

| Shell | Item |
|---|---|
| `--ck-side-nav-width` (`260px`), `--ck-side-nav-collapsed-width` (`72px`), `--ck-side-nav-drawer-width` (`min(260px, 86vw)`) | `--ck-nav-color` (`rgb(255 255 255 / .86)`), `--ck-nav-color-strong` (`#fff`) |
| `--ck-side-nav-bg` (`linear-gradient(180deg,#121417,#0f2747)`) | `--ck-nav-active-bg` (`#0f5fc8`), `--ck-nav-active-color` (`#fff`), `--ck-nav-child-active-bg` |
| `--ck-side-nav-radius` (`16px`), `--ck-side-nav-padding` (`16px 12px`), `--ck-side-nav-gap` (`4px`) | `--ck-nav-hover-bg`, `--ck-nav-focus` (`#8fb8ff`) |
| `--ck-side-nav-z` (`1040`), `--ck-side-nav-backdrop` (`rgb(0 0 0 / .45)`) | `--ck-nav-item-height` (`44px`), `--ck-nav-child-height` (`44px`), `--ck-nav-radius` (`10px`) |
| `--ck-side-nav-toggle-bg` (`#fff`), `--ck-side-nav-toggle-color` (`#111`), `--ck-side-nav-toggle-size` (`44px`) | `--ck-nav-font-size` (`0.9375rem`), `--ck-nav-icon-size` (`18px`), `--ck-nav-gap` (`14px`), `--ck-nav-padding-x` (`14px`), `--ck-nav-indent`, `--ck-nav-guide`, `--ck-nav-guide-active`, `--ck-nav-guide-x` |
| | `--ck-nav-flyout-bg` (`#14233b`), `--ck-nav-flyout-shadow`, `--ck-nav-flyout-width` (`220px`), `--ck-nav-speed` (`240ms`), `--ck-nav-ease` |

Public class hooks: host `ck-side-nav` (`is-collapsed`, `is-drawer`, `is-drawer-open`, `is-rail`), item host `menu-list-wrap` (`menuActive`, `menuExpanded`, `hoverEffect`, `is-collapsed`, `is-hidden`), `.menu-list-item`, `.menu-icon`, `.menu-item`, `.menu-arrow`, `.submenu-wrap`, `.nav-flyout`.

Accessibility: `role="navigation"` + `aria-label`; the toggle has `aria-label`, `aria-expanded`, `aria-controls="ck-side-nav-panel"`; items expose `aria-current="page"`, `aria-expanded` (groups) and `aria-label` in rail mode; Escape closes a flyout and returns focus to its trigger; focus and hover both open flyouts; the drawer panel is `aria-hidden` while closed; submenu reveal respects `prefers-reduced-motion`.

---

## H. Technical behaviour

- **NavService** (root singleton): tracks `currentUrl` / `url()` — it updates on `NavigationStart` (so the highlight moves immediately) and is restored on cancel/error; `setExpanded()` implements the accordion and bumps `revision` for OnPush items; `appDrawer` (a `NavDrawer` with `open()`/`close()`) lets you plug an external drawer — `closeNav()` is called after each in-app navigation.
- **ViewportService** (root singleton, signals): `isHandset` (< 992px) decides the drawer; it listens to `resize`, `visualViewport` and pointer media queries and never touches `window` on the server.
- **Flyouts** use the native Popover API (`popover="manual"` with `showPopover()` when available) so they are never clipped by the sidebar's overflow; position is clamped inside the viewport and long lists scroll.
- Hover listeners run outside the Angular zone and re-enter only for items that react to hover.
- The current page's item is scrolled into view inside the sidebar (never the page), after submenu transitions finish.
- Active route sets `item.active`, and opens the containing group automatically.
- `NavItem` objects are mutated (`expanded`, `active`); pass stable objects.

---

## I. Troubleshooting and testing

| Symptom | Likely cause | Fix |
|---|---|---|
| `'ck-side-nav' is not a known element` | `SideNavModule` not imported | Import `SideNavModule` (not part of `CkControlsModule`) |
| No icons in toggle/arrows | Bootstrap Icons CSS missing | Add `bootstrap-icons.css` |
| Nothing is highlighted | Item `route` doesn't match the router URL | Use the same path (query params must match) or add `childRoute` |
| Two items look active | Siblings not passed to `app-side-nav-item` (standalone use) | `[siblings]="navItems"` (the shell does it for you) |
| Drawer won't open on desktop | `layout="auto"` → rail at ≥ 992px | `layout="drawer"` |
| `permission` ignored | Unused field | Use `canShow` |
| Flyout shows twice with a native tooltip | `title`/`ngbTooltip` added on the same item | Use `description` only |
| Drawer stays open after clicking | `closeOnNavigate` false | Leave it `true` |

### Suggested tests

1. Navigating to `/products/settings` marks "Settings" active (not "List") and expands "Products".
2. `layout="drawer"`: toggle opens/closes; clicking a leaf closes it.
3. `callback` runs and no navigation happens; `route: '#'` emits `select`.
4. `canShow: () => false` hides the item.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
