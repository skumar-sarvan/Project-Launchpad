import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { SpecItem } from './chat';
import { MarkdownPipe } from './markdown.pipe';

/** The one-page spec. Nothing is built until the developer approves it. */
@Component({
  selector: 'app-spec-card',
  imports: [FormsModule, MarkdownPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .sp {
      border: 1px solid var(--bs-border-color);
      border-radius: var(--bs-border-radius-lg);
      background: var(--bs-body-bg);
      overflow: hidden;
    }
    .sp__head {
      padding: 0.85rem 1.1rem 0.5rem;
    }
    .sp__kicker {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--bs-secondary-color);
    }
    .sp__title {
      margin: 0.1rem 0 0;
      font-size: 1.05rem;
      font-weight: 600;
    }
    .sp__body {
      position: relative;
      padding: 0 1.1rem;
      max-block-size: 15rem;
      overflow: hidden;
      font-size: 0.9rem;
    }
    .sp__body.is-open {
      max-block-size: none;
    }
    .sp__body:not(.is-open)::after {
      content: '';
      position: absolute;
      inset-inline: 0;
      inset-block-end: 0;
      block-size: 3.5rem;
      background: linear-gradient(transparent, var(--bs-body-bg));
      pointer-events: none;
    }
    .sp__more {
      display: block;
      margin: 0.25rem 1.1rem 0;
      padding: 0;
      border: 0;
      background: none;
      color: var(--bs-primary);
      font-size: 0.875rem;
    }
    .sp__foot {
      padding: 0.85rem 1.1rem 1rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }
    .sp__done {
      padding: 0.6rem 1.1rem;
      border-block-start: 1px solid var(--bs-border-color-translucent);
      font-size: 0.875rem;
      color: var(--bs-secondary-color);
    }
  `,
  template: `
    <div class="sp">
      <div class="sp__head">
        <div class="sp__kicker">The plan</div>
        <h2 class="sp__title">{{ item().title }}</h2>
      </div>
      <div class="sp__body lp-markdown" [class.is-open]="open() || !!item().answered" [innerHTML]="item().markdown | md"></div>
      @if (!item().answered) {
        <button type="button" class="sp__more" (click)="open.set(!open())">{{ open() ? 'Show less' : 'Read the whole plan' }}</button>
      }

      @if (item().answered; as done) {
        <div class="sp__done">{{ done }}</div>
      } @else if (changing()) {
        <div class="sp__foot d-block">
          <label class="form-label fw-semibold" for="spec-changes">What should change?</label>
          <textarea id="spec-changes" class="form-control mb-2" rows="3" [(ngModel)]="changes" placeholder="For example: make it two steps, add a phone number, no unsaved-changes warning"></textarea>
          <div class="d-flex justify-content-end gap-2">
            <button type="button" class="btn btn-outline-secondary" (click)="changing.set(false)">Back</button>
            <button type="button" class="btn btn-primary" [disabled]="!changes.trim()" (click)="requestChanges()">Send changes</button>
          </div>
        </div>
      } @else {
        <div class="sp__foot">
          <button type="button" class="btn btn-link px-0" (click)="changing.set(true)">Ask for changes</button>
          <button type="button" class="btn btn-primary" (click)="approve()">Approve and build</button>
        </div>
      }
    </div>
  `,
})
export class SpecCard {
  readonly item = input.required<SpecItem>();
  readonly decide = output<{ content: string; summary: string }>();

  protected readonly changing = signal(false);
  protected readonly open = signal(false);
  protected changes = '';

  protected approve(): void {
    this.decide.emit({ content: 'Approved. Build it.', summary: 'You approved the plan.' });
  }

  protected requestChanges(): void {
    const text = this.changes.trim();
    this.decide.emit({ content: `Changes requested before building: ${text}`, summary: `You asked for changes: ${text}` });
  }
}
