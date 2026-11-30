import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../_shared/core/api.service';
import { ListQuery } from './customers-list.query';

/** Placeholder API shape, to be matched to the real endpoint. */
export interface CustomerRow {
  id: string;
  code: string;
  businessName: string;
  state: string | null;
  status: 'active' | 'inactive';
  createdAt: string; // ISO date
}

export interface CustomerPage {
  items: CustomerRow[];
  total: number;
}

/** Only sends the filters that are set. */
export function toListParams(q: ListQuery): Record<string, string | number> {
  return {
    page: q.page,
    pageSize: q.pageSize,
    sort: q.sort,
    ...(q.q ? { q: q.q } : {}),
    ...(q.states.length ? { states: q.states.join(',') } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.from ? { from: q.from } : {}),
    ...(q.to ? { to: q.to } : {}),
  };
}

@Injectable({ providedIn: 'root' })
export class CustomerListApi {
  private readonly api = inject(ApiService);

  // Placeholder endpoints: GET /api/customers, DELETE /api/customers/{id} (to be connected)
  list(q: ListQuery): Observable<CustomerPage> {
    return this.api.get<CustomerPage>('customers', toListParams(q));
  }
  remove(id: string): Observable<void> {
    return this.api.delete<void>(`customers/${id}`);
  }
}
