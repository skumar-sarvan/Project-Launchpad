import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Attachments } from './core/attachments';
import { Icon } from './icon';
import { EXAMPLES, Store, canPreview } from './store';

/** Every page in the open project that can be changed with AI, and a box to describe a new one. */
@Component({
  selector: 'lp-pages',
  imports: [FormsModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .field.drop {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .pics {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 10px;
    }
    .pic {
      position: relative;
    }
    .pic img {
      display: block;
      width: 72px;
      height: 72px;
      border: 1px solid var(--line);
      border-radius: 8px;
      object-fit: cover;
    }
    .pic button {
      position: absolute;
      top: -6px;
      right: -6px;
      width: 20px;
      height: 20px;
      padding: 0;
      border: 1px solid var(--line);
      border-radius: 50%;
      background: var(--panel);
      color: var(--ink);
      font-size: 12px;
      line-height: 1;
      cursor: pointer;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin: 28px 0 8px;
    }
    .head .label {
      margin: 0;
    }
    .search {
      width: 220px;
      max-width: 100%;
    }
    .name {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-weight: 600;
    }
    .name code {
      color: var(--muted);
      font-weight: 400;
    }
    .meta {
      overflow: hidden;
      color: var(--muted);
      font-size: 12px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .main {
      flex: 1;
      min-width: 0;
    }
    .empty {
      padding: 28px 16px;
      text-align: center;
      color: var(--muted);
    }
    .go {
      color: var(--accent);
    }
    .iconbtn {
      padding: 6px 9px;
    }
  `,
  template: `
    <div class="page">
      @if (store.project(); as p) {
        <h1 class="h1">Pages</h1>
        <p class="lead">{{ p.name }} · {{ store.libraryNames() }}. Change a page with AI, or describe a new one.</p>

        @if (!store.ready() && store.settings()) {
          <div class="notice warn" role="alert" style="margin-bottom: 14px">
            <span>{{ store.notReadyMessage() }}</span>
            <span class="sp"></span>
            <button type="button" class="btn sm" (click)="store.settingsOpen.set(true)">Open settings</button>
          </div>
        }

        @if (pics.count()) {
          <div class="pics">
            @for (p of pics.items(); track p.id) {
              <div class="pic"><img [src]="p.url" [alt]="p.name" /><button type="button" [attr.aria-label]="'Remove ' + p.name" (click)="pics.remove(p.id)">×</button></div>
            }
          </div>
        }
        @if (pics.problem()) { <div class="notice bad" role="alert" style="margin-bottom: 8px">{{ pics.problem() }}</div> }
        <form class="field" [class.drop]="dragging()" (ngSubmit)="create()" (dragover)="onDragOver($event)" (dragleave)="dragging.set(false)" (drop)="onDrop($event)">
          <label class="sr" for="newpage">Describe a new page</label>
          <input id="newpage" name="newpage" autocomplete="off" [disabled]="!store.ready()" placeholder="Describe a new page, e.g. a contact form with name, email and message…" [ngModel]="text()" (ngModelChange)="text.set($event)" (paste)="onPaste($event)" />
          @if (canAttach()) {
            <button type="button" class="btn" title="Attach a picture. You can also paste or drop one here." [disabled]="!store.ready() || pics.full()" (click)="fileInput.click()">Attach picture</button>
            <input #fileInput type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden (change)="onPicked($event)" />
          }
          <button type="submit" class="btn pri" [disabled]="!store.ready() || (!text().trim() && !pics.count())">Create</button>
        </form>
        <div class="chips" style="margin-top: 10px">
          @for (e of examples; track e) {
            <button type="button" class="chip" [disabled]="!store.ready()" (click)="text.set(e)">{{ e }}</button>
          }
        </div>

        @if (store.house(); as h) {
          @if (!noticeDismissed() && h.pages > 0 && (h.status === 'created' || h.status === 'updated')) {
            <div class="notice" style="margin-top: 20px">
              <span>Launchpad read how <strong>{{ p.name }}</strong> is written ({{ h.pages }} {{ h.pages === 1 ? 'page' : 'pages' }}) and made a style guide for it. The assistant will follow it.</span>
              <span class="sp"></span>
              <button type="button" class="btn sm ghost" (click)="noticeDismissed.set(true)">Dismiss</button>
            </div>
          }
        }

        @if (todo().length) {
          <div class="label">Still to build from your plan · {{ todo().length }}</div>
          <div class="card">
            @for (pg of todo().slice(0, 5); track pg.id) {
              <div class="row">
                <div class="main">
                  <div class="name">{{ pg.name }} <code>{{ pg.route }}</code></div>
                  <div class="meta">{{ pg.description }}</div>
                </div>
                <button type="button" class="btn" [disabled]="!store.ready()" (click)="store.buildPlanned(pg)">Build with AI</button>
              </div>
            }
          </div>
        }

        <div class="head">
          <span class="label">Your pages @if (store.pages(); as ps) { · {{ ps.length }} }</span>
          <input class="input search" type="search" aria-label="Search pages" placeholder="Search pages" [ngModel]="query()" (ngModelChange)="query.set($event)" />
        </div>
        <div class="card">
          @if (store.pages() === null) {
            <div class="empty" role="status"><span class="spin"></span> Looking for pages…</div>
          } @else if (!store.pages()!.length) {
            <div class="empty">No pages found under <code>src/app</code> yet. Describe one above and it will appear here.</div>
          } @else {
            @for (pg of shown(); track pg.id) {
              <div class="row hover">
                <div class="main">
                  <div class="name">
                    {{ pg.name }}
                    @if (pg.route) { <code>{{ pg.route }}</code> } @else { <span class="tag">component</span> }
                    @if (pg.hasForm) { <span class="tag">form</span> }
                    @if (pg.hasTable) { <span class="tag">table</span> }
                  </div>
                  <div class="meta">{{ pg.files[0] }} · {{ pg.files.length }} file{{ pg.files.length === 1 ? '' : 's' }}</div>
                </div>
                @if (canPreview(pg)) {
                  <button type="button" class="btn iconbtn" [attr.title]="'Preview ' + pg.name + ' on the right'" [attr.aria-label]="'Preview ' + pg.name" (click)="store.previewPage(pg)"><lp-icon name="eye" /></button>
                } @else {
                  <button type="button" class="btn iconbtn" disabled title="This page needs a value in its address (:id), so it cannot be previewed on its own" [attr.aria-label]="'Preview ' + pg.name + ' is not available'"><lp-icon name="eye" /></button>
                }
                <button type="button" class="btn go" [disabled]="!store.ready()" (click)="store.editPage(pg)">Edit with AI</button>
              </div>
            } @empty {
              <div class="empty">Nothing matches that.</div>
            }
          }
        </div>
        @if (more() > 0) {
          <p style="text-align: center"><button type="button" class="btn sm" (click)="limit.set(limit() + 12)">Show {{ more() }} more</button></p>
        }
      }
    </div>
  `,
})
export class Pages {
  protected readonly store = inject(Store);
  protected readonly examples = EXAMPLES;
  protected readonly canPreview = canPreview;
  protected readonly text = signal('');
  protected readonly query = signal('');
  protected readonly limit = signal(10);
  protected readonly noticeDismissed = signal(false);

  protected readonly todo = computed(() => this.store.plan()?.pages.filter((p) => p.status === 'todo') ?? []);
  private readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const all = this.store.pages() ?? [];
    return q ? all.filter((p) => `${p.name} ${p.route ?? ''} ${p.className} ${p.files.join(' ')}`.toLowerCase().includes(q)) : all;
  });
  protected readonly shown = computed(() => this.filtered().slice(0, this.limit()));
  protected readonly more = computed(() => Math.max(0, this.filtered().length - this.limit()));

  protected readonly pics = new Attachments();
  protected readonly dragging = signal(false);
  /** Pictures can only go to the assistant when it runs through Claude Code. */
  protected readonly canAttach = computed(() => this.store.settings()?.assistant.kind === 'claude-code');

  protected create(): void {
    const typed = this.text().trim();
    const images = this.pics.payload();
    if (!typed && !images.length) return;
    const shots = this.pics.urls();
    this.text.set('');
    this.pics.clear();
    this.store.newPage(typed || 'Please build the page shown in the attached picture.', { images, shots });
  }

  /** A picture pasted into the box (a screenshot, or a copied image) is attached. Pasted words go in as usual. */
  protected async onPaste(event: ClipboardEvent): Promise<void> {
    if (!this.canAttach()) return;
    const files = Array.from(event.clipboardData?.files ?? []);
    if (!files.some((f) => f.type.startsWith('image/'))) return;
    event.preventDefault();
    await this.pics.addFrom(files);
  }

  protected onDragOver(event: DragEvent): void {
    if (!this.canAttach() || !Array.from(event.dataTransfer?.types ?? []).includes('Files')) return;
    event.preventDefault();
    this.dragging.set(true);
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    this.dragging.set(false);
    if (!this.canAttach()) return;
    const files = event.dataTransfer?.files;
    if (!files?.length) return;
    event.preventDefault();
    await this.pics.addFrom(files);
  }

  protected async onPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    await this.pics.addFrom(input.files);
    input.value = '';
  }
}
