# ck-dialog (+ CkDialogService)

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/dialogs/dialog/dialog.component.{ts,html}`, `dialog.service.ts`, `dialog.types.ts`, `dialog.component.scss`
> Related pages: [ck-confirm-dialog](./ck-confirm-dialog.md) · [ck-delete-dialog](./ck-delete-dialog.md) · [ck-before-unload-dialog](./ck-before-unload-dialog.md) · [ck-dialog-frame](./ck-dialog-frame.md)

## A. Overview

| | |
|---|---|
| **Selector** | `ck-dialog` (`DialogComponent`) — alert dialog (info / error / success / warn) |
| **Service** | `CkDialogService` (`providedIn: 'root'`; also listed in `CkControlsModule` providers) |
| **Standalone** | No (declared + exported by `CkControlsModule`) |
| **Change detection** | `Eager` — values are assigned on `componentInstance` after opening |
| **Built on** | `NgbModal` / `NgbActiveModal` (`@ng-bootstrap/ng-bootstrap`) |
| **Not a form control** | |

You normally never write `<ck-dialog>` in a template: `CkDialogService` opens it inside an `NgbModal`. Use the service for every dialog.

### Which dialog?

| Need | Method | Component |
|---|---|---|
| Information / success / warning / error message | `info`, `success`, `warn`, `error` | `ck-dialog` |
| Yes / no confirmation | `confirm`, `confirmAsync` | [`ck-confirm-dialog`](./ck-confirm-dialog.md) |
| Destructive confirmation | `delete`, `deleteAsync` | [`ck-delete-dialog`](./ck-delete-dialog.md) |
| Unsaved changes guard | `beforeUnload`, `beforeUnloadAsync` | [`ck-before-unload-dialog`](./ck-before-unload-dialog.md) |
| Your own content | `open(content, options)` | any component/template, optionally using [`ck-dialog-frame`](./ck-dialog-frame.md) |

Non-blocking feedback → [`ck-toasts`](./ck-toasts.md).

---

## B. Setup

```ts
import { CkControlsModule, CkDialogService } from '@ck-core/ck-controls';

@NgModule({ imports: [CkControlsModule.forRoot({ projectName: 'My App' } as any)] })
export class AppModule {}

constructor(private dialogs: CkDialogService) {}
```

The default dialog title is `ENVIRONMENT.projectName` (from `CkControlsModule.forRoot(config)`), else `document.title`, else `'App'`. `ENVIRONMENT` is optional for the service.

---

## C. API

### `CkDialogService` methods

| Method | Parameters (defaults) | Returns |
|---|---|---|
| `confirm` | `(message, yesFn?, noFn?, title = defaultTitle, buttonName = 'Confirm', closeButtonName = 'Cancel')` | `NgbModalRef` |
| `confirmAsync` | `(message, options: CkConfirmDialogOptions = {})` | `Promise<boolean>` |
| `delete` | `(message, yesFn?, noFn?, title = 'Delete', buttonName = 'Delete', closeButtonName = 'Cancel')` | `NgbModalRef` |
| `deleteAsync` | `(message, options = {})` | `Promise<boolean>` |
| `beforeUnload` | `(message, yesFn?: (res: string) => void, noFn?, title = 'Discard Changes?', buttonName = 'Discard', closeButtonName = 'Cancel')` | `NgbModalRef` |
| `beforeUnloadAsync` | `(message, options = {})` | `Promise<boolean>` |
| `info` | `(message, title = defaultTitle, callback?, autoclose = false, autoCloseMs = 3000)` | `NgbModalRef` |
| `success` | `(message, title = 'Success', callback?, autoclose = false, autoCloseMs = 3000)` | `NgbModalRef` |
| `warn` | `(message, title = 'Warning', callback?)` | `NgbModalRef` (no auto-close) |
| `error` | `(message: unknown, title = 'Error', callback?, autoClose = false, autoCloseMs = 3000)` | `NgbModalRef` |
| `open` | `(content, options: NgbModalOptions = {})` | `NgbModalRef` |
| `dismissAll` | `(reason?)` | `void` |

`CkConfirmDialogOptions`: `title?`, `buttonName?`, `closeButtonName?`, `yesFn?`, `noFn?`.
`CkAlertDialogOptions` (exported interface): `title?`, `callback?`, `autoClose?`, `autoCloseMs?`.
Types: `CkDialogVariant` = `'info' | 'error' | 'success' | 'warn'`; `CkDialogTone` = variant | `'confirm'` | `'delete'`.

### Callbacks and results

- `yesFn` runs when the modal is **closed** (primary button); `noFn` when it is **dismissed** (Cancel, header ×).
- Alerts (`info`/`error`/`success`/`warn`): the single `callback` runs on both close and dismiss.
- `*Async` methods resolve `true` on close, `false` on dismiss; for `beforeUnloadAsync`, `yesFn`/`noFn` options are called as well.
- `beforeUnload`'s `yesFn` receives `'discard'`.
- `error(message)` formats via `ckFormatErrorMessage` (string, `Error`, `HttpErrorResponse`, ASP.NET validation problem → `<ul>` list). A server-provided title overrides the `title` argument.

### `ck-dialog` component inputs (set on `componentInstance`)

| Input | Type | Default |
|---|---|---|
| `message` | `string` (rendered with `[innerHTML]`, Angular-sanitised) | `''` |
| `title` | `string` | `''`; the constructor fills it from `ENVIRONMENT.projectName` / `document.title`, and the service then overwrites it with the title it was given |
| `variant` | `CkDialogVariant` | `'info'` |
| `buttonName` | `string` | `'Close'` (service does not change it) |
| `headerClass`, `bodyClass`, `footerClass` | `string` | `''` |
| `headerTemplate`, `bodyTemplate`, `footerTemplate` | `TemplateRef \| null` | `null` |

Outputs: none. Methods: `close()` (`activeModal.close(true)`), `dismiss()` (`activeModal.dismiss('cancel')`).

With a `headerTemplate`, the component switches to a free-form layout (`modal-header` / `modal-body` / optional `modal-footer`); otherwise it uses `ck-dialog-frame`.

---

## D. Examples

```ts
// Alerts
this.dialogs.success('Order placed');
this.dialogs.success('Order placed', 'Done', () => this.router.navigate(['/orders']), true, 2000);
this.dialogs.warn('Your session is about to expire');
this.dialogs.error(httpError);
this.dialogs.info('<b>Maintenance</b> tonight at 10pm', 'Notice');

// Confirm (callbacks)
this.dialogs.confirm('Send the invoice?', () => this.send(), () => {}, 'Invoice', 'Send', 'Not now');

// Confirm / delete (async)
if (await this.dialogs.deleteAsync(`Delete ${item.name}?`)) { this.api.delete(item.id); }

// Route guard
canDeactivate(): Promise<boolean> | boolean {
  return this.form.dirty ? this.dialogs.beforeUnloadAsync('You have unsaved changes.') : true;
}

// Custom content
const ref = this.dialogs.open(MyEditorComponent, { size: 'lg' });
ref.componentInstance.item = item;
ref.result.then(save, () => {});

// Close everything
this.dialogs.dismissAll();
```

`open()` defaults: `centered: true`, `scrollable: true`, `keyboard: true`, `backdrop: 'static'`; your `NgbModalOptions` override them. It does **not** add the `ck-dialog-window` class — add `windowClass: 'ck-dialog-window'` if you want CoreKit window styling.

Built-in dialogs use `backdrop: 'static'`, `centered: true`, `ariaLabelledBy: 'ck-dialog-title'`, and `windowClass: 'ck-dialog-window <variant>'`; `confirm` also uses `size: 'sm'`; `beforeUnload` also sets `keyboard: false` (Escape does not dismiss) and the window class `warn beforeUnload`.

---

## E. Styling

Variables (in `dialog.component.scss`):

| Variable | Default |
|---|---|
| `--ck-dialog-width` (legacy `--modalWidth`) | `420px` |
| `--ck-dialog-radius` | `14px` |
| `--ck-dialog-bg` | `#fff` |
| `--ck-dialog-btn-radius` | `8px` |
| `--ck-dialog-primary` | `--ck-control-focus-border-color` → `--color-primary` → `#2563eb` |
| `--ck-dialog-danger` | `--ckBtn-danger-color` → `#dc2626` |
| `--ck-dialog-warning` | `--ck-warning-color` → `#d97706` |
| `--ck-dialog-success` | `--ck-success-color` → `#16a34a` |
| `--modalTitleFontSize` / `--modalTitleFontColor` | `17px` / `#111827` |
| `--modalParaFontSize` / `--modalParaFontColor` | `14px` / `#4b5563` |
| `--modalBtnHeight` / `--modalBtnFontSize` | `40px` / `14px` |
| `--modalCloseIconColor` | `#6b7280` |
| `--ck-control-border-color` | `#d1d5db` |

Classes: `.ck-dialog-window` (+ `info|error|success|warn|confirm|delete`), `.ck-dialog`, `.ck-dialog--<tone>`, `.ck-dialog__header|icon|title|close|body|footer|actions|btn(--primary|--secondary)`.

## F. Technical behaviour

- Auto-close (`autoclose`) closes the modal after `autoCloseMs` (default 3000) and clears the timer if the dialog ends first.
- Focus: `ngbAutofocus` is on the primary button of `ck-dialog`; Escape dismisses (except `beforeUnload`).
- Messages are bound with `[innerHTML]` — Angular sanitises it; do not pass untrusted markup expecting scripts to run.
- Because `NgbModal` is used, the host app must import `NgbModule` (included in `CkControlsModule`).

## G. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Worried about a missing `ENVIRONMENT` | The service and `ck-dialog` inject it `@Optional()` | Safe without `forRoot`; the title just falls back to `document.title` |
| Title is the browser tab title | No `projectName` configured | Pass `projectName` to `forRoot` or give a title |
| Backdrop click does nothing | `backdrop: 'static'` is the default | Override via `open(…, { backdrop: true })` |
| `Uncaught (in promise)` | Using `ref.result` without a rejection handler | `ref.result.then(ok, () => {})` or use `*Async` |
| Styles missing on custom modal | Missing window class | Add `windowClass: 'ck-dialog-window'` and use `ck-dialog-frame` |

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
