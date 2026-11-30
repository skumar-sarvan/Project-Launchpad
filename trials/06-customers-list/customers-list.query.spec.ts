import { convertToParamMap } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { toListParams } from './customers-list.api';
import { describeRange, hasActiveFilters, lastPage, parseQuery, toQueryParams } from './customers-list.query';

const parse = (o: Record<string, string>) => parseQuery(convertToParamMap(o));

describe('reading the address bar', () => {
  it('uses safe defaults for an empty or broken address', () => {
    const q = parse({ page: 'abc', sort: 'hack', status: 'x', from: 'tomorrow', states: 'NSW,XX' });
    expect(q.page).toBe(1);
    expect(q.sort).toBe('name');
    expect(q.status).toBeNull();
    expect(q.from).toBeNull();
    expect(q.states).toEqual(['NSW']);
  });

  it('rejects page 0 and negative pages', () => {
    expect(parse({ page: '0' }).page).toBe(1);
    expect(parse({ page: '-3' }).page).toBe(1);
  });

  it('keeps valid values and trims the search text', () => {
    const q = parse({ q: '  acme ', states: 'NSW,VIC', status: 'active', from: '2026-01-01', to: '2026-01-31', sort: '-created', page: '3' });
    expect(q).toMatchObject({ q: 'acme', states: ['NSW', 'VIC'], status: 'active', from: '2026-01-01', sort: '-created', page: 3 });
  });
});

describe('writing the address bar', () => {
  it('leaves out defaults and empty values', () => {
    const params = toQueryParams({ q: '', states: [], status: null, sort: 'name', page: 1 });
    expect(Object.values(params).every((v) => v === null)).toBe(true);
  });

  it('round-trips a full query', () => {
    const q = parse({ q: 'acme', states: 'NSW,VIC', status: 'inactive', from: '2026-01-01', to: '2026-01-31', sort: 'created', page: '2' });
    const params = toQueryParams(q) as Record<string, string>;
    expect(parse(params)).toEqual(q);
  });
});

describe('request, counts and filters', () => {
  it('only sends filters that are set', () => {
    const params = toListParams(parse({ q: 'acme' }));
    expect(params).toEqual({ page: 1, pageSize: 25, sort: 'name', q: 'acme' });
  });

  it('describes the range', () => {
    expect(describeRange(1, 25, 0)).toBe('No results');
    expect(describeRange(1, 25, 132)).toBe('Showing 1 to 25 of 132');
    expect(describeRange(6, 25, 132)).toBe('Showing 126 to 132 of 132');
  });

  it('works out the last page', () => {
    expect(lastPage(0, 25)).toBe(1);
    expect(lastPage(25, 25)).toBe(1);
    expect(lastPage(26, 25)).toBe(2);
  });

  it('knows when filters are active (sort and page do not count)', () => {
    expect(hasActiveFilters(parse({ sort: '-created', page: '4' }))).toBe(false);
    expect(hasActiveFilters(parse({ status: 'active' }))).toBe(true);
  });
});
