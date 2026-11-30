# CoreKit services and tokens

> Package: `@ck-core/ck-controls@22.3.3` · Everything below is taken from source under `src/lib` and is exported from `src/public-api.ts`.  
> Back to [Wiki home](./wiki.md) · [Conventions](./conventions.md) · [Control pages](./controls/ck-input.md)

| Service / token | Source | Provided |
|---|---|---|
| [`ViewportService`](#viewportservice) | `service/viewport.service.ts` | `root` |
| [`CkDialogService`](#ckdialogservice) | `dialogs/dialog.service.ts` | `root` (also listed in `CkControlsModule` providers) |
| [`ToastService`](#toastservice) | `controls/toast-global/toast.service.ts` | `root` |
| [`NavService`](#navservice) | `side-nav/service/nav.service.ts` | `root` |
| [`TagsService`](#tagsservice) | `service/tags.service.ts` | `root` |
| [`ENVIRONMENT` token](#environment-token) | `environment/environment.token.ts` | via `CkControlsModule.forRoot(...)` |

---

## ViewportService

Shared breakpoint helper built on signals. Breakpoints come from `CK_BREAKPOINT` (`service/ck-breakpoints.ts`): `mobile` 576, `tablet` 768, `desktop` 992, `wide` 1200 (px). `CK_MEDIA` exports matching media-query strings (`mobile`, `tablet`, `desktop`, `handset`, `canHover`, `coarsePointer`).

| Signal | Meaning |
|---|---|
| `size` | `'mobile' \| 'tablet' \| 'desktop'` |
| `width` | Current width in px (`visualViewport.width` when available, else `innerWidth`) |
| `isMobile` | `< 768` |
| `isTablet` | `768 – 991` |
| `isDesktop` | `≥ 992` |
| `isHandset` | `< 992` (phone + tablet) |
| `isCoarsePointer` | `(pointer: coarse)` |
| `canHover` | `(hover: hover) and (pointer: fine)` |

It listens to `window` and `visualViewport` `resize`, and to the pointer/hover media queries (listeners are never removed — it is a root singleton). In a non-browser environment (`window` undefined) it keeps defaults (`desktop`, not handset, `canHover: true`).

```ts
import { ViewportService } from '@ck-core/ck-controls';

export class ShellComponent {
  private readonly viewport = inject(ViewportService);
  readonly compact = computed(() => this.viewport.isHandset());
}
```

Used by [ck-side-nav](./controls/ck-side-nav.md) (`layout="auto"`) and the side-nav items (hover tips).

---

## CkDialogService

Thin wrapper over `NgbModal` that opens CoreKit-styled dialogs. All methods return an `NgbModalRef` (except the `*Async` ones, which return `Promise<boolean>`). Dialogs use `backdrop: 'static'`, `centered: true`.

The default title is `ENVIRONMENT.projectName`, else `document.title`, else `'App'` (the token is optional here).

| Method | Signature (defaults) | Notes |
|---|---|---|
| `confirm` | `(message, yesFn?, noFn?, title = default, buttonName = 'Confirm', closeButtonName = 'Cancel')` | Small confirm dialog. `yesFn` on close, `noFn` on dismiss. |
| `confirmAsync` | `(message, options?: CkConfirmDialogOptions)` | Resolves `true` on confirm, `false` on dismiss. |
| `delete` | `(message, yesFn?, noFn?, title = 'Delete', buttonName = 'Delete', closeButtonName = 'Cancel')` | Delete-styled dialog. |
| `deleteAsync` | `(message, options?)` | Promise variant. |
| `beforeUnload` | `(message, yesFn?: (res: string) => void, noFn?, title = 'Discard Changes?', buttonName = 'Discard', closeButtonName = 'Cancel')` | `keyboard: false` (Esc does not close). |
| `beforeUnloadAsync` | `(message, options?)` | Runs `options.yesFn` / `noFn`; resolves boolean. |
| `open` | `(content, options: NgbModalOptions = {})` | Generic modal; defaults `centered`, `scrollable`, `keyboard`, `backdrop: 'static'` (overridable). |
| `info` | `(message, title = default, callback?, autoclose = false, autoCloseMs = 3000)` | Info alert. |
| `success` | `(message, title = 'Success', callback?, autoclose = false, autoCloseMs = 3000)` | Success alert. |
| `error` | `(message: unknown, title = 'Error', callback?, autoClose = false, autoCloseMs = 3000)` | Message passes through `ckFormatErrorMessage` (accepts strings or HttpError-like objects; a server title overrides `title`). |
| `warn` | `(message, title = 'Warning', callback?)` | Warning alert (no auto-close). |
| `dismissAll` | `(reason?)` | Dismisses every open dialog. |

Options types: `CkConfirmDialogOptions { title?, buttonName?, closeButtonName?, yesFn?, noFn? }`, `CkAlertDialogOptions { title?, callback?, autoClose?, autoCloseMs? }`, plus `CkDialogVariant`, `CkDialogTone`.

For alerts the `callback` runs when the dialog closes or is dismissed.

```ts
if (await this.dialogs.deleteAsync('Delete this product?', { title: 'Delete product' })) {
  this.api.delete(id).subscribe();
}

this.dialogs.success('Saved', 'Success', null, true, 2000);   // auto-closes after 2 s
this.dialogs.error(httpError);                                   // formats the server error
```

Dialog component pages: [ck-dialog](./controls/ck-dialog.md), [ck-confirm-dialog](./controls/ck-confirm-dialog.md), [ck-delete-dialog](./controls/ck-delete-dialog.md), [ck-before-unload-dialog](./controls/ck-before-unload-dialog.md).

---

## ToastService

Signal-backed toast store; the visible stack is rendered by the `ck-toasts` component (see [ck-toasts](./controls/ck-toasts.md)) — the service only holds state.

| Member | Description |
|---|---|
| `toasts` | Readonly signal of active `CkToast[]` (`toasts()` in templates). |
| `toastList` | `@deprecated` getter returning the array. |
| `show(textOrTpl, options?)` | Adds a toast; default `classname: 'Info'`. Returns the `CkToast` (`id` auto-increment). |
| `info(str, delay?)`, `success(str, delay?)`, `warn(str, delay?)` | Shortcuts for class `'Info'` / `'Success'` / `'Warning'`. |
| `error(message: unknown)` | Class `'Error'`; text via `ckFormatErrorMessage`. May contain HTML (e.g. `<li>` lists) — only pass trusted content. |
| `customToast(str, classname, imageUrl?, delay?)` | Custom class / image. |
| `delete(str, undoHandler?, onComplete?, icon?, delay = 5000)` | Class `'Delete'` toast with Undo: Undo runs `undoHandler`, removes the toast and **skips** `onComplete`; auto-hide/close runs `onComplete`. |
| `undo(toast)` | Invokes the toast's `undoHandler`. |
| `remove(toast)` / `clear()` | Remove one / all. |

`CkToastOptions`: `classname`, `delay`, `imageUrl`, `icon`, `undoHandler`, `onComplete`. `textOrTpl` may be a string or `TemplateRef`.

```ts
this.toast.success('Saved');
this.toast.show('Archived', { classname: 'Info', delay: 4000 });
this.toast.delete('Item removed', () => this.restore(id), () => this.api.hardDelete(id).subscribe());
```

`ck-upload` uses it when `errorDisplay` is `'toast'` or `'both'` (`classname: 'Error'`).

---

## NavService

Router-aware state for the side nav ([ck-side-nav](./controls/ck-side-nav.md), which also documents `app-side-nav-item`).

| Member | Description |
|---|---|
| `currentUrl` | `BehaviorSubject<string>` of the current router URL (path + query). |
| `url` | Signal view of `currentUrl`. |
| `revision` | Readonly signal bumped on every expand/collapse (OnPush items re-read `NavItem.expanded`). |
| `appDrawer` | Optional `NavDrawer` (`{ open(); close() }`, e.g. a `MatSidenav`); set it to let `openNav()` / `closeNav()` drive an external drawer. |
| `setExpanded(item, expanded, siblings = [])` | Expands/collapses an item; expanding closes open siblings (accordion). |
| `openNav()` / `closeNav()` | Call `appDrawer.open()` / `.close()` if set (no-op otherwise). `closeNav()` is called after in-app navigation by items. |
| `collapseAll`, `markAllasInactive` | `@deprecated` EventEmitters — not used. |

Behaviour: the URL is updated on `NavigationStart` (so highlight moves immediately) and `NavigationEnd` (uses `urlAfterRedirects`); on `NavigationCancel`/`NavigationError` it resets to `router.url`.

```ts
nav = inject(NavService);
ngOnInit() { this.nav.appDrawer = this.sidenav; }   // optional external drawer
```

---

## TagsService

Small HTTP helper for loading/saving tags. In this library it is injected by `ck-multi-input` ([ck-multi-input](./controls/ck-multi-input.md)). URLs are built once in the constructor.

| Method | Request |
|---|---|
| `GetTags(type)` | `GET {queryBase}/tags?type={type}` |
| `SaveTags(tagType, data)` | `POST {commandBase}/tags/{tagType}` with `data` |

Base URL resolution: `queryBase = config.queryUrl || config.apiUrl`, `commandBase = config.commandUrl || config.apiUrl`, where `config` is `TAGS_CONFIG` if provided, otherwise `ENVIRONMENT`. With no base the path is just `tags`.

Transport priority:

1. `TAGS_HTTP` provider (any object with `get`/`post`) — used as is.
2. An injector-registered class named `HttpHelper` (found by name via injector internals) — used as is.
3. Angular `HttpClient` with headers from `getHeaders()`:
   - `config.apiAuthentication` header/key;
   - from `localStorage` (`ck_auth_data` or `user`, JSON): `Authorization: Bearer <token>` and `x-tenant-id` (`moreInfo.tenantId`).

If neither a custom http nor `HttpClient` exists, the methods throw `Error('HttpClient or HttpHelper not available')`.

Tokens (both `InjectionToken<any>`): `TAGS_CONFIG` (replaces `ENVIRONMENT` as the config source), `TAGS_HTTP` (custom http client).

```ts
providers: [
  { provide: TAGS_CONFIG, useValue: { queryUrl: 'https://api.example.com/query', commandUrl: 'https://api.example.com/command' } },
  { provide: TAGS_HTTP, useExisting: HttpHelper },
]
```

> The `HttpHelper` lookup and the `localStorage` auth keys are implementation details of the library — prefer `TAGS_HTTP` for explicit control.

---

## ENVIRONMENT token

```ts
export const ENVIRONMENT: InjectionToken<any> = new InjectionToken('ENVIRONMENT');
```

Injection token for the application's environment object. It is **provided by `CkControlsModule.forRoot(config)`** with the `CkControlsConfig` you pass; nothing provides it otherwise.

```ts
interface CkControlsConfig {
  apiUrl: string;
  defaultImage: { profile: string; default: string };
  projectName: string;
  apiAuthentication: { header: string; key: String };
}
```

```ts
@NgModule({
  imports: [
    CkControlsModule.forRoot({
      apiUrl: environment.apiUrl,
      defaultImage: { profile: '', default: '' },
      projectName: 'MyApp',
      apiAuthentication: { header: 'Authorization', key: '' },
    }),
  ],
})
export class AppModule {}
```

Consumers in this library:

| Consumer | Use |
|---|---|
| `StorageService` (default `ck-upload` request) | Requires the token: `apiUrl` + `storage/`, and `apiAuthentication` header (`@Inject(ENVIRONMENT)`, not optional). |
| `CkDialogService` | Optional — `projectName` is the default dialog title. |
| `TagsService` | Optional — fallback config when `TAGS_CONFIG` is absent. |

Without `forRoot`, injecting `StorageService` fails (no provider for `ENVIRONMENT`) — provide a `CK_UPLOAD_CONFIG.uploadHandler` and avoid the default path, or provide the token yourself:

```ts
providers: [{ provide: ENVIRONMENT, useValue: { apiUrl: '/api', projectName: 'MyApp', apiAuthentication: { header: 'Authorization', key: '' }, defaultImage: { profile: '', default: '' } } }]
```

---

## Other exported tokens used by the controls (reference)

| Token | Purpose | Page |
|---|---|---|
| `CK_VALIDATION_CONFIG` / `provideCkValidationConfig()` | Default length/range constraints and message templates | [ck-input](./controls/ck-input.md#e-validation-and-patterns) |
| `CK_UPLOAD_CONFIG` | App-wide upload wiring | [ck-upload](./controls/ck-upload.md#b-installation-and-setup) |
| `CK_DATE_TIME_CONFIG` / `provideCkDateTimeConfig()` | Default timezone | [ck-date-range](./controls/ck-date-range.md#b-installation-and-setup) |
