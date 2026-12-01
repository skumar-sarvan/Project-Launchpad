# [ckGridResize]

`[ckGridResize]="gridApi"` on `<ck-grid>` / `<ck-responsive-grid>`: when the app's layout changes (`CK_GRID_LAYOUT_CHANGES`), fades the grid out, refits its columns once the layout has settled, and fades it back in — so columns never squ...

- Library: `@ck-core/ck-grid` 22.3.5
- Kind: directive
- Class: `CkGridResizeDirective`
- Standalone: no (import `CkGridModule`)

## Inputs

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `ckGridResize` | `any` |  | The grid API (from `gridReady`). |
| `ckGridResizeDelay` | `number` |  | Wait (ms) for the layout animation before refitting; match the sidebar transition. |

_Written from the library's typings. Only the inputs and outputs above exist._