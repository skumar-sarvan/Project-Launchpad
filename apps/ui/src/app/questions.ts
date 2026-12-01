import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { type AskItem, defaultAnswers, formatAnswers } from './core/chat';

/**
 * The assistant's questions, one at a time. Every question starts with its suggested answer already chosen, so the
 * quickest way through is to press Next. Once answered, the card shrinks to a short summary.
 */
@Component({
  selector: 'lp-questions',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .qa {
      padding: 16px 18px;
    }
    .top {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 10px;
      color: var(--muted);
      font-size: 12px;
    }
    .bar {
      flex: 1;
      height: 3px;
      overflow: hidden;
      border-radius: 3px;
      background: var(--line);
    }
    .bar > span {
      display: block;
      height: 100%;
      background: var(--accent);
      transition: width 0.2s;
    }
    .q {
      margin: 0 0 4px;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.35;
    }
    .help {
      margin: 0 0 12px;
      color: var(--muted);
    }
    .opts {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 12px;
    }
    .opt {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--panel);
      text-align: start;
    }
    .opt:hover {
      border-color: var(--accent);
    }
    .opt.on {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .mark {
      flex: none;
      display: grid;
      place-items: center;
      width: 16px;
      height: 16px;
      border: 1.5px solid var(--line);
      border-radius: 50%;
      font-size: 10px;
      line-height: 1;
    }
    .opt.multi .mark {
      border-radius: 4px;
    }
    .opt.on .mark {
      border-color: var(--accent);
      background: var(--accent);
      color: var(--accent-ink);
    }
    .foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: 16px;
    }
    .sum {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .sum li {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 5px 0;
      border-top: 1px solid var(--line);
    }
    .sum li:first-child {
      border-top: 0;
    }
    .sum li span:first-child {
      color: var(--muted);
    }
    .sum li span:last-child {
      text-align: end;
      font-weight: 500;
    }
  `,
  template: `
    <div class="card qa">
      @if (item().answered; as done) {
        <div class="top"><strong style="color: var(--ink)">Your answers</strong></div>
        <ul class="sum">
          @for (r of summary(done); track r.question) {
            <li><span>{{ r.question }}</span><span>{{ r.answer }}</span></li>
          }
        </ul>
      } @else if (current(); as q) {
        <form (ngSubmit)="next()">
          <div class="top">
            <span>Question {{ index() + 1 }} of {{ total() }}</span>
            <span class="bar" aria-hidden="true"><span [style.width.%]="((index() + 1) / total()) * 100"></span></span>
          </div>
          @if (index() === 0 && item().intro) {
            <p class="help">{{ item().intro }}</p>
          }
          <h2 class="q" [id]="heading()">{{ q.question }}</h2>
          @if (q.helpText) {
            <p class="help">{{ q.helpText }}</p>
          }

          @if (q.options?.length) {
            <div class="opts" [attr.role]="q.multiple ? 'group' : 'radiogroup'" [attr.aria-labelledby]="heading()">
              @for (o of q.options; track o) {
                <button type="button" class="opt" [class.on]="chosen(q.id, o)" [class.multi]="q.multiple" [attr.role]="q.multiple ? 'checkbox' : 'radio'" [attr.aria-checked]="chosen(q.id, o)" (click)="pick(q.id, o, !!q.multiple)">
                  <span class="mark" aria-hidden="true">{{ chosen(q.id, o) ? '✓' : '' }}</span>
                  <span>{{ o }}</span>
                </button>
              }
            </div>
          } @else {
            <input class="input" type="text" [attr.aria-labelledby]="heading()" [name]="q.id" autocomplete="off" [ngModel]="text(q.id)" (ngModelChange)="set(q.id, $event)" />
          }

          <div class="foot">
            <span style="display: flex; gap: 8px; align-items: center">
              @if (index() > 0) {
                <button type="button" class="btn sm" (click)="back()">Back</button>
              }
              <button type="button" class="btn sm ghost" (click)="useDefaults()">Use suggested answers for all</button>
            </span>
            <button type="submit" class="btn pri">{{ last() ? 'Continue' : 'Next' }}</button>
          </div>
        </form>
      }
    </div>
  `,
})
export class Questions {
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
  protected summary(text: string): { question: string; answer: string }[] {
    return text
      .split('\n')
      .map((line) => /^- \S+ \((.*)\): (.*)$/.exec(line))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => ({ question: m[1], answer: m[2] }));
  }
}
