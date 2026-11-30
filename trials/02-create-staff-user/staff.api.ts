import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../_shared/core/api.service';

export interface Role {
  id: string;
  name: string;
}

export interface StaffFormValue {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  roleId: string | null;
  startDate: string | null; // ck-date gives 'YYYY-MM-DDTHH:mm:ss', or '' / null when cleared
  isActive: boolean;
  password: string;
  confirmPassword: string;
}

/** Placeholder API shape, to be matched to the real endpoint. */
export interface CreateStaffRequest {
  firstName: string;
  lastName: string;
  email: string;
  mobile?: string;
  roleId: string;
  startDate?: string; // YYYY-MM-DD
  isActive: boolean;
  password: string; // never logged, never shown again
}

export function toCreateStaffRequest(v: StaffFormValue): CreateStaffRequest {
  const mobile = v.mobile.trim();
  const startDate = v.startDate ? v.startDate.slice(0, 10) : '';
  return {
    firstName: v.firstName.trim(),
    lastName: v.lastName.trim(),
    email: v.email.trim().toLowerCase(),
    ...(mobile ? { mobile } : {}),
    roleId: v.roleId as string,
    ...(startDate ? { startDate } : {}),
    isActive: v.isActive,
    password: v.password, // confirmPassword is deliberately left out
  };
}

@Injectable({ providedIn: 'root' })
export class StaffApi {
  private readonly api = inject(ApiService);

  // Placeholder endpoints: GET /api/roles, POST /api/staff (to be connected)
  roles(): Observable<Role[]> {
    return this.api.get<Role[]>('roles');
  }
  create(request: CreateStaffRequest): Observable<{ id: string }> {
    return this.api.post<{ id: string }>('staff', request);
  }
}
