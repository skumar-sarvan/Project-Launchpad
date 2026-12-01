import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { type AskItem, defaultAnswers, formatAnswers } from './chat';

/** One answered question, for the summary. */
interface Answered {
  question: string;
  answer: string;
}

/**
 * The assistant's questions, one at a time. Every question starts with its suggested answer already chosen, so the
 * quickest way through is to press Continue. Once answered, the card shrinks to a short summary.
 */
@Component({
  selector: 'app-ask-card',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .qa {
      border: 1px solid var(--bs-border-color);
      border-radius: var(--bs-border-radius-lg);
      background: var(--bs-body-bg);
      padding: 1rem 1.1rem;
    }
    .qa__top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-block-end: 0.6rem;
      font-size: 0.8rem;
      color: var(--bs-secondary-color);
    }
    .qa__bar {
      flex: 1;
      block-size: 3px;
      border-radius: 3px;
      background: var(--bs-border-color);
      overflow: hidden;
    }
    .qa__bar > span {
      display: block;
      block-size: 100%;
      background: var(--bs-primary);
      transition: inline-size 0.2s;
    }
    .qa__q {
      margin: 0 0 0.25rem;
      font-size: 1.05rem;
      font-weight: 600;
      line-height: 1.35;
    }
    .qa__help {
      margin: 0 0 0.75rem;
      color: var(--bs-secondary-color);
      font-size: 0.875rem;
    }
    .qa__opts {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      margin-block-start: 0.75rem;
    }
    .qa__opt {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.55rem 0.8rem;
      text-align: start;
      border: 1px solid var(--bs-border-color);
      border-radius: var(--bs-border-radius);
      background: var(--bs-body-bg);
    }
    .qa__opt:hover {
      border-color: var(--bs-primary);
    }
    .qa__opt:focus-visible {
      outline: 2px solid var(--bs-primary);
      outline-offset: 2px;
    }
    .qa__opt.is-on {
      border-color: var(--bs-primary);
      background: var(--bs-primary-bg-subtle);
    }
    .qa__mark {
      flex: none;
      inline-size: 1.05rem;
      block-size: 1.05rem;
      display: grid;
      place-items: center;
      border: 1.5px solid var(--bs-border-color);
      border-radius: 50%;
      font-size: 0.7rem;
      line-height: 1;
    }
    .qa__opt.is-multi .qa__mark {
      border-radius: 0.25rem;
    }
    .qa__opt.is-on .qa__mark {
      background: var(--bs-primary);
      border-color: var(--bs-primary);
      color: var(--bs-white);
    }
    .qa__foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-block-start: 1rem;
    }
    .qa__sum {
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: 0.9rem;
    }
    .qa__sum li {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding-block: 0.3rem;
      border-block-start: 1px solid var(--bs-border-color-translucent);
    }
    .qa__sum li:first-child {
      border-block-start: 0;
    }
    .qa__sum span:first-child {
      color: var(--bs-secondary-color);
    }
    .qa__sum span:last-child {
      text-align: end;
      font-weight: 500;
    }
  `,
  template: `
    @if (item().answered; as done) {
      <div class="qa">
        <div class="qa__top"><strong class="text-body">Your answers</strong></div>
        @if (summary(done); as rows) {
          <ul class="qa__sum">
            @for (r of rows; track r.question) {
              <li><span>{{ r.question }}</span><span>{{ r.answer }}</span></li>
            }
          </ul>
        }
      </div>
    } @else {
      @if (current(); as q) {
        <form class="qa" (ngSubmit)="next()">
          <div class="qa__top">
            <span>Question {{ index() + 1 }} of {{ total() }}</span>
            <span class="qa__bar" aria-hidden="true"><span [style.inline-size.%]="((index() + 1) / total()) * 100"></span></span>
          </div>

          @if (index() === 0 && item().intro) {
            <p class="qa__help">{{ item().intro }}</p>
          }

          <h2 class="qa__q" [id]="heading()">{{ q.question }}</h2>
          @if (q.helpText) {
            <p class="qa__help">{{ q.helpText }}</p>
          }

          @if (q.options?.length) {
            <div class="qa__opts" [attr.role]="q.multiple ? 'group' : 'radiogroup'" [attr.aria-labelledby]="heading()">
              @for (o of q.options; track o) {
                <button
                  type="button"
                  class="qa__opt"
                  [class.is-on]="chosen(q.id, o)"
                  [class.is-multi]="q.multiple"
                  [attr.role]="q.multiple ? 'checkbox' : 'radio'"
                  [attr.aria-checked]="chosen(q.id, o)"
                  (click)="pick(q.id, o, !!q.multiple)"
                >
                  <span class="qa__mark" aria-hidden="true">{{ chosen(q.id, o) ? '✓' : '' }}</span>
                  <span>{{ o }}</span>
                </button>
              }
            </div>
          } @else {
            <input class="form-control" type="text" [attr.aria-labelledby]="heading()" [ngModel]="text(q.id)" (ngModelChange)="set(q.id, $event)" [name]="q.id" autocomplete="off" />
          }

          <div class="qa__foot">
            <span class="d-flex gap-2">
              @if (index() > 0) {
                <button type="button" class="btn btn-sm btn-outline-secondary" (click)="back()">Back</button>
              }
              <button type="button" class="btn btn-sm btn-link px-0" (click)="useDefaults()">Use suggested answers for all</button>
            </span>
            <button type="submit" class="btn btn-primary">{{ last() ? 'Continue' : 'Next' }}</button>
          </div>
        </form>
      }
    }
  `,
})
export class AskCard {
  readonly item = input.required<AskItem>();
  readonly answer = output<{ content: string }>();

  protected readonly values = signal<Record<string, string | string[]>>({});
  protected readonly index = signal(0);
  private readonly defaults = computed(() => defaultAnswers(this.item().questions));
  protected readonly total = computed(() => this.item().questions.length);
  protected readonly current = computed(() => this.item().questions[this.index()] ?? null);
  protected readonly last = computed(() => this.index() >= this.total() - 1);

  constructor() {
    queueMicrotask(() => this.values.set(this.defaults()));
  }

  protected heading(): string {
    return `qa-${this.item().toolUseId}-${this.index()}`.replace(/\W+/g, '-');
  }

  protected chosen(id: string, option: string): boolean {
    const v = this.values()[id];
    return Array.isArray(v) ? v.includes(option) : v === option;
  }

  protected text(id: string): string {
    const v = this.values()[id];
    return Array.isArray(v) ? v.join(', ') : (v ?? '');
  }

  protected set(id: string, value: string): void {
    this.values.update((v) => ({ ...v, [id]: value }));
  }

  /** A single-choice question moves on by itself after a pick, unless it is the last one. */
  protected pick(id: string, option: string, multiple: boolean): void {
    if (multiple) {
      this.values.update((all) => {
        const current = Array.isArray(all[id]) ? (all[id] as string[]) : [];
        return { ...all, [id]: current.includes(option) ? current.filter((o) => o !== option) : [...current, option] };
      });
      return;
    }
    this.set(id, option);
    if (!this.last()) setTimeout(() => this.next(), 180);
  }

  protected next(): void {
    if (this.last()) this.send();
    else this.index.update((i) => i + 1);
  }

  protected back(): void {
    this.index.update((i) => Math.max(0, i - 1));
  }

  protected useDefaults(): void {
    this.values.set(this.defaults());
    this.send();
  }

  private send(): void {
    this.answer.emit({ content: formatAnswers(this.item().questions, this.values()) });
  }

  /** "- id (Question text): answer" lines, shown as a short list of question and answer. */
  protected summary(text: string): Answered[] {
    return text
      .split('\n')
      .map((line) => /^- \S+ \((.*)\): (.*)$/.exec(line))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => ({ question: m[1], answer: m[2] }));
  }
}
