import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../_shared/core/api.service';

/** Placeholder API shape, to be matched to the real endpoint. */
export interface Customer {
  id: string;
  code: string; // set by the system, never edited
  version: string; // row version, sent back on save to detect another person's change
  businessName: string;
  tradingName: string | null;
  abn: string;
  email: string;
  phone: string | null;
  street: string | null;
  suburb: string | null;
  state: string | null;
  postcode: string | null;
  logoPath: string | null;
  notes: string | null;
}

export interface CustomerFormValue {
  businessName: string;
  tradingName: string;
  abn: string;
  email: string;
  phone: string;
  street: string;
  suburb: string;
  state: string | null;
  postcode: string;
  logoPath: string | null;
  notes: string;
}

export type UpdateCustomerRequest = Omit<Customer, 'id' | 'code'>;

export const AU_STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'].map((s) => ({ id: s, name: s }));

export function toFormValue(c: Customer): CustomerFormValue {
  return {
    businessName: c.businessName,
    tradingName: c.tradingName ?? '',
    abn: c.abn,
    email: c.email,
    phone: c.phone ?? '',
    street: c.street ?? '',
    suburb: c.suburb ?? '',
    state: c.state,
    postcode: c.postcode ?? '',
    logoPath: c.logoPath,
    notes: c.notes ?? '',
  };
}

/** Empty optional text becomes null so the API clears the value instead of storing "". */
export function toUpdateRequest(v: CustomerFormValue, version: string): UpdateCustomerRequest {
  const orNull = (s: string) => (s.trim() ? s.trim() : null);
  return {
    version,
    businessName: v.businessName.trim(),
    tradingName: orNull(v.tradingName),
    abn: v.abn.replace(/\s/g, ''),
    email: v.email.trim().toLowerCase(),
    phone: orNull(v.phone),
    street: orNull(v.street),
    suburb: orNull(v.suburb),
    state: v.state,
    postcode: orNull(v.postcode),
    logoPath: v.logoPath,
    notes: orNull(v.notes),
  };
}

@Injectable({ providedIn: 'root' })
export class CustomerApi {
  private readonly api = inject(ApiService);

  // Placeholder endpoints: GET/PUT/DELETE /api/customers/{id} (to be connected)
  get(id: string): Observable<Customer> {
    return this.api.get<Customer>(`customers/${id}`);
  }
  update(id: string, request: UpdateCustomerRequest): Observable<Customer> {
    return this.api.put<Customer>(`customers/${id}`, request);
  }
  remove(id: string): Observable<void> {
    return this.api.delete<void>(`customers/${id}`);
  }
}
