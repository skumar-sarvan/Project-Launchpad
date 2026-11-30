import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../_shared/core/api.service';
import { createOnboardingForm } from './onboarding.form';

/** Placeholder API shape, to be matched to the real endpoint. */
export interface OnboardingRequest {
  type: 'company' | 'individual';
  firstName: string;
  lastName: string;
  business?: { businessName: string; abn: string; businessType: string };
  contact: { email: string; phone?: string; street: string; suburb: string; state: string; postcode: string };
  preferences: { contactDays: number[]; contactWindow: string; marketing: boolean };
  documentPaths: string[];
}

/** Reads from the form's `value`, which leaves out the disabled business group for individuals. */
export function toOnboardingRequest(form: ReturnType<typeof createOnboardingForm>): OnboardingRequest {
  const v = form.value;
  const phone = v.contact?.phone?.trim();
  return {
    type: v.about!.type!,
    firstName: v.about!.firstName!.trim(),
    lastName: v.about!.lastName!.trim(),
    ...(v.business
      ? {
          business: {
            businessName: v.business.businessName!.trim(),
            abn: v.business.abn!.replace(/\s/g, ''),
            businessType: v.business.businessType!,
          },
        }
      : {}),
    contact: {
      email: v.contact!.email!.trim().toLowerCase(),
      ...(phone ? { phone } : {}),
      street: v.contact!.street!.trim(),
      suburb: v.contact!.suburb!.trim(),
      state: v.contact!.state!,
      postcode: v.contact!.postcode!.trim(),
    },
    preferences: {
      contactDays: [...v.preferences!.contactDays!].sort(),
      contactWindow: v.preferences!.contactWindow!,
      marketing: v.preferences!.marketing!,
    },
    documentPaths: v.preferences!.documents ?? [],
  };
}

@Injectable({ providedIn: 'root' })
export class OnboardingApi {
  private readonly api = inject(ApiService);

  // Placeholder endpoint: POST /api/onboarding (to be connected). Returns a reference number.
  submit(request: OnboardingRequest): Observable<{ reference: string }> {
    return this.api.post<{ reference: string }>('onboarding', request);
  }
}
