import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../_shared/core/api.service';

export interface ContactFormValue {
  fullName: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
  consent: boolean;
}

/** What the API receives. Placeholder shape, to be matched to the real endpoint. */
export interface ContactRequest {
  fullName: string;
  email: string;
  phone?: string;
  topic: string;
  message: string;
}

export function toContactRequest(v: ContactFormValue): ContactRequest {
  const phone = v.phone.trim();
  return {
    fullName: v.fullName.trim(),
    email: v.email.trim(),
    ...(phone ? { phone } : {}),
    topic: v.topic,
    message: v.message.trim(),
  };
}

@Injectable({ providedIn: 'root' })
export class ContactApi {
  private readonly api = inject(ApiService);

  // Placeholder endpoint: POST /api/contact (to be connected)
  send(request: ContactRequest): Observable<void> {
    return this.api.post<void>('contact', request);
  }
}
