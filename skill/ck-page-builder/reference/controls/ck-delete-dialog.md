# ck-delete-dialog

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/dialogs/delete-dialog/delete-dialog.component.{ts,html}`, `dialog.service.ts`, `dialog.component.scss`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-delete-dialog` |
| **Class** | `DeleteDialogComponent` (declared + exported by `CkControlsModule`) |
| **Opened by** | `CkDialogService.delete()` / `deleteAsync()` |
| **Change detection** | `Eager` |
| **Layout** | [`ck-dialog-frame`](./ck-dialog-frame.md) with `tone="delete"` (trash icon, `--ck-dialog-danger` accent) |
| **Not a form control** | |

A destructive confirmation. **Focus starts on Cancel** (`ngbAutofocus` is on the secondary button) so Enter does not delete by accident.

For delete-with-undo without a blocking dialog, use `ToastService.delete()` ([ck-toasts](./ck-toasts.md)).

## B. Setup

```ts
constructor(private dialogs: CkDialogService) {}
```

## C. Inputs (on `componentInstance`)

| Input | Type | Default |
|---|---|---|
| `message` | `string` (`[innerHTML]`, sanitised) | `''` |
| `title` | `string` | `'Delete'` |
| `buttonName` | `string` | `'Delete'` |
| `closeButtonName` | `string` | `'Cancel'` |

Methods: `confirm()` → `close(true)`; `cancel()` → `dismiss('cancel')`. Outputs: none.

## D. Service entry points

```ts
delete(message, yesFn?, noFn?, title = 'Delete', buttonName = 'Delete', closeButtonName = 'Cancel'): NgbModalRef
deleteAsync(message, { title?, buttonName?, closeButtonName?, yesFn?, noFn? }): Promise<boolean>
```

Window options: `centered: true`, `scrollable: false`, `backdrop: 'static'`, `windowClass: 'ck-dialog-window delete'`, `ariaLabelledBy: 'ck-dialog-title'` (no `size` — default width, `--ck-dialog-width` 420px).

## E. Examples

```ts
this.dialogs.delete(`Delete <b>${user.name}</b>?`, () => this.api.deleteUser(user.id));

async remove(row: Row) {
  const ok = await this.dialogs.deleteAsync('This cannot be undone.', { title: 'Delete record', buttonName: 'Yes, delete' });
  if (ok) { this.api.delete(row.id); }
}
```

## F. Styling

See [ck-dialog – Styling](./ck-dialog.md#e-styling). Root classes: `modal-containerHeight deleteModal`; accent `--ck-dialog-danger` (→ `--ckBtn-danger-color` → `#dc2626`).

## G. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Enter cancels instead of deleting | By design (Cancel is autofocused) | Click **Delete** |
| Callback never runs | Used `noFn`/`yesFn` expecting backdrop dismissal | Backdrop is static; only buttons, × and Escape resolve it |
| Custom body needed | Not supported | `CkDialogService.open` + [`ck-dialog-frame`](./ck-dialog-frame.md) |

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
