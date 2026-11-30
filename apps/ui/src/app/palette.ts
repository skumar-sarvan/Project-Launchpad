import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface Command {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

/** True when every word typed appears somewhere in the text. Not case sensitive. */
export function matches(text: string, query: string): boolean {
  const t = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => t.includes(w));
}

/** Ctrl+K: type a few letters, press Enter. Moves around Launchpad without the mouse. */
@Component({
  selector: 'app-palette',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="lp-backdrop" (click)="closed.emit()"></div>
    <div class="lp-palette card shadow" role="dialog" aria-modal="true" aria-label="Command palette">
      <input
        #box
        class="form-control form-control-lg border-0 border-bottom rounded-0 shadow-none"
        type="text"
        autocomplete="off"
        spellcheck="false"
        placeholder="Type what you want to do"
        aria-label="Search commands"
        [ngModel]="query()"
        (ngModelChange)="query.set($event); index.set(0)"
        (keydown)="onKey($event)"
      />
      <ul class="list-group list-group-flush lp-palette__list" role="listbox">
        @for (c of shown(); track c.id; let i = $index) {
          <li class="list-group-item list-group-item-action d-flex justify-content-between" role="option" [class.active]="i === index()" [attr.aria-selected]="i === index()" (click)="pick(c)" (mousemove)="index.set(i)">
            <span>{{ c.label }}</span>
            @if (c.hint) {
              <span class="small opacity-75">{{ c.hint }}</span>
            }
          </li>
        } @empty {
          <li class="list-group-item text-secondary">Nothing matches that.</li>
        }
      </ul>
    </div>
  `,
  styles: `
    .lp-backdrop {
      position: fixed;
      inset: 0;
      background: rgb(0 0 0 / 0.4);
      z-index: 1050;
    }
    .lp-palette {
      position: fixed;
      inset-block-start: 15vh;
      inset-inline: 0;
      margin-inline: auto;
      inline-size: min(36rem, calc(100vw - 2rem));
      z-index: 1051;
      overflow: hidden;
    }
    .lp-palette__list {
      max-block-size: 50vh;
      overflow: auto;
    }
    .list-group-item {
      cursor: pointer;
    }
  `,
})
export class Palette {
  readonly commands = input.required<Command[]>();
  readonly closed = output<void>();

  protected readonly query = signal('');
  protected readonly index = signal(0);
  protected readonly shown = computed(() => this.commands().filter((c) => matches(`${c.label} ${c.hint ?? ''}`, this.query())).slice(0, 12));
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  constructor() {
    afterNextRender(() => this.box()?.nativeElement.focus());
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.shown().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.index.update((i) => (count ? (i + 1) % count : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.index.update((i) => (count ? (i - 1 + count) % count : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const c = this.shown()[this.index()];
      if (c) this.pick(c);
    } else if (event.key === 'Escape') {
      this.closed.emit();
    }
  }

  protected pick(c: Command): void {
    this.closed.emit();
    c.run();
  }
}
