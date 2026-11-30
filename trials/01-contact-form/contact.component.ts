import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { CkControlsModule } from '@ck-core/ck-controls';
import { ContactApi, toContactRequest } from './contact.api';
import { CONTACT_TOPICS, MESSAGE_MAX_LENGTH, createContactForm } from './contact.form';

type Status = 'idle' | 'sending' | 'sent' | 'error';

@Component({
  selector: 'app-contact-page',
  standalone: true,
  imports: [ReactiveFormsModule, CkControlsModule],
  templateUrl: './contact.component.html',
  styleUrls: ['../_shared/page-layout.scss', './contact.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactComponent {
  private readonly api = inject(ContactApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly topics = CONTACT_TOPICS;
  protected readonly messageMax = MESSAGE_MAX_LENGTH;
  protected readonly form = createContactForm();

  protected readonly status = signal<Status>('idle');
  protected readonly errorMessage = signal('');
  protected readonly sentTo = signal('');

  protected submit(): void {
    if (this.status() === 'sending') {
      return; // block a double submit
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // show every message
      this.focusFirstInvalid();
      return;
    }

    this.status.set('sending');
    this.errorMessage.set('');
    const value = this.form.getRawValue();

    this.api.send(toContactRequest(value)).subscribe({
      next: () => {
        this.sentTo.set(value.email.trim());
        this.status.set('sent');
      },
      error: (err) => {
        // The form keeps the user's data so they can try again.
        this.errorMessage.set(err?.error?.message ?? 'We could not send your message. Please try again.');
        this.status.set('error');
      },
    });
  }

  protected sendAnother(): void {
    this.form.reset({ topic: CONTACT_TOPICS[0].id }); // clears everything, keeps the default topic
    this.status.set('idle');
  }

  private focusFirstInvalid(): void {
    this.host.nativeElement
      .querySelector<HTMLElement>('.ng-invalid:not(form) input, .ng-invalid:not(form) textarea')
      ?.focus();
  }
}
