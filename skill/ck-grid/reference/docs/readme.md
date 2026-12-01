# CkGrid

Team guide: [docs/ck-grid-wiki.md](docs/ck-grid-wiki.md). It covers a first grid, paging, buttons, the status dropdown, theme variables, and the Community limits.

The workshop is one page. From `corekit-grid-demo` run `npm start` and open http://127.0.0.1:4300/.

This library was generated with [Angular CLI](https://github.com/angular/angular-cli) version 14.2.0.

## Keeping AG Grid out of an app's initial bundle

Import app-wide grid providers from the providers-only entry point:

```ts
import {
    provideCkResponsiveGrid,
    provideCkGridPerformance,
    provideCkGridLayoutChanges,
} from '@ck-core/ck-grid/providers';
```

`@ck-core/ck-grid/providers` contains the tokens, `provide*` functions and the shared loading signal (`showGridLoadingOverlay`, `hideGridOverlay`, `registerGridLoadingListener`), with no components and no AG Grid import. Importing from `@ck-core/ck-grid` in a root module pulls the whole grid and AG Grid into the app's first load. Everything in `/providers` is also re-exported from `@ck-core/ck-grid`, so existing imports keep working.

AG Grid modules are registered on first use (`ensureCkGridModulesRegistered()`, called by `CkGridComponent` and `CkGridModule`), not at import time. An app that renders `<ag-grid-angular>` directly without `CkGridModule` must call `ensureCkGridModulesRegistered()` first.

## Empty state and date filters (22.3.5)

- **Filtered to no rows.** When column filters hide every row, `<ck-grid>` now shows its no-rows template (`noRowsTpl`, or the one from `provideCkResponsiveGrid`) instead of AG Grid's plain "No Matching Rows". A `gridOptions.overlayComponentSelector` that returns an overlay still wins. Set `[noRowsOverlayOnFilter]="false"` to keep AG Grid's text. `CkTemplateOverlay` is exported if you need the same overlay elsewhere.
- **Date filter.** `buildDateColumn(config)` now uses `agDateColumnFilter` with a comparator that compares by local calendar day, so Equals and ranges match the dates shown, even for UTC values without "Z". Pass `filterParams` to adjust it, or `filter: false` to remove it. `compareGridDateFilter`, `createGridDateComparator(asUtc)` and `CK_DATE_FILTER_PARAMS` are exported for hand-written columns. The legacy `buildDateColumn(dateSvc, config)` form is unchanged.

## Code scaffolding

Run `ng generate component component-name --project ck-grid` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module --project ck-grid`.
> Note: Don't forget to add `--project ck-grid` or else it will be added to the default project in your `angular.json` file. 

## Build

Run `ng build ck-grid` to build the project. The build artifacts will be stored in the `dist/` directory.

## Publishing

After building your library with `ng build ck-grid`, go to the dist folder `cd dist/ck-grid` and run `npm publish`.

## Running unit tests

Run `ng test ck-grid` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
