# ck-responsive-grid, app-responsive-grid

`<ck-responsive-grid>` (also `<app-responsive-grid>`): a `<ck-grid>` for list pages.

- Library: `@ck-core/ck-grid` 22.3.5
- Kind: component
- Class: `CkResponsiveGridComponent`
- Standalone: no (import `CkGridModule`)
- Works with forms (formControlName, ngModel): no

## Inputs

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `useResponsiveGrid` | `boolean` |  | true = responsive list-page behaviour (default); false = plain `<ck-grid>`. |
| `rowData` | `any[] \| null \| undefined` |  | Responsive mode: null/undefined = first load not settled yet (loader, not the empty state). |
| `columnDefs` | `any[]` |  |  |
| `gridOptions` | `any` |  |  |
| `gridApi` | `any` |  | Accepted for compatibility (the grid API is taken from `gridReady`). |
| `pageSize` | `number \| null` |  |  |
| `page` | `number` |  |  |
| `totalRows` | `number \| null` |  |  |
| `loading` | `boolean` |  |  |
| `showHeader` | `boolean \| null` |  |  |
| `pagination` | `'true' \| 'false' \| 'custom' \| null` |  |  |
| `height` | `string \| null` |  |  |
| `rowGap` (alias `RowGap`) | `boolean` |  |  |
| `loadingTpl` | `string \| null` |  |  |
| `noRowsTpl` | `string \| null` |  |  |
| `noRowsMessage` | `string` |  | Kept for compatibility; the empty-state text comes from `noRowsTpl`. |
| `rowSelection` | `'single' \| 'multiple' \| null \| undefined` |  |  |

## Outputs

| Event | Carries | Notes |
| --- | --- | --- |
| `gridReady` | `any` |  |
| `goto` | `any` |  |
| `rowDoubleClicked` | `any` |  |
| `selectionChanged` | `any` |  |

_Written from the library's typings. Only the inputs and outputs above exist._