# ck-confirm-dialog

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/dialogs/confirm-dialog/confirm-dialog.component.{ts,html}`, `dialog.service.ts`, `dialog.component.scss`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-confirm-dialog` |
| **Class** | `ConfirmDialogComponent` (declared + exported by `CkControlsModule`) |
| **Opened by** | `CkDialogService.confirm()` / `confirmAsync()` — not meant to be placed in a template |
| **Change detection** | `Eager` (inputs are set on `componentInstance` after `NgbModal.open`) |
| **Layout** | [`ck-dialog-frame`](./ck-dialog-frame.md) with `tone="confirm"` |
| **Not a form control** | |

A "question" dialog: title, message, **Cancel** (secondary) and **Confirm** (primary, autofocused).

Use [`ck-delete-dialog`](./ck-delete-dialog.md) for destructive actions and [`ck-before-unload-dialog`](./ck-before-unload-dialog.md) for discarding changes.

## B. Setup

```ts
import { CkDialogService } from '@ck-core/ck-controls';
constructor(private dialogs: CkDialogService) {}
```

## C. Inputs (on `componentInstance`)

| Input | Type | Default |
|---|---|---|
| `message` | `string` (`[innerHTML]`, sanitised) | `''` |
| `title` | `string` | `''` (service passes the project name by default) |
| `buttonName` | `string` | `'Confirm'` |
| `closeButtonName` | `string` | `'Cancel'` |

Methods: `confirm()` → `activeModal.close(true)`; `cancel()` → `activeModal.dismiss('cancel')`. Outputs: none.

## D. Service entry points

```ts
confirm(message, yesFn?, noFn?, title = <projectName|document.title>, buttonName = 'Confirm', closeButtonName = 'Cancel'): NgbModalRef
confirmAsync(message, { title?, buttonName?, closeButtonName?, yesFn?, noFn? }): Promise<boolean>
```

Window options: `size: 'sm'`, `centered: true`, `scrollable: false`, `backdrop: 'static'`, `windowClass: 'ck-dialog-window confirm'`, `ariaLabelledBy: 'ck-dialog-title'`.

`yesFn` runs on Confirm (close); `noFn` on Cancel / header × / Escape (dismiss).

## E. Examples

```ts
this.dialogs.confirm('Publish this article?', () => this.publish(), undefined, 'Publish', 'Publish now', 'Later');

async publish() {
  if (await this.dialogs.confirmAsync('Publish this article?', { buttonName: 'Publish' })) {
    this.api.publish(this.id);
  }
}
```

HTML in the message is allowed (sanitised): `this.dialogs.confirm('Reset <b>all</b> filters?')`.

## F. Styling

See [ck-dialog – Styling](./ck-dialog.md#e-styling). Root classes: `modal-containerHeight confirmModal`; accent from `--ck-dialog-primary`; buttons `.closeBtn` / `.primaryBtn`.

## G. Technical behaviour / Troubleshooting

- Backdrop clicks do not dismiss (`backdrop: 'static'`); users choose a button, press Escape, or click ×.
- Confirm is focused with `ngbAutofocus`, so pressing Enter confirms.
- Not supported: custom body templates or extra buttons (use `CkDialogService.open` with [`ck-dialog-frame`](./ck-dialog-frame.md)).
- Handle `ref.result` rejections if you use the `NgbModalRef` directly; the `*Async` method does this for you.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
