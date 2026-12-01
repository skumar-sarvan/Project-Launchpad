import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from './api.service';
import type { PageInfo } from './models';
import { matches } from './palette';
import { PreviewService } from './preview.service';
import { Workspace } from './workspace';

/** One-click changes for a page that already exists. Each is a clear request the assistant can act on. */
export const EDIT_ACTIONS: { label: string; text: string }[] = [
  { label: 'Use the library controls', text: 'Replace any plain HTML form controls, buttons and hand-made components with the matching library controls, keeping the behaviour the same.' },
  { label: 'Make it accessible', text: "Fix accessibility: a label for every field, text for every button and link, keyboard use for anything clickable, correct heading order, header cells on tables and a visible focus. Use the library controls' own label inputs." },
  { label: 'Add loading, empty and error states', text: 'Add loading, empty and error states with plain-English messages, and a retry action where a call can fail.' },
  { label: 'Add validation', text: 'Add validation to every field that needs it, with clear inline messages, block saving until the form is valid, and warn about unsaved changes when leaving.' },
  { label: 'Add search and filters', text: 'Add a search box and filters for the main fields, using the library controls. Keep the existing columns and actions.' },
  { label: 'Connect to the API', text: 'Load and save through a project service that uses the API addresses from the environment file. Never type an address or a key into the page.' },
  { label: 'Tidy the layout', text: 'Tidy the layout: consistent spacing and headings, the shared page layout, and a layout that works at phone width.' },
  { label: 'Add tests', text: "Add unit tests for the page's logic (forms, validation, service calls) without changing how it behaves." },
];

/** True when a page's address can be opened by itself (it has no :parameter). */
export const canPreview = (p: Pick<PageInfo, 'route'>): boolean => !!p.route && !p.route.includes(':');

/** The pages a project already has, to pick one and change it with the assistant. */
@Component({
  selector: 'app-pages-panel',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pp__head">
      <span class="pp__label">Your pages @if (pages().length) { <span class="pp__count">{{ pages().length }}</span> }</span>
      <input class="pp__search" type="search" aria-label="Search pages" placeholder="Search pages" [ngModel]="query()" (ngModelChange)="query.set($event); limit.set(8)" />
    </div>
    <div class="pp__list">
      @if (loading()) {
        <div class="pp__empty" role="status"><span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Looking for pages…</div>
      } @else if (!pages().length) {
        <div class="pp__empty">No pages found under <code>src/app</code> yet. Describe one above and it will appear here.</div>
      } @else {
        @for (p of shown(); track p.id) {
          <div class="pp__row" [class.is-on]="ws.editTarget()?.id === p.id">
            <div class="pp__main">
              <div class="pp__name">{{ p.name }}
                @if (p.route) { <code>{{ p.route }}</code> } @else { <span class="pp__tag">component</span> }
                @if (p.hasForm) { <span class="pp__tag">form</span> }
                @if (p.hasTable) { <span class="pp__tag">table</span> }
              </div>
              <div class="pp__meta">{{ p.files[0] }} · {{ p.files.length }} file{{ p.files.length === 1 ? '' : 's' }}</div>
            </div>
            @if (canPreview(p)) {
              <button type="button" class="pp__btn" (click)="preview.open(p.route)">Preview ↗</button>
            }
            <button type="button" class="pp__btn pp__btn--go" (click)="ws.editPage(p)">Edit with AI</button>
          </div>
        } @empty {
          <div class="pp__empty">Nothing matches that.</div>
        }
        @if (more() > 0) {
          <div class="pp__more"><button type="button" class="pp__btn" (click)="limit.update(n => n + 12)">Show {{ more() }} more</button></div>
        }
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .pp__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin: 1.5rem 0 0.5rem; }
    .pp__label { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--bs-secondary-color); }
    .pp__count { margin-inline-start: 0.35rem; padding: 0 0.5rem; border-radius: 999px; background: var(--bs-secondary-bg); color: var(--bs-body-color); letter-spacing: 0; }
    .pp__search { inline-size: 14rem; max-inline-size: 100%; padding: 0.3rem 0.7rem; color: inherit; background: var(--bs-body-bg); border: 1px solid var(--bs-border-color); border-radius: 0.5rem; }
    .pp__search:focus { outline: 0; border-color: var(--bs-primary); }
    .pp__list { border: 1px solid var(--bs-border-color); border-radius: 0.75rem; background: var(--bs-body-bg); overflow: hidden; }
    .pp__row { display: flex; align-items: center; gap: 0.75rem; padding: 0.8rem 1rem; border-block-start: 1px solid var(--bs-border-color-translucent); }
    .pp__row:first-child { border-block-start: 0; }
    .pp__row:hover, .pp__row.is-on { background: var(--bs-tertiary-bg); }
    .pp__main { flex: 1; min-inline-size: 0; }
    .pp__name { font-weight: 600; display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
    .pp__name code { font-weight: 400; font-size: 0.8rem; color: var(--bs-secondary-color); background: none; padding: 0; }
    .pp__tag { padding: 0 0.5rem; border-radius: 999px; background: var(--bs-secondary-bg); color: var(--bs-secondary-color); font-size: 0.75rem; font-weight: 400; }
    .pp__meta { color: var(--bs-secondary-color); font-size: 0.8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pp__btn { padding: 0.3rem 0.8rem; color: var(--bs-body-color); background: var(--bs-body-bg); border: 1px solid var(--bs-border-color); border-radius: 0.5rem; white-space: nowrap; }
    .pp__btn:hover { border-color: var(--bs-primary); }
    .pp__btn--go { color: var(--bs-primary); border-color: var(--bs-primary-border-subtle); }
    .pp__empty { padding: 1.5rem 1rem; text-align: center; color: var(--bs-secondary-color); }
    .pp__more { padding: 0.6rem; text-align: center; border-block-start: 1px solid var(--bs-border-color-translucent); }
  `,
})
export class PagesPanel implements OnInit {
  protected readonly ws = inject(Workspace);
  protected readonly preview = inject(PreviewService);
  private readonly api = inject(ApiService);
  /** Change this number to read the pages again (after files are applied). */
  readonly refresh = input(0);

  protected readonly pages = signal<PageInfo[]>([]);
  protected readonly loading = signal(true);
  protected readonly query = signal('');
  protected readonly limit = signal(8);
  protected readonly canPreview = canPreview;
  private readonly filtered = computed(() => {
    const q = this.query().trim();
    return q ? this.pages().filter((p) => matches(`${p.name} ${p.route ?? ''} ${p.className} ${p.files.join(' ')}`, q)) : this.pages();
  });
  protected readonly shown = computed(() => this.filtered().slice(0, this.limit()));
  protected readonly more = computed(() => Math.max(0, this.filtered().length - this.limit()));

  constructor() {
    effect(() => {
      this.refresh();
      this.ws.project();
      untracked(() => void this.load());
    });
  }

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    const root = this.ws.project()?.root;
    if (!root) return;
    try {
      this.pages.set((await this.api.request<{ pages: PageInfo[] }>('GET', `/api/projects/pages?path=${encodeURIComponent(root)}`)).pages);
    } catch {
      this.pages.set([]);
    } finally {
      this.loading.set(false);
    }
  }
}
