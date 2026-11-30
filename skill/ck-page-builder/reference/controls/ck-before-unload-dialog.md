# ck-before-unload-dialog

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/dialogs/before-unload-dialog/before-unload-dialog.component.{ts,html}`, `dialog.service.ts`, `dialog.component.scss`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-before-unload-dialog` |
| **Class** | `BeforeUnloadDialogComponent` (declared + exported by `CkControlsModule`) |
| **Exported type** | `BeforeUnloadConfirmResult = 'discard'` |
| **Opened by** | `CkDialogService.beforeUnload()` / `beforeUnloadAsync()` |
| **Change detection** | `Eager` |
| **Layout** | [`ck-dialog-frame`](./ck-dialog-frame.md) with `tone="warn"` |
| **Not a form control** | |

"Discard changes?" dialog for unsaved work (typically a `canDeactivate` guard). Despite the name, it does **not** hook the browser's `beforeunload` event — it is only a dialog. Not supported: intercepting tab close/refresh.

Focus starts on **Cancel** so Enter does not discard work. The Escape key is **disabled** (`keyboard: false`); use Cancel or the header ×.

## B. Setup

```ts
constructor(private dialogs: CkDialogService) {}
```

## C. Inputs (on `componentInstance`)

| Input | Type | Default |
|---|---|---|
| `message` | `string` (`[innerHTML]`, sanitised) | `''` |
| `title` | `string` | `'Discard Changes?'` |
| `buttonName` | `string` | `'Discard'` (primary, confirms discard) |
| `closeButtonName` | `string` | `'Cancel'` (secondary, stay) |

Methods: `confirm()` → `activeModal.close('discard')`; `cancel()` → `activeModal.dismiss('cancel')`. Outputs: none.

## D. Service entry points

```ts
beforeUnload(message, yesFn?: (res: string) => void, noFn?, title = 'Discard Changes?', buttonName = 'Discard', closeButtonName = 'Cancel'): NgbModalRef
beforeUnloadAsync(message, { title?, buttonName?, closeButtonName?, yesFn?, noFn? }): Promise<boolean>
```

Window options: `centered: true`, `scrollable: false`, `keyboard: false`, `backdrop: 'static'`, `windowClass: 'ck-dialog-window warn beforeUnload'`, `ariaLabelledBy: 'ck-dialog-title'`.

`yesFn` receives `'discard'`. `beforeUnloadAsync` resolves `true` on discard / `false` on cancel and also calls `options.yesFn` / `options.noFn`.

## E. Examples

```ts
// CanDeactivate guard
canDeactivate(): Promise<boolean> | boolean {
  return this.form.dirty
    ? this.dialogs.beforeUnloadAsync('You have unsaved changes. Leave anyway?', { buttonName: 'Leave' })
    : true;
}

// Callback style
this.dialogs.beforeUnload('Discard your draft?', () => this.reset(), () => {});
```

## F. Styling

See [ck-dialog – Styling](./ck-dialog.md#e-styling). Root classes: `modal-containerHeight discardModal`; accent `--ck-dialog-warning` (→ `--ck-warning-color` → `#d97706`).

## G. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Browser still shows its own "Leave site?" prompt | This dialog does not handle `window:beforeunload` | Add your own `@HostListener('window:beforeunload')` |
| Escape does nothing | `keyboard: false` by design | Use Cancel or × |
| Guard never resolves | Using `beforeUnload()` (callbacks) in a guard | Use `beforeUnloadAsync()` and return the promise |

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
