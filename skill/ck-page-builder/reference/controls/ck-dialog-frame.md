# ck-dialog-frame

> Package: `@ck-core/ck-controls@22.3.3`
> Source: `src/lib/dialogs/dialog-frame/dialog-frame.component.{ts,html}`, `dialog.types.ts`, `dialog.component.scss`

## A. Overview

| | |
|---|---|
| **Selector** | `ck-dialog-frame` |
| **Class** | `CkDialogFrameComponent` (declared + exported by `CkControlsModule`) |
| **Change detection** | `Eager` |
| **Used by** | `ck-dialog`, `ck-confirm-dialog`, `ck-delete-dialog`, `ck-before-unload-dialog` |
| **Not a form control** | |

The shared layout for every CoreKit dialog: header (tone icon + title + close ×), projected body, projected footer. Use it inside your own `NgbModal` content so custom dialogs match the built-in ones. It loads the shared dialog styles (`../dialog.component.scss`), so it looks right even before a built-in dialog has opened.

## B. Setup

```ts
import { CkDialogService } from '@ck-core/ck-controls';

const ref = this.dialogs.open(MyDialogComponent, { windowClass: 'ck-dialog-window' });
```

`CkDialogService.open` does not add `ck-dialog-window`; pass it via `windowClass` to get CoreKit window styling.

## C. Inputs

| Input | Type | Default | Notes |
|---|---|---|---|
| `tone` | `CkDialogTone` (`'info' \| 'error' \| 'success' \| 'warn' \| 'confirm' \| 'delete'`) | `'info'` | Icon + accent colour |
| `title` | `string` | `''` | Rendered in `<h2 id="ck-dialog-title">` |
| `showIcon` | `boolean` | `true` | Adds `ck-dialog--no-icon` when false |
| `showClose` | `boolean` | `true` | Header × button (`aria-label="Close"`) |
| `hasFooter` | `boolean` | `true` | Renders the footer container |

## D. Outputs

| Output | Payload | When |
|---|---|---|
| `closed` | `void` | Header × clicked. The frame does **not** close the modal — handle it (e.g. `activeModal.dismiss()`) |

Content projection: default slot = body; `[ckDialogFooter]` = footer (only rendered when `hasFooter` is true).

## E. Example

```ts
@Component({
  selector: 'app-rename-dialog',
  standalone: false,
  template: `
    <ck-dialog-frame tone="info" title="Rename file" (closed)="activeModal.dismiss('cancel')">
      <input class="form-control" [(ngModel)]="name" aria-label="Name" />

      <div ckDialogFooter class="ck-dialog__actions d-flex">
        <button type="button" class="ck-dialog__btn ck-dialog__btn--secondary" (click)="activeModal.dismiss('cancel')">Cancel</button>
        <button type="button" class="ck-dialog__btn ck-dialog__btn--primary" ngbAutofocus (click)="activeModal.close(name)">Save</button>
      </div>
    </ck-dialog-frame>`,
})
export class RenameDialogComponent {
  name = '';
  constructor(public activeModal: NgbActiveModal) {}
}
```

```ts
const ref = this.dialogs.open(RenameDialogComponent, { size: 'sm', windowClass: 'ck-dialog-window' });
ref.result.then(value => this.rename(value), () => {});
```

Declare the component in a module that imports `CkControlsModule` (and `FormsModule` for `ngModel`).

## F. Styling

See [ck-dialog – Styling](./ck-dialog.md#e-styling). Frame structure and class hooks:

`div.ck-dialog.modal-container.ck-dialog--<tone>` → `.ck-dialog__header.modal-header` (`.ck-dialog__icon`, `h2.ck-dialog__title.modal-title`, `button.ck-dialog__close.close-icon`) → `.ck-dialog__body.modal-body` → `.ck-dialog__footer.modal-footer`. Button classes: `.ck-dialog__btn`, `--primary`, `--secondary`.

Icons are inline SVGs per tone (`confirm` ?, `delete` bin, `warn` triangle, `success` tick, `error` cross, default info).

## G. Technical behaviour / Troubleshooting

- The title element has the fixed id `ck-dialog-title`, which is what the service's `ariaLabelledBy` points at; only one CoreKit dialog should be open at a time per that id (nested dialogs would share it).
- Without `windowClass: 'ck-dialog-window …'` the modal window itself keeps default NgbModal styling.
- `hasFooter="false"` hides the footer slot entirely; projected footer content is then not rendered.

---

[Wiki home](../wiki.md) · [Conventions](../conventions.md) · [Selection guide](../control-selection-guide.md)
