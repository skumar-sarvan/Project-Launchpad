import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CkControlsModule, CkDialogService, ToastService } from '@ck-core/ck-controls';
import { BehaviorSubject, EMPTY, catchError, combineLatest, map, switchMap, tap } from 'rxjs';
import { CustomerListApi, CustomerRow } from './customers-list.api';
import {
  AU_STATES,
  ListQuery,
  SORT_OPTIONS,
  STATUS_OPTIONS,
  SortKey,
  describeRange,
  hasActiveFilters,
  lastPage,
  parseQuery,
  toQueryParams,
} from './customers-list.query';

type LoadState = 'loading' | 'ready' | 'error';

@Component({
  selector: 'app-customers-list-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, CkControlsModule],
  templateUrl: './customers-list.component.html',
  styleUrls: ['../_shared/page-layout.scss', './customers-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomersListComponent {
  private readonly api = inject(CustomerListApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(CkDialogService);
  private readonly reload$ = new BehaviorSubject(0);

  protected readonly stateOptions = AU_STATES;
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly sortOptions = SORT_OPTIONS;

  /** The filter controls. The address bar is the source of truth, this form only mirrors it. */
  protected readonly filters = new FormGroup({
    states: new FormControl<string[]>([], { nonNullable: true }),
    status: new FormControl<string>('all', { nonNullable: true }),
    period: new FormControl<[string, string] | null>(null),
    sort: new FormControl<SortKey>('name', { nonNullable: true }),
  });

  protected readonly query = signal<ListQuery>(parseQuery(this.route.snapshot.queryParamMap));
  protected readonly loadState = signal<LoadState>('loading');
  protected readonly rows = signal<CustomerRow[]>([]);
  protected readonly total = signal(0);
  protected readonly removingId = signal<string | null>(null);

  protected readonly filtered = computed(() => hasActiveFilters(this.query()));
  protected readonly rangeText = computed(() => describeRange(this.query().page, this.query().pageSize, this.total()));
  protected readonly hasPrev = computed(() => this.query().page > 1);
  protected readonly hasNext = computed(() => this.query().page < lastPage(this.total(), this.query().pageSize));

  constructor() {
    // Address bar (or a reload) -> query -> request. switchMap drops a slow, out-of-date response
    // when a newer one is asked for, so old results can never overwrite new ones.
    combineLatest([this.route.queryParamMap.pipe(map(parseQuery)), this.reload$])
      .pipe(
        map(([q]) => q),
        tap((q) => {
          this.query.set(q);
          this.mirror(q);
          this.loadState.set('loading');
        }),
        switchMap((q) =>
          this.api.list(q).pipe(
            catchError(() => {
              this.loadState.set('error');
              return EMPTY; // keep the stream alive so Try again works
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        this.rows.set(page.items);
        this.total.set(page.total);
        this.loadState.set('ready');
        // A link to a page past the end (or the last row deleted) goes to the last real page.
        const last = lastPage(page.total, this.query().pageSize);
        if (this.query().page > last) {
          this.go({ page: last });
        }
      });

    // Filters -> address bar. Any filter change starts again from page 1.
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => {
      this.go({
        states: v.states ?? [],
        status: v.status === 'active' || v.status === 'inactive' ? v.status : null,
        from: v.period?.[0] ?? null,
        to: v.period?.[1] ?? null,
        sort: v.sort ?? 'name',
        page: 1,
      });
    });
  }

  protected onSearch(text: string): void {
    this.go({ q: text, page: 1 });
  }

  protected clearFilters(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: toQueryParams({ sort: this.query().sort }) });
  }

  protected retry(): void {
    this.reload$.next(this.reload$.value + 1);
  }

  protected prev(): void {
    this.go({ page: this.query().page - 1 });
  }

  protected next(): void {
    this.go({ page: this.query().page + 1 });
  }

  protected addCustomer(): void {
    void this.router.navigate(['/customers', 'new']);
  }

  protected async remove(row: CustomerRow): Promise<void> {
    if (this.removingId()) {
      return;
    }
    if (!(await this.dialogs.deleteAsync(`Delete ${row.businessName}? This cannot be undone.`, { title: 'Delete customer' }))) {
      return;
    }
    this.removingId.set(row.id);
    this.api.remove(row.id).subscribe({
      next: () => {
        this.removingId.set(null);
        this.toast.success('Customer deleted');
        this.retry();
      },
      error: (err: HttpErrorResponse) => {
        this.removingId.set(null);
        this.dialogs.error(err);
      },
    });
  }

  /** Changes part of the query in the address bar. The page then reloads from it. */
  private go(change: Partial<ListQuery>): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: toQueryParams({ ...this.query(), ...change }) });
  }

  /** Makes the filter controls show what the address bar says, without causing another navigation. */
  private mirror(q: ListQuery): void {
    this.filters.patchValue(
      { states: q.states, status: q.status ?? 'all', period: q.from && q.to ? [q.from, q.to] : null, sort: q.sort },
      { emitEvent: false },
    );
  }
}
