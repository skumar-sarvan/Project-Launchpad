# ck-grid

- Library: `@ck-core/ck-grid` 22.3.5
- Kind: component
- Class: `CkGridComponent`
- Standalone: no (import `CkGridModule`)
- Works with forms (formControlName, ngModel): no

## Inputs

| Input | Type | Required | Notes |
| --- | --- | --- | --- |
| `paginationTemplate` | `TemplateRef<any> \| null` |  |  |
| `headerTemplate` | `TemplateRef<any> \| null` |  |  |
| `gridOptions` | `GridOptions` |  |  |
| `columnDefs` | `Array<ColDef>` |  |  |
| `minHeightPx` | `number` |  |  |
| `height` | `string` |  |  |
| `rowSelection` | `RowSelection` |  |  |
| `animateRows` | `boolean` |  |  |
| `RowGap` | `boolean` |  |  |
| `loading` | `boolean` |  |  |
| `showHeader` | `boolean` |  |  |
| `rowData` | `Array<any>` |  |  |
| `paginationOptions` | `Array<number>` |  |  |
| `pagination` | `Pagination` |  |  |
| `pageSize` | `number` |  |  |
| `page` | `number` |  |  |
| `cacheBlockSize` | `number` |  |  |
| `totalRows` | `number` |  |  |
| `pageTitle` | `string` |  |  |
| `agGridPaginationHeight` | `number` |  | Pixels subtracted from `height` (e.g. |
| `domLayout` | `CkDomLayout` |  |  |
| `themeClass` | `string` |  |  |
| `legacyTheme` | `boolean` |  |  |
| `rowHeight` | `number` |  |  |
| `headerHeight` | `number \| null` |  |  |
| `autoSizeColumns` | `boolean` |  |  |
| `rowIdField` | `string` |  |  |
| `quickFilterText` | `string` |  |  |
| `errorMessage` | `string \| null` |  |  |
| `enableRtl` | `boolean` |  |  |
| `editType` | `'fullRow'` |  |  |
| `singleClickEdit` | `boolean` |  |  |
| `stopEditingWhenCellsLoseFocus` | `boolean` |  |  |
| `pinnedTopRowData` | `any[]` |  |  |
| `pinnedBottomRowData` | `any[]` |  |  |
| `context` | `any` |  |  |
| `rowModelType` | `RowModelType` |  |  |
| `datasource` | `IDatasource \| null` |  |  |
| `showBuiltinPageSizeSelector` | `boolean` |  |  |
| `selectionApi` | `CkSelectionApi` |  |  |
| `checkboxSelection` | `boolean` |  |  |
| `suppressRowClickSelection` | `boolean` |  |  |
| `rowMultiSelectWithClick` | `boolean` |  |  |
| `selectAllMode` | `CkSelectAllMode` |  |  |
| `additionalRowClassRules` | `RowClassRules \| null` |  |  |
| `responsive` | `CkResponsiveGridConfig \| null` |  |  |
| `resetScrollOn` | `CkScrollReset` |  |  |
| `preserveScroll` | `boolean` |  |  |
| `resetPageOnFilter` | `boolean` |  |  |
| `resetPageOnSort` | `boolean` |  |  |
| `tooltipShowDelay` | `number \| null` |  |  |
| `noRowsOverlayOnFilter` | `boolean` |  | When column filters hide every row, show the no-rows template (`noRowsTpl`) instead of AG Grid's plain "No Matching Rows". |
| `loadingTpl` | `string` |  |  |
| `noRowsTpl` | `string` |  |  |
| `frameworkComponents` | `Record<string, unknown> \| null` |  |  |

## Outputs

| Event | Carries | Notes |
| --- | --- | --- |
| `gridReady` | `GridReadyEvent<any, any>` |  |
| `rowSelected` | `any` |  |
| `selectionChanged` | `any` |  |
| `rowDoubleClicked` | `any` |  |
| `rowClicked` | `any` |  |
| `goto` |  |  |
| `gridScrollReady` | `HTMLElement` |  |
| `filterChanged` | `FilterChangedEvent<any, any>` |  |
| `sortChanged` | `SortChangedEvent<any, any>` |  |
| `cellValueChanged` | `any` |  |
| `rowValueChanged` | `any` |  |
| `columnResized` | `ColumnResizedEvent<any, any>` |  |
| `columnVisible` | `any` |  |
| `paginationChanged` | `PaginationChangedEvent<any, any>` |  |
| `firstDataRendered` | `any` |  |
| `modelUpdated` | `ModelUpdatedEvent<any, any>` |  |
| `pageResetRequested` | `CkPageResetReason` |  |
| `gridNotice` | `string` |  |

_Written from the library's typings. Only the inputs and outputs above exist._