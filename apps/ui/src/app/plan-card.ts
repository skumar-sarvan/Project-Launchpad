import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { SpecItem } from './core/chat';
import { MarkdownPipe } from './core/markdown.pipe';

/** The assistant's one-page plan. Nothing is built until the developer approves it. */
@Component({
  selector: 'lp-plan-card',
  imports: [FormsModule, MarkdownPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .head {
      padding: 14px 18px 4px;
    }
    .kicker {
      color: var(--muted);
      font-size: 12px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .title {
      margin-top: 2px;
      font-size: 16px;
      font-weight: 600;
    }
    .body {
      position: relative;
      max-height: 15rem;
      padding: 0 18px;
      overflow: hidden;
    }
    .body.open {
      max-height: none;
    }
    .body:not(.open)::after {
      content: '';
      position: absolute;
      inset: auto 0 0 0;
      height: 3.5rem;
      background: linear-gradient(transparent, var(--panel));
      pointer-events: none;
    }
    .more {
      display: block;
      margin: 4px 18px 0;
      padding: 0;
      border: 0;
      background: none;
      color: var(--accent);
    }
    .foot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 18px 16px;
    }
    .done {
      padding: 10px 18px;
      border-top: 1px solid var(--line);
      color: var(--muted);
    }
  `,
  template: `
    <div class="card">
      <div class="head">
        <div class="kicker">The plan</div>
        <div class="title">{{ item().title }}</div>
      </div>
      <div class="body md" [class.open]="open() || !!item().answered" [innerHTML]="item().markdown | md"></div>
      @if (!item().answered) {
        <button type="button" class="more" (click)="open.set(!open())">{{ open() ? 'Show less' : 'Read the whole plan' }}</button>
      }
      @if (item().answered; as done) {
        <div class="done">{{ done }}</div>
      } @else if (changing()) {
        <div class="foot" style="display: block">
          <label for="changes" style="display: block; font-weight: 600; margin-bottom: 6px">What should change?</label>
          <textarea id="changes" class="input" rows="3" placeholder="For example: make it two steps, add a phone number" [ngModel]="changes()" (ngModelChange)="changes.set($event)"></textarea>
          <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px">
            <button type="button" class="btn" (click)="changing.set(false)">Back</button>
            <button type="button" class="btn pri" [disabled]="!changes().trim()" (click)="requestChanges()">Send changes</button>
          </div>
        </div>
      } @else {
        <div class="foot">
          <button type="button" class="btn ghost" (click)="changing.set(true)">Ask for changes</button>
          <button type="button" class="btn pri" (click)="approve()">Approve and build</button>
        </div>
      }
    </div>
  `,
})
export class PlanCard {
  readonly item = input.required<SpecItem>();
  readonly decide = output<{ content: string; summary: string }>();

  protected readonly changing = signal(false);
  protected readonly open = signal(false);
  protected readonly changes = signal('');

  protected approve(): void {
    this.decide.emit({ content: 'Approved. Build it.', summary: 'You approved the plan.' });
  }

  protected requestChanges(): void {
    const text = this.changes().trim();
    this.decide.emit({ content: `Changes requested before building: ${text}`, summary: `You asked for changes: ${text}` });
  }
}
