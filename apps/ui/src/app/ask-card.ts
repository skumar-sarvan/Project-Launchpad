import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { type AskItem, defaultAnswers, formatAnswers } from './chat';

/** The assistant's questions, shown as a form. Every question starts with its suggested answer. */
@Component({
  selector: 'app-ask-card',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card border-primary-subtle">
      <div class="card-header bg-primary-subtle fw-semibold">A few questions</div>
      <div class="card-body">
        @if (item().intro) {
          <p class="text-secondary">{{ item().intro }}</p>
        }

        @if (item().answered; as done) {
          <pre class="lp-answered mb-0">{{ done }}</pre>
        } @else {
          <form class="vstack gap-3" (ngSubmit)="send()">
            @for (q of item().questions; track q.id) {
              <fieldset>
                <legend class="form-label fw-semibold fs-6 mb-1">{{ q.question }}</legend>
                @if (q.options?.length) {
                  <div class="d-flex flex-wrap gap-2">
                    @for (o of q.options; track o) {
                      <div class="form-check form-check-inline m-0">
                        @if (q.multiple) {
                          <input class="form-check-input" type="checkbox" [id]="id(q.id, o)" [checked]="isChecked(q.id, o)" (change)="toggle(q.id, o, $any($event.target).checked)" />
                        } @else {
                          <input class="form-check-input" type="radio" [name]="q.id" [id]="id(q.id, o)" [checked]="values()[q.id] === o" (change)="set(q.id, o)" />
                        }
                        <label class="form-check-label" [for]="id(q.id, o)">{{ o }}</label>
                      </div>
                    }
                  </div>
                } @else {
                  <input class="form-control" type="text" [attr.aria-label]="q.question" [ngModel]="values()[q.id]" (ngModelChange)="set(q.id, $event)" [name]="q.id" autocomplete="off" />
                }
                @if (q.helpText) {
                  <div class="form-text">{{ q.helpText }}</div>
                }
              </fieldset>
            }
            <div class="d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-outline-secondary" (click)="useDefaults()">Use the suggested answers</button>
              <button type="submit" class="btn btn-primary">Continue</button>
            </div>
          </form>
        }
      </div>
    </div>
  `,
})
export class AskCard {
  readonly item = input.required<AskItem>();
  readonly answer = output<{ content: string }>();

  protected readonly values = signal<Record<string, string | string[]>>({});
  private readonly defaults = computed(() => defaultAnswers(this.item().questions));

  constructor() {
    queueMicrotask(() => this.values.set(this.defaults()));
  }

  protected id(question: string, option: string): string {
    return `${this.item().toolUseId}-${question}-${option}`.replace(/\W+/g, '-');
  }

  protected set(id: string, value: string): void {
    this.values.update((v) => ({ ...v, [id]: value }));
  }

  protected isChecked(id: string, option: string): boolean {
    const v = this.values()[id];
    return Array.isArray(v) && v.includes(option);
  }

  protected toggle(id: string, option: string, checked: boolean): void {
    this.values.update((all) => {
      const current = Array.isArray(all[id]) ? (all[id] as string[]) : [];
      return { ...all, [id]: checked ? [...current, option] : current.filter((o) => o !== option) };
    });
  }

  protected useDefaults(): void {
    this.values.set(this.defaults());
    this.send();
  }

  protected send(): void {
    this.answer.emit({ content: formatAnswers(this.item().questions, this.values()) });
  }
}
