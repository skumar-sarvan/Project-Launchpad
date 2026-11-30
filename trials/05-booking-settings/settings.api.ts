import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin } from 'rxjs';
import { ApiService } from '../_shared/core/api.service';
import { BookingSettings, UpdateSettingsRequest } from './settings.form';

export interface Service {
  id: string;
  name: string;
}

@Injectable({ providedIn: 'root' })
export class SettingsApi {
  private readonly api = inject(ApiService);

  // Placeholder endpoints: GET /api/booking-settings, GET /api/services, PUT /api/booking-settings (to be connected)
  load(): Observable<{ settings: BookingSettings; services: Service[] }> {
    return forkJoin({
      settings: this.api.get<BookingSettings>('booking-settings'),
      services: this.api.get<Service[]>('services'),
    });
  }
  save(request: UpdateSettingsRequest): Observable<BookingSettings> {
    return this.api.put<BookingSettings>('booking-settings', request);
  }
}
