# CoreKit grid (ck-grid)

`@ck-core/ck-grid` is the data grid for CoreKit apps. It wraps AG Grid Community (the package asks for AG Grid 36.3) with CoreKit's paging bar, loading and empty states, row action buttons, status badges and column builders. It is built on NgModules (`CkGridModule`), and its components also work when a standalone component lists `CkGridModule` in its `imports`.

This guide was made from the package's typings (version 22.3.5) and from how a list page is built with it. If the project has a different version installed, check the matching reference page before relying on a detail, and say so if something does not match. **Never invent an input, output, method or builder. Use only what is listed here or in the reference pages.**

## Rules

- **Use `<ck-responsive-grid>` for a list page.** It is also selectable as `<app-responsive-grid>`. Use the bare `<ck-grid>` only for something the list-page grid does not expose (for example `checkboxSelection` or `rowClicked`). If the project has its own wrapper around the grid, follow the wrapper and use only the inputs it exposes.
- **Paging is done by the server.** Set `pagination="custom"`. The grid's `page` is **0-based**, and an API's page number is usually **1-based**, so the API page is `gridPage + 1`.
- **Always bind `[totalRows]`** to the total from the API. The bare grid assumes 1,000,000 until told.
- **Give the grid a new `rowData` array every time.** The grid does not see changes made to an array it already has.
- **Start with `rowData` undefined** (or `loading` true) so the loader shows first, not "No data".
- **There is no `reload()` or `refresh()`.** Run your own load method and assign new `rowData`.
- **Sorting and column filters work on the current page only.** Turn them off (`sortable: false`, `filter: false`) where that would mislead, and always on the Actions column. For server ordering, send `orderBy`.
- **Escape any HTML you build in a cell renderer** with `escapeGridHtml`. Prefer the column builders.
- **Keep `cellRendererParams` stable** (a function, or one object). Do not rebuild the column list on every load.
- **Not available in AG Grid Community:** the server-side row model, Excel export, row grouping, master and detail, and the set filter. Use CSV export instead.

## Where to import from

| Import | From |
| --- | --- |
| The module, components, column builders, renderers, types | `@ck-core/ck-grid` |
| `provideCkResponsiveGrid`, `provideCkGridPerformance`, `provideCkGridLayoutChanges`, `showGridLoadingOverlay`, `hideGridOverlay`, `registerGridLoadingListener` | `@ck-core/ck-grid/providers` |

Import the app-wide providers from `@ck-core/ck-grid/providers` in the root module or `app.config.ts`. That entry point has no components and no AG Grid, so the grid is not pulled into the app's first load. Importing the same names from `@ck-core/ck-grid` in the root works too, but loads the whole grid up front.

AG Grid's modules register themselves the first time the grid is used. A page that renders `<ag-grid-angular>` directly, without `CkGridModule`, must call `ensureCkGridModulesRegistered()` first.

Column definitions are plain AG Grid `ColDef` objects (from `ag-grid-community`). Global styles need AG Grid's own stylesheets (`ag-grid.css` and a theme such as `ag-theme-alpine.css`) unless the project already loads them.

## Look at the project first (existing projects)

Copy the closest existing list page. Search for `pagination="custom"` or `columnDefs`. Check:

1. **The grid element.** `<ck-responsive-grid>`, or the app's own wrapper.
2. **The page layout.** For example a dashboard layout with a title and Add button on the left of the header, search and filters on the right, and the grid in the body, inside a container class like `.table-wrap`.
3. **The paging contract.** The request type (for example `pageNumber`, `pageSize`, `orderBy`, `searchFilters`) and the response shape (for example `isSuccess`, `data.items`, `data.totalCount`). Reuse the project's types.
4. **Row actions and permissions.** The project may build action lists from permissions. Reuse that.
5. **Loading and empty templates.** The project may share one loading template and one empty template.
6. **The delete confirmation.** Use the project's own confirm dialog and message constants.
7. **The search box.** Use the project's own search control, with a debounce.
8. **App-wide providers**, set once and not repeated on each page:
   `provideCkResponsiveGrid({ loadingTpl, noRowsTpl })`, `provideCkGridPerformance()` (smoother scrolling, turns off cell focus), and `provideCkGridLayoutChanges(() => sidebarCollapsed$)` so `[ckGridResize]="gridApi"` refits the columns when the sidebar collapses.
9. **Change detection and module style.** Copy the neighbouring components.

For a **new project** with none of that: a standalone component importing `CkGridModule`, AG Grid's stylesheets in the global styles, `<ck-responsive-grid>` with server paging, and a simple header with a title, an Add button and a search box.

## `<ck-responsive-grid>`

A `<ck-grid>` with list-page behaviour. `[useResponsiveGrid]` (default true):

- **true.** It shows the loader (not "No data") until `rowData` is first set, keeps the loading overlay in step with `[loading]` and with `showGridLoadingOverlay(api)` and `hideGridOverlay(api)`, fills its container, and refits the columns when its width changes. Defaults: `pageSize` 25, `pagination` `'custom'`, no title bar, `totalRows` 0, `height` `'100%'`.
- **false.** It behaves exactly like a plain `<ck-grid>`.

Inputs: `rowData`, `columnDefs`, `gridOptions`, `gridApi`, `page`, `pageSize`, `totalRows`, `loading`, `pagination`, `height`, `showHeader`, `rowGap`, `loadingTpl`, `noRowsTpl`, `noRowsMessage`, `rowSelection`, `useResponsiveGrid`.
Outputs: `gridReady`, `goto`, `selectionChanged`, `rowDoubleClicked`.

## `<ck-grid>`: the inputs you will normally use

| Input | Default | Use |
| --- | --- | --- |
| `[columnDefs]` | none | The columns |
| `[rowData]` | none | The rows. **Assign a new array each load** |
| `[gridOptions]` | `{}` | For example `{ suppressHorizontalScroll: true, getRowId: p => String(p.data?.id) }` |
| `[pagination]` | `'true'` | `'custom'` for server paging |
| `[page]` | `0` | The current page, 0-based |
| `[pageSize]` | `10` | Rows per page. List pages usually use 25 |
| `[totalRows]` | `1000000` | **Always bind the API total** |
| `[paginationOptions]` | `[25, 50, 100, 250, 500, 1000]` | The page-size menu |
| `[loading]` | `false` | The loading overlay |
| `[loadingTpl]`, `[noRowsTpl]` | built in | HTML strings for the overlays |
| `[height]` | `'100vh'` | For example `'calc(100% - var(--agGridPaginationHeight))'` in a flex container |
| `[rowSelection]` | `'single'` | `'multiple'` for bulk actions |
| `[checkboxSelection]` | `false` | A checkbox column |
| `[rowIdField]` | `''` | Stable row ids (the alternative to `getRowId`) |
| `[showHeader]` | `true` | The grid's own title bar. Usually `false` when the page has its own header |
| `[rowHeight]` | `52` | |
| `[responsive]` | `null` | `{ columns: { colId: ['desktop', 'laptop'] } }` hides columns on smaller screens |
| `[noRowsOverlayOnFilter]` | `true` | Show the empty template when filters hide every row |

Outputs: `(gridReady)` (keep `event.api`), `(goto)` (the custom pager), `(selectionChanged)`, `(rowClicked)`, `(rowDoubleClicked)`, `(sortChanged)`, `(filterChanged)`, `(paginationChanged)`.

Methods, through `@ViewChild(CkGridComponent) grid`: `api`, `getSelectedRows()`, `clearSelection()`, `exportCsv({ fileName })`, `sizeColumnsToFit()`, `refreshCells()`, `setQuickFilter(text)`. See the `ck-grid` reference page for the full list.

## Column builders

```ts
buildGridNameLinkColumn({ field: 'name', headerName: 'Name', flex: 2, onOpen: (row) => this.open(row) })
buildDateColumn({ field: 'updatedAt', headerName: 'Last updated', format: 'DD MMM YYYY', isUTC: true }) // an empty value shows a dash
buildTextColumn({ field: 'website', headerName: 'Website' })
buildEmailColumn(...)
buildNameColumn(...)                                       // text, initials or avatar
buildEnum({ ... })                                         // an enum value shown as a labelled badge
buildStatusBadgeColumn({
  field: 'status',
  headerName: 'Status',
  resolve: (row) => ({ label: row?.isActive ? 'Active' : 'Inactive', tone: row?.isActive ? 'success' : 'neutral' }),
})
```

Badge tones: `success`, `warning`, `danger`, `info`, `accent`, `neutral`. A date column also takes `showTime`, `timeOnly`, `relativeTime`, `filter` and `filterParams`. Its date filter compares by the local calendar day. The older form `buildDateColumn(dateService, config)` still works.

## Row actions

```ts
{
  headerName: 'Actions',
  minWidth: 160,
  maxWidth: 160,
  sortable: false,
  filter: false,
  ...CK_ACTIONS_CENTER,
  cellRenderer: BtnCellRendererComponent,
  cellRendererParams: () => ({
    isClickAction: false, // false: icon buttons in the row. true: one menu button
    actions: [
      { type: 'edit', tooltip: 'Edit', handler: (row: Row) => this.open(row) },
      { type: 'delete', tooltip: 'Delete', handler: (row: Row) => this.confirmDelete(row) },
    ] satisfies CkGridActionConfig<Row>[],
  }),
}
```

Built-in action types (`CkGridActionType`): `view`, `edit`, `delete`, `download`, `approve`, `reject`. Other `CkGridActionConfig` fields: `label`, `icon`, `iconSvg`, `tooltip`, `variant`, `size`, `showLabel`, `disabled`, `hide(row)`, `visible(row)`, `permission`, `loading`, `handler`.

An editable status pill: `cellRenderer: CkBadgeDropdownCellRenderer` with `cellRendererParams: { options: [{ value, label, tone }], editable: canEdit, onChange: (e) => this.updateStatus(e) }`. Return `false`, or an error from `onChange`, to put the old value back.

## Paging, step by step

1. The grid page is 0-based. The API page is `gridPage + 1`.
2. On `(goto)`: if `pageSize` changed, store it, go back to page 1 and reload. Otherwise load `page + 1`.
3. When the developer searches, filters or changes the page size, set `gridPage` to 0 and reload.
4. Search is done by the server: debounce it (300 to 400 ms), then send it in the request's filter list. Filters in the page header are separate from the search.
5. Switch loading on and off with `loading = true` or `false` **and** `gridApi?.setGridOption('loading', ...)`. Turn it off on success **and** on error.
6. Handle `isSuccess === false`, and unsubscribe (`takeUntilDestroyed()` or `takeUntil(destroy$)`).
7. Put the grid in a flex container (`display: flex; flex-direction: column; min-height: 0`) so it fills the page and scrolls inside itself.

## What to make for a list page

1. **The model.** The row type, plus the request and response types (reuse the project's).
2. **The service.** `paginate(request)` and `delete(id)`, using the project's HTTP wrapper and addresses.
3. **The component class.** `columnDefs`, `gridOptions`, `rowData`, `loading`, `gridPage`, `currentPage`, `pagination = { pageSize: 25, totalCount: 0 }`, `searchText`, filters, and `load(page)`, `onGridReady`, `paginationChanged`, `onSearchChange` (debounced), `open(row)`, `add()`, `confirmDelete(row)` (delete, then a message, then `load(currentPage)`, going back a page if it is now empty).
4. **The template.** The project's page layout: title and Add button, search and filters, the grid inside its container.
5. **The styles.** Layout only. Reuse global classes.
6. **The wiring.** The route, the imports and a menu entry if the app has one.

```html
<div class="table-wrap">
  <ck-responsive-grid
    [columnDefs]="columnDefs"
    [rowData]="rowData"
    [gridOptions]="gridOptions"
    [loading]="loading"
    [page]="gridPage"
    [pageSize]="pagination.pageSize"
    [totalRows]="pagination.totalCount"
    [height]="'calc(100% - var(--agGridPaginationHeight, 50px))'"
    (gridReady)="onGridReady($event)"
    (goto)="paginationChanged($event)"
  ></ck-responsive-grid>
</div>
```

```ts
load(page = 1): void {
  this.loading = true;
  this.gridApi?.setGridOption('loading', true);
  this.currentPage = page;
  this.gridPage = Math.max(0, page - 1);
  const term = this.searchText.trim();
  const searchFilters = term ? ['Name', 'Email'].map((field) => ({ field, operator: '~', value: term, combineWith: 0 })) : [];
  this.api
    .paginate({ pageNumber: page, pageSize: this.pagination.pageSize, orderBy: 'ModifiedDate', includeDeleted: false, searchFilters })
    .pipe(takeUntil(this.destroy$))
    .subscribe({
      next: (res) => {
        this.rowData = (res?.data?.items ?? []).map((r) => this.toRow(r));
        this.pagination = { ...this.pagination, totalCount: Number(res?.data?.totalCount ?? 0) };
        this.stopLoading();
      },
      error: (err) => {
        this.rowData = [];
        this.stopLoading();
        this.toast.error(err);
      },
    });
}

paginationChanged(e: { page: number; pageSize: number }): void {
  if (e.pageSize && e.pageSize !== this.pagination.pageSize) {
    this.pagination = { ...this.pagination, pageSize: e.pageSize };
    this.load(1);
    return;
  }
  this.load((Number(e.page) || 0) + 1);
}
```

The request and response names above (`pageNumber`, `searchFilters`, `data.items` and so on) are an example of one common API. **Use the project's own contract**, and say in the summary if you had to assume one.

## Before you finish

- Only inputs, outputs and builders from this guide or the reference pages are used (or the app wrapper's own inputs).
- Paging: the 0-based grid page matches the API page, `totalRows` is bound, and a search, filter or page-size change goes back to page 1.
- The loading overlay turns on and off on success and on error, and the empty state shows when there are no rows.
- The Actions column is not sortable or filterable and is centred. Delete asks first, then tells the developer, then reloads.
- Search is debounced.
- The route, imports and menu entry are wired, and the project builds with no new errors.
- The summary says what was made, what was assumed, and what the developer must confirm (the API shape).

## Known gaps

- This guide covers list pages. Other uses of the grid (editable grids, pinned rows, custom overlays, state saving with `CkGridState`) are in the reference pages but have no worked example here. Read the page for the input, and ask the developer if the behaviour is unclear.
- Launchpad has not run a grid in a real project. Treat the skeleton as a starting point, and build the project to check it.
