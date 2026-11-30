import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { SpecItem } from './chat';
import { MarkdownPipe } from './markdown.pipe';

/** The one-page spec. Nothing is built until the developer approves it. */
@Component({
  selector: 'app-spec-card',
  imports: [FormsModule, MarkdownPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card border-primary-subtle">
      <div class="card-header bg-primary-subtle d-flex align-items-center justify-content-between">
        <span class="fw-semibold">Spec: {{ item().title }}</span>
        <span class="small text-secondary">Check this before anything is built</span>
      </div>
      <div class="card-body">
        <div class="lp-markdown" [innerHTML]="item().markdown | md"></div>
      </div>

      @if (item().answered; as done) {
        <div class="card-footer text-secondary small">{{ done }}</div>
      } @else {
        <div class="card-footer">
          @if (changing()) {
            <label class="form-label fw-semibold" for="spec-changes">What should change?</label>
            <textarea id="spec-changes" class="form-control mb-2" rows="3" [(ngModel)]="changes" placeholder="For example: make it two steps, add a phone number, no unsaved-changes warning"></textarea>
            <div class="d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-outline-secondary" (click)="changing.set(false)">Back</button>
              <button type="button" class="btn btn-primary" [disabled]="!changes.trim()" (click)="requestChanges()">Send changes</button>
            </div>
          } @else {
            <div class="d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-outline-secondary" (click)="changing.set(true)">Ask for changes</button>
              <button type="button" class="btn btn-primary" (click)="approve()">Approve and build</button>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class SpecCard {
  readonly item = input.required<SpecItem>();
  readonly decide = output<{ content: string; summary: string }>();

  protected readonly changing = signal(false);
  protected changes = '';

  protected approve(): void {
    this.decide.emit({ content: 'Approved. Build it.', summary: 'You approved this spec.' });
  }

  protected requestChanges(): void {
    const text = this.changes.trim();
    this.decide.emit({ content: `Changes requested before building: ${text}`, summary: `You asked for changes: ${text}` });
  }
}
