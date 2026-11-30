# ck-toasts (+ ToastService)

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/controls/toast-global/toasts-container.component.{ts,html,scss}`, `toast.service.ts`; `src/lib/service/ck-error-message.ts`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-toasts` |
| **Class** | `ToastsContainerComponent` (declared + exported by `CkControlsModule`) |
| **Service** | `ToastService` (`providedIn: 'root'`) |
| **Standalone** | No |
| **Change detection** | `OnPush` (reads the `toasts()` signal) |
| **Built on** | `ngb-toast` from `@ng-bootstrap/ng-bootstrap` |
| **Not a form control** | No `ControlValueAccessor`, no validation |

### Purpose

A single global toast host. Place `<ck-toasts>` **once** (normally in the root template); any code calls `ToastService` to push messages (info, success, warning, error, delete-with-undo, custom, template).

### When to use

- Non-blocking feedback after an action (saved, failed, deleted with undo).

### When not to use

| Need | Use instead |
|---|---|
| Blocking message or confirmation | `CkDialogService` ([ck-dialog](./ck-dialog.md)) |
| Inline field feedback | `ck-error` / `ck-hint` |

---

## B. Installation and setup

```ts
import { CkControlsModule } from '@ck-core/ck-controls';

@NgModule({ imports: [CkControlsModule] })
export class AppModule {}
```

```html
<!-- app.component.html — once -->
<router-outlet></router-outlet>
<ck-toasts position="top-right" [defaultDelay]="6000" [showProgress]="true"></ck-toasts>
```

```ts
import { ToastService } from '@ck-core/ck-controls';

constructor(private toasts: ToastService) {}
save() { this.api.save().subscribe({
  next: () => this.toasts.success('Saved'),
  error: (e) => this.toasts.error(e),
}); }
```

Without `<ck-toasts>` in the DOM, `ToastService` still stores toasts but nothing is displayed.

---

## C. Inputs (`ck-toasts`)

| Input | Type | Default | Notes |
|---|---|---|---|
| `position` | `'top-right' \| 'top-left' \| 'bottom-right' \| 'bottom-left'` | `'top-right'` | Invalid / null values fall back to `top-right` |
| `defaultDelay` | `number` (ms) | `8000` | Used when a toast has no `delay` (or `0`) |
| `showToastImage` | `boolean` | `true` | Show the icon block |
| `successToastIcon` | `string \| null` | `null` | Image URL for Success |
| `infoToastIcon` | `string \| null` | `null` | Image URL for Info |
| `warningToastIcon` | `string \| null` | `null` | Image URL for Warning |
| `errorToastIcon` | `string \| null` | `null` | Image URL for Error |
| `deleteToastIcon` | `string \| null` | `null` | Image URL for Delete (falls back to the toast's own `icon`) |
| `closeToastIcon` | `string \| null` | `null` | Image URL for the close button; default is `×` |
| `hasCloseButton` | `boolean` | `true` | |
| `showProgress` | `boolean` | `false` | Animated progress bar using the toast delay |
| `convertIconsToSvg` | `boolean` | `true` | Uses `appConvertToSvg` so SVG icons inherit colour |

Icons are image URLs (no built-in glyphs). A toast's own `imageUrl` (from `show`/`customToast`) wins over the per-type icon.

## D. Outputs

None on `ck-toasts`. Results are communicated through the toast options (`onComplete`, `undoHandler`).

### `ToastService` API

| Member | Signature | Notes |
|---|---|---|
| `toasts` | `Signal<CkToast[]>` (readonly) | Active toasts |
| `toastList` | `CkToast[]` getter | **Deprecated** |
| `show` | `(textOrTpl: string \| TemplateRef, options?: CkToastOptions): CkToast` | `classname` defaults to `'Info'` |
| `info` | `(str, delay?)` | `Info` |
| `success` | `(str, delay?)` | `Success` |
| `warn` | `(str, delay?)` | `Warning` |
| `error` | `(message: unknown)` | `Error`. Accepts a string, `Error`, or `HttpErrorResponse`-like object (via `ckFormatErrorMessage`); no delay parameter |
| `customToast` | `(str, classname, imageUrl?, delay?)` | Any classname (custom CSS hook) |
| `delete` | `(str, undoHandler?, onComplete?, icon?, delay = 5000)` | `Delete` toast with **Undo** button |
| `undo` | `(toast)` | Calls the toast's `undoHandler` |
| `remove` | `(toast)` | Remove one |
| `clear` | `()` | Remove all |

`CkToastOptions`: `classname?`, `delay?`, `imageUrl?`, `icon?`, `undoHandler?`, `onComplete?`. `CkToast` adds `id`, `textOrTpl`, `undone?`. `CkToastClassName` = `'Success' | 'Info' | 'Warning' | 'Error' | 'Delete' | string`.

---

## E. Validation and patterns

Not applicable. Error text handling (`ToastService.error`):

| Input | Message |
|---|---|
| string | as is |
| `null`/`undefined` | `An error occurred` |
| `Error` / object with `message` (no `status`) | `message` |
| HTTP `status: 0` | `Unable to connect to server` |
| HTTP error with empty body | `{statusText or 'Request failed'} ({status})` |
| 400 ASP.NET validation problem (`One or more validation errors occurred.`) | `<ul><li>…</li></ul>` of all messages (HTML-escaped values) |
| 400 with array body | `The below email(s) already exist.<br><ul>…</ul>` |
| otherwise | first non-empty of body string, `error`, `message`, `detail`, `title`, else `An error occurred` |

---

## F. Examples

```ts
this.toasts.success('Profile updated');
this.toasts.warn('Session expires soon', 10000);
this.toasts.info('Sync started');
this.toasts.error(httpError);                      // HttpErrorResponse
this.toasts.customToast('Welcome back', 'Promo', '/assets/star.svg', 4000);

// Delete with undo: onComplete runs once if the user does NOT undo (auto-hide or close)
this.toasts.delete('Item removed',
  () => this.restore(item),       // undo
  () => this.api.delete(item.id), // committed
);

// Template content
this.toasts.show(this.myTpl, { classname: 'Info', delay: 12000 });
```

```html
<ng-template #myTpl>Export ready — <a href="/downloads">download</a></ng-template>
```

---

## G. Styling

Component variables (from `toasts-container.component.scss`):

- Layout: `--ck-toast-width`, `--ck-toast-gap`, `--ck-toast-z-index`, `--ck-toast-shadow`, `--ck-toast-offset-top`, `--ck-toast-offset-bottom`, `--ck-toast-offset-left`, `--ck-toast-offset-right` (default `1rem`), `--ckToast-borderRadius`.
- Background: `--ckT-bg`, `--ckT-infoBg`, `--ckT-infoColor`, `--ckT-successBg`, `--ckT-warnBg`, `--ckToast-errorBg`, `--ckT-deleteBg`.
- Icon: `--CkToast-iconWidth`, `--ck-toast-icon-width`, `--CkToast-iconRadius`, `--ckToastIcon-infoBg`, `-successBg`, `-warnBg`, `-errorBg`, `-deleteBg`.
- Close: `--CkToast-CloseBg`, `--CkToast-HCloseBg`, `--CkToast-closeIconWidth`.
- Progress: `--ckToast-progress-info`, `-success`, `-warn`, `-error`, `-delete`.

Host classes: `ngb-toasts ck-toasts` plus `ck-toasts--top|bottom` and `ck-toasts--left|right`. Each toast gets the lowercase classname as a class (`success`, `info`, `warning`, `error`, `delete`, or your custom value).

---

## H. Technical behaviour

- Every toast autohides (`[autohide]="true"`) after `toast.delay || defaultDelay`.
- `Error` and `Warning` toasts render with `role="alert"`, `aria-live="assertive"`; the rest `role="status"`, `aria-live="polite"`.
- A string message is rendered with `[innerHTML]` (Angular-sanitised) — HTML in `error()` messages is intentional; only pass trusted content.
- Title shows the classname in title case (`Success`, `Delete`, …).
- `Delete` toasts: `onComplete` fires once on auto-hide or manual close unless **Undo** was pressed (Undo runs `undoHandler`, flags `undone`, removes the toast, skips `onComplete`). The Undo button appears only for `Delete` toasts with an `undoHandler`.
- `defaultDelay` is a container input; `delay` is per toast.

## I. Troubleshooting and testing

| Symptom | Cause | Fix |
|---|---|---|
| Nothing appears | `<ck-toasts>` not in the template | Add it once at the root |
| Duplicated toasts | `<ck-toasts>` placed twice | Keep one |
| No icon | Icon inputs are `null` by default | Provide `*ToastIcon` URLs or `imageUrl` |
| Toast disappears too fast | `delay` / `defaultDelay` | Set `[defaultDelay]` or pass a delay |
| `error()` shows "An error occurred" | Unrecognised error shape | Pass a string or an object with `message`/`error` |
| Delete never commits | Toast removed with `clear()`/`remove()` | `onComplete` is only called via the container hide/close path |

Tests: inject `ToastService`, call `success('x')` and assert `toasts().length === 1`; `delete()` then `undo(toast)` and assert `undoHandler` ran and `onComplete` did not.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
