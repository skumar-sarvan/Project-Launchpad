import { ParamMap } from '@angular/router';

export type SortKey = 'name' | '-name' | 'created' | '-created';

export interface ListQuery {
  q: string;
  states: string[];
  status: 'active' | 'inactive' | null;
  from: string | null; // YYYY-MM-DD
  to: string | null; // YYYY-MM-DD
  sort: SortKey;
  page: number;
  pageSize: number;
}

export const PAGE_SIZE = 25;
export const DEFAULT_SORT: SortKey = 'name';
export const AU_STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'].map((s) => ({ id: s, name: s }));
/** A single-select filter needs an explicit "All" choice, so the user can undo it. 'all' is never sent to the API. */
export const STATUS_OPTIONS = [
  { id: 'all', name: 'All statuses' },
  { id: 'active', name: 'Active' },
  { id: 'inactive', name: 'Inactive' },
];
export const SORT_OPTIONS: { id: SortKey; name: string }[] = [
  { id: 'name', name: 'Name A to Z' },
  { id: '-name', name: 'Name Z to A' },
  { id: '-created', name: 'Newest first' },
  { id: 'created', name: 'Oldest first' },
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STATE_IDS = AU_STATES.map((s) => s.id);
const SORT_IDS = SORT_OPTIONS.map((s) => s.id);

/** Reads the address bar. Anything unexpected falls back to a safe default, so a hand-edited link cannot break the page. */
export function parseQuery(params: ParamMap): ListQuery {
  const page = Number.parseInt(params.get('page') ?? '1', 10);
  const status = params.get('status');
  const from = params.get('from');
  const to = params.get('to');
  const sort = params.get('sort') as SortKey | null;
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    states: (params.get('states') ?? '').split(',').filter((s) => STATE_IDS.includes(s)),
    status: status === 'active' || status === 'inactive' ? status : null,
    from: from && DATE.test(from) ? from : null,
    to: to && DATE.test(to) ? to : null,
    sort: sort && SORT_IDS.includes(sort) ? sort : DEFAULT_SORT,
    page: Number.isFinite(page) && page >= 1 ? page : 1,
    pageSize: PAGE_SIZE,
  };
}

/** Writes the address bar. Defaults are left out so links stay short, and empty values are dropped. */
export function toQueryParams(q: Partial<ListQuery>): Record<string, string | null> {
  return {
    q: q.q?.trim() || null,
    states: q.states?.length ? q.states.join(',') : null,
    status: q.status ?? null,
    from: q.from ?? null,
    to: q.to ?? null,
    sort: q.sort && q.sort !== DEFAULT_SORT ? q.sort : null,
    page: q.page && q.page > 1 ? String(q.page) : null,
  };
}

export function hasActiveFilters(q: ListQuery): boolean {
  return !!(q.q || q.states.length || q.status || q.from || q.to);
}

/** "Showing 26 to 50 of 132", or "No results". */
export function describeRange(page: number, pageSize: number, total: number): string {
  if (total === 0) {
    return 'No results';
  }
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return `Showing ${first} to ${last} of ${total}`;
}

export function lastPage(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}
