import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { matches } from './core/search';

export interface Command {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

/** Ctrl+K: type a few letters, press Enter. Moves around Launchpad without the mouse. */
@Component({
  selector: 'lp-palette',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .scrim {
      position: fixed;
      inset: 0;
      z-index: 70;
      background: rgb(0 0 0 / 0.4);
    }
    .box {
      position: fixed;
      top: 14vh;
      left: 50%;
      z-index: 71;
      width: min(620px, calc(100vw - 32px));
      transform: translateX(-50%);
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: var(--panel);
      box-shadow: var(--shadow);
    }
    input {
      width: 100%;
      padding: 16px 18px;
      border: 0;
      border-bottom: 1px solid var(--line);
      outline: 0;
      background: none;
      font-size: 16px;
    }
    ul {
      max-height: 22rem;
      margin: 0;
      padding: 6px;
      overflow: auto;
      list-style: none;
    }
    li {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 9px 12px;
      border-radius: 8px;
      cursor: pointer;
    }
    li.on {
      background: var(--accent-soft);
      color: var(--accent);
    }
    .hint {
      color: var(--muted);
      font-size: 12px;
    }
    .none {
      padding: 14px 12px;
      color: var(--muted);
    }
  `,
  template: `
    <div class="scrim" (click)="closed.emit()"></div>
    <div class="box" role="dialog" aria-modal="true" aria-label="Quick find">
      <input #box type="text" autocomplete="off" spellcheck="false" placeholder="Type what you want to do" aria-label="Search commands" [ngModel]="query()" (ngModelChange)="query.set($event); index.set(0)" (keydown)="onKey($event)" />
      <ul role="listbox">
        @for (c of shown(); track c.id; let i = $index) {
          <li role="option" [class.on]="i === index()" [attr.aria-selected]="i === index()" (click)="pick(c)" (mousemove)="index.set(i)">
            <span>{{ c.label }}</span>
            @if (c.hint) { <span class="hint">{{ c.hint }}</span> }
          </li>
        } @empty {
          <li class="none">Nothing matches that.</li>
        }
      </ul>
    </div>
  `,
})
export class Palette {
  readonly commands = input.required<Command[]>();
  readonly closed = output<void>();

  protected readonly query = signal('');
  protected readonly index = signal(0);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  protected readonly shown = computed(() => this.commands().filter((c) => matches(`${c.label} ${c.hint ?? ''}`, this.query())).slice(0, 12));

  constructor() {
    afterNextRender(() => this.box()?.nativeElement.focus());
  }

  protected onKey(event: KeyboardEvent): void {
    const n = this.shown().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.index.set(n ? (this.index() + 1) % n : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.index.set(n ? (this.index() - 1 + n) % n : 0);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const c = this.shown()[this.index()];
      if (c) this.pick(c);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit();
    }
  }

  protected pick(c: Command): void {
    this.closed.emit();
    c.run();
  }
}
