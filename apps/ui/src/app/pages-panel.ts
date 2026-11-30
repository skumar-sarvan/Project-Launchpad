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
    <div class="card mb-3">
      <div class="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
        <span class="fw-semibold">Pages in this project @if (pages().length) { <span class="badge text-bg-secondary ms-1">{{ pages().length }}</span> }</span>
        <input class="form-control form-control-sm lp-search" type="search" aria-label="Search pages" placeholder="Search pages" [ngModel]="query()" (ngModelChange)="query.set($event); limit.set(8)" />
      </div>
      @if (loading()) {
        <div class="card-body text-secondary" role="status"><span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Looking for pages…</div>
      } @else if (!pages().length) {
        <div class="card-body text-secondary small">No pages were found under <code>src/app</code>. Build one below, and it will be listed here.</div>
      } @else {
        <ul class="list-group list-group-flush">
          @for (p of shown(); track p.id) {
            <li class="list-group-item d-flex flex-wrap align-items-center gap-2" [class.list-group-item-primary]="ws.editTarget()?.id === p.id">
              <div class="flex-grow-1">
                <span class="fw-semibold">{{ p.name }}</span>
                @if (p.route) {
                  <code class="ms-2 small">{{ p.route }}</code>
                } @else {
                  <span class="badge text-bg-light border ms-2">component</span>
                }
                @if (p.hasForm) {
                  <span class="badge text-bg-light border ms-1">form</span>
                }
                @if (p.hasTable) {
                  <span class="badge text-bg-light border ms-1">table</span>
                }
                <div class="small text-secondary">{{ p.files[0] }} · {{ p.files.length }} file{{ p.files.length === 1 ? '' : 's' }}</div>
              </div>
              @if (canPreview(p)) {
                <button type="button" class="btn btn-sm btn-outline-secondary" (click)="preview.open(p.route)">Preview ↗</button>
              }
              <button type="button" class="btn btn-sm btn-primary" (click)="ws.editPage(p)">Change with the assistant</button>
            </li>
          } @empty {
            <li class="list-group-item text-secondary">Nothing matches that.</li>
          }
        </ul>
        @if (more() > 0) {
          <div class="card-footer text-center">
            <button type="button" class="btn btn-sm btn-link" (click)="limit.update(n => n + 12)">Show {{ more() }} more</button>
          </div>
        }
      }
    </div>
  `,
  styles: `
    .lp-search {
      max-inline-size: 16rem;
    }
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
