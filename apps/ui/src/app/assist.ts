import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import { Changes } from './changes';
import { Attachments } from './core/attachments';
import { ApiError, ApiService } from './core/api.service';
import { type ChatItem, type ProposalOutcome, formatElapsed } from './core/chat';
import { MarkdownPipe } from './core/markdown.pipe';
import type { AgentEvent, HistoryEntry, PageInfo, RedoResult, UndoResult } from './core/models';
import { PlanCard } from './plan-card';
import { Preview, previewAddress } from './preview';
import { Questions } from './questions';
import { ACTIONS, EXAMPLES, Store, editPrompt } from './store';

type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;
type Tab = 'changes' | 'preview' | 'history';

/** The assistant: the conversation on the left, what it has done to the project on the right. */
@Component({
  selector: 'lp-assist',
  imports: [FormsModule, DecimalPipe, MarkdownPipe, Questions, PlanCard, Changes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .sub {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 48px;
      padding: 0 20px;
      border-bottom: 1px solid var(--line);
      background: var(--panel);
    }
    .sub b {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .work {
      display: grid;
      grid-template-columns: minmax(340px, 5fr) minmax(0, 7fr);
      height: calc(100vh - 52px - 48px);
    }
    .chat {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      border-right: 1px solid var(--line);
    }
    .scroll {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 14px;
      padding: 20px;
      overflow: auto;
    }
    .hello h1 {
      margin-bottom: 4px;
      font-size: 18px;
    }
    .hello p {
      margin: 0 0 14px;
      color: var(--muted);
    }
    .u {
      align-self: flex-end;
      max-width: 88%;
      padding: 9px 13px;
      border-radius: 14px 14px 4px 14px;
      background: var(--accent);
      color: var(--accent-ink);
      white-space: pre-wrap;
    }
    .a {
      align-self: flex-start;
      max-width: 94%;
    }
    .note {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 9px 12px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--panel);
      text-align: start;
    }
    .note:hover {
      border-color: var(--accent);
    }
    .steps {
      padding: 10px 14px;
    }
    .step {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 2px 0;
      color: var(--muted);
    }
    .step.done {
      color: var(--ink);
    }
    .step .dot {
      width: 16px;
      text-align: center;
    }
    .step .t {
      margin-left: auto;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    .composer {
      position: relative;
      margin: 0 16px 16px;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--panel);
    }
    .composer:focus-within {
      border-color: var(--accent);
    }
    .composer textarea {
      display: block;
      width: 100%;
      height: 46px;
      border: 0;
      outline: 0;
      resize: none;
      background: none;
    }
    .composer.drop {
      border-color: var(--accent);
      background: var(--accent-soft);
    }
    .pics {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 2px 0 8px;
    }
    .pic {
      position: relative;
    }
    .pic img {
      display: block;
      width: 64px;
      height: 64px;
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
    .u .shots {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 6px;
    }
    .u .shots img {
      max-width: 160px;
      max-height: 120px;
      border-radius: 8px;
      cursor: zoom-in;
    }
    .cbar {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--muted);
      font-size: 12px;
    }
    .cbar label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .pop {
      position: absolute;
      inset: auto 0 100% 0;
      z-index: 5;
      max-height: 16rem;
      margin-bottom: 6px;
      padding: 4px;
      overflow: auto;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--panel);
      box-shadow: var(--shadow);
    }
    .pop button {
      display: block;
      width: 100%;
      padding: 7px 10px;
      border: 0;
      border-radius: 6px;
      background: none;
      text-align: start;
    }
    .pop button:hover {
      background: var(--soft);
    }
    .upd {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      background: var(--panel);
    }
    .tabs {
      display: flex;
      gap: 2px;
      padding: 0 12px;
      border-bottom: 1px solid var(--line);
    }
    .tab {
      padding: 12px;
      border: 0;
      border-bottom: 2px solid transparent;
      background: none;
      color: var(--muted);
    }
    .tab.on {
      border-bottom-color: var(--accent);
      color: var(--ink);
      font-weight: 600;
    }
    .pane {
      flex: 1;
      padding: 16px 20px;
      overflow: auto;
    }
    .empty {
      max-width: 340px;
      margin: 60px auto;
      text-align: center;
      color: var(--muted);
    }
    .viewer {
      display: flex;
      flex-direction: column;
      gap: 10px;
      height: 100%;
      min-height: 380px;
    }
    .frame {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 380px;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: #fff;
    }
    .frame .u2 {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      border-bottom: 1px solid var(--line);
      background: var(--soft);
      color: var(--muted);
    }
    .hsum {
      display: -webkit-box;
      overflow: hidden;
      font-weight: 600;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
    }
    .hsum.open {
      display: block;
    }
    .more {
      padding: 0;
      border: 0;
      background: none;
      color: var(--accent);
      font-size: 12px;
    }
    .seg {
      display: inline-flex;
      overflow: hidden;
      border: 1px solid var(--line);
      border-radius: 8px;
    }
    .seg button {
      padding: 4px 12px;
      border: 0;
      border-right: 1px solid var(--line);
      background: var(--panel);
      color: var(--muted);
      max-width: 220px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .seg button:last-child {
      border-right: 0;
    }
    .seg button.on {
      background: var(--accent-soft);
      color: var(--accent);
      font-weight: 600;
    }
    .frame .hint {
      padding: 4px 10px;
      border-bottom: 1px solid var(--line);
      background: var(--soft);
      color: var(--muted);
      font-size: 12px;
    }
    .frame iframe {
      flex: 1;
      width: 100%;
      border: 0;
      background: #fff;
    }
    pre.log {
      max-height: 16rem;
      margin: 12px 0 0;
      padding: 10px 12px;
      overflow: auto;
      border-radius: 8px;
      background: var(--soft);
      color: var(--ink);
      text-align: start;
      white-space: pre-wrap;
    }
    @media (max-width: 900px) {
      .work {
        grid-template-columns: 1fr;
        height: auto;
      }
      .chat {
        border-right: 0;
      }
      .scroll {
        max-height: 60vh;
      }
    }
  `,
  template: `
    <div class="sub">
      <button type="button" class="btn" (click)="back()">← Pages</button>
      <b>{{ store.target()?.name ?? 'New page' }}</b>
      @if (store.target()?.route; as r) { <code class="muted">{{ r }}</code> }
      <span class="tag">{{ store.target() ? 'Editing' : 'New' }}</span>
      <span class="sp"></span>
      @if (store.settings()?.ccModel; as m) {
        <span class="pill" title="Change it in Settings">Model: <b>{{ modelLabel() }}</b></span>
      }
    </div>

    <div class="work">
      <!-- ============ Chat ============ -->
      <section class="chat" aria-label="Conversation">
        <div class="scroll" aria-live="polite">
          @if (items().length === 0 && !busy()) {
            <div class="hello">
              @if (store.target(); as t) {
                <h1>What should change on {{ t.name }}?</h1>
                <p>Pick a change, or describe your own.</p>
                <div class="chips">
                  @for (a of actions.slice(0, 5); track a.label) {
                    <button type="button" class="chip" [disabled]="!store.ready()" (click)="doAction(a)">{{ a.label }}</button>
                  }
                </div>
              } @else {
                <h1>Describe the new page</h1>
                <p>In your own words. Nothing is written until you approve it.</p>
                <div class="chips">
                  @for (e of examples; track e) {
                    <button type="button" class="chip" (click)="draft.set(e)">{{ e }}</button>
                  }
                </div>
              }
            </div>
          }

          @for (item of items(); track item.id) {
            @switch (item.kind) {
              @case ('user') {
                <div class="u">
                  @if (item.images?.length) {
                    <div class="shots">@for (src of item.images; track $index) { <img [src]="src" alt="A picture you attached" /> }</div>
                  }
                  {{ item.text }}
                </div>
              }
              @case ('assistant') { <div class="a md" [innerHTML]="item.text | md"></div> }
              @case ('error') { <div class="notice bad" role="alert">{{ item.text }}</div> }
              @case ('ask') { <lp-questions [item]="item" (answer)="answer(item, $event.content)" /> }
              @case ('spec') { <lp-plan-card [item]="item" (decide)="answer(item, $event.content, $event.summary)" /> }
              @case ('proposal') {
                <button type="button" class="note" (click)="tab.set('changes')">
                  <span aria-hidden="true">{{ item.outcome?.kind === 'applied' ? (item.outcome?.undone ? '↶' : '✓') : item.outcome?.kind === 'rejected' ? '✕' : '📄' }}</span>
                  <span>{{ item.outcome?.kind === 'applied' ? (item.outcome?.undone ? 'Change undone' : 'Change applied') : item.outcome?.kind === 'rejected' ? 'Change discarded' : 'Change ready to review' }} · {{ item.files.length }} file{{ item.files.length === 1 ? '' : 's' }}</span>
                  <span class="sp"></span><span class="muted">See it →</span>
                </button>
              }
            }
          }

          @if (busy()) {
            <div class="card steps" role="status">
              @for (st of progress(); track $index) {
                <div class="step" [class.done]="st.done">
                  <span class="dot">@if (st.done) { ✓ } @else { <span class="spin"></span> }</span>
                  <span>{{ st.label }}</span>
                  <span class="t">{{ st.done ? st.secs + ' s' : elapsedText() }}</span>
                </div>
              }
              <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 6px">
                <span class="muted" style="font-size: 12px">{{ askFirst() ? 'Questions first, so this takes a little longer.' : 'Quick mode: starting straight away with sensible defaults.' }}</span>
                <button type="button" class="btn sm ghost" (click)="stop()">Stop</button>
              </div>
            </div>
            @if (elapsed() >= 60) {
              <div class="muted" role="status">This is taking a while. Launchpad is still working, and you can stop it any time.</div>
            }
          }
          <div #bottom></div>
        </div>

        <form class="composer" [class.drop]="dragging()" (ngSubmit)="sendDraft()" (dragover)="onDragOver($event)" (dragleave)="dragging.set(false)" (drop)="onDrop($event)">
          @if (menu(); as m) {
            <div class="pop" role="listbox">
              @if (m.kind === 'page') {
                @for (pg of m.pages; track pg.id) {
                  <button type="button" role="option" (mousedown)="$event.preventDefault()" (click)="pickPage(pg)"><strong>{{ pg.name }}</strong> @if (pg.route) { <code class="muted"> {{ pg.route }}</code> }</button>
                } @empty {
                  <div class="muted" style="padding: 8px 10px">No page matches.</div>
                }
              } @else {
                @if (!store.target()) {
                  <div class="muted" style="padding: 8px 10px">Pick a page first: type &#64; and its name.</div>
                }
                @for (a of m.actions; track a.label) {
                  <button type="button" role="option" (mousedown)="$event.preventDefault()" (click)="pickAction(a)">{{ a.label }}</button>
                }
              }
            </div>
          }
          @if (pics.count()) {
            <div class="pics">
              @for (p of pics.items(); track p.id) {
                <div class="pic"><img [src]="p.url" [alt]="p.name" /><button type="button" [attr.aria-label]="'Remove ' + p.name" (click)="pics.remove(p.id)">×</button></div>
              }
            </div>
          }
          @if (pics.problem()) { <div class="notice bad" role="alert" style="margin-bottom: 6px">{{ pics.problem() }}</div> }
          <label class="sr" for="prompt">Your request</label>
          <textarea id="prompt" name="prompt" [placeholder]="placeholder()" [ngModel]="draft()" (ngModelChange)="draft.set($event)" [disabled]="busy() || !store.ready()" (keydown)="onKey($event)" (paste)="onPaste($event)"></textarea>
          <div class="cbar">
            <button type="button" class="btn sm ghost" title="Switch to another page" (click)="insert('@')">&#64; Page</button>
            <button type="button" class="btn sm ghost" title="Pick a ready-made change" (click)="insert('/')">/ Action</button>
            @if (canAttach()) {
              <button type="button" class="btn sm ghost" title="Attach a picture. You can also paste or drop one here." [disabled]="busy() || pics.full()" (click)="fileInput.click()">Attach picture</button>
              <input #fileInput type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden (change)="onPicked($event)" />
            }
            <label title="Off: the assistant starts straight away with sensible defaults. On: it asks you questions first.">
              <input type="checkbox" [checked]="askFirst()" (change)="askFirst.set(!askFirst())" /> Ask me questions first
            </label>
            <span class="sp"></span>
            <button type="submit" class="btn pri" [disabled]="busy() || !store.ready() || (!draft().trim() && !pics.count())">Send</button>
          </div>
        </form>
      </section>

      <!-- ============ Updates ============ -->
      <section class="upd" aria-label="Updates">
        <div class="tabs" role="tablist">
          <button type="button" role="tab" class="tab" [class.on]="tab() === 'changes'" [attr.aria-selected]="tab() === 'changes'" (click)="tab.set('changes')">
            Changes @if (pending()) { <span style="color: var(--warn)" aria-label="Waiting for your review">●</span> }
          </button>
          <button type="button" role="tab" class="tab" [class.on]="tab() === 'preview'" [attr.aria-selected]="tab() === 'preview'" (click)="tab.set('preview')">Preview @if (stale()) { <span style="color: var(--warn)" aria-label="Changes detected">●</span> }</button>
          <button type="button" role="tab" class="tab" [class.on]="tab() === 'history'" [attr.aria-selected]="tab() === 'history'" (click)="tab.set('history'); scope.set('page'); loadHistory()">History</button>
        </div>

        <div class="pane" role="tabpanel">
          @switch (tab()) {
            @case ('changes') {
              @if (latest(); as it) {
                <lp-changes [item]="it" [sessionId]="store.sessionId()!" [projectRoot]="store.project()!.root" (outcome)="setOutcome(it, $event)" />
              } @else {
                <div class="empty">
                  <div style="font-size: 28px">📄</div>
                  <p><strong>Changes appear here</strong></p>
                  <p>You see each file as a diff and decide whether to apply it. Nothing is written until you do.</p>
                </div>
              }
            }
            @case ('preview') {
              @switch (preview.status().state) {
                @case ('running') {
                  <div class="viewer">
                    @if (stale()) {
                      <div class="notice warn" role="status">
                        <span><strong>Changes detected.</strong> Refresh to view them.</span>
                        <span class="sp"></span>
                        <button type="button" class="btn sm pri" (click)="reload()">Refresh</button>
                      </div>
                    }
                    <div class="frame">
                      <div class="u2">
                        <span style="color: var(--ok)">●</span>
                        <code>{{ route() }}</code>
                        <span class="sp"></span>
                        <button type="button" class="btn sm" (click)="reload()">Refresh</button>
                        <button type="button" class="btn sm" (click)="preview.openTab(route())">Open ↗</button>
                        <button type="button" class="btn sm" [disabled]="preview.busy()" (click)="preview.stop()">Stop</button>
                      </div>
                      @if (hasLogin()) { <div class="hint">Seeing a sign-in page? The page is probably behind the project's own login. Sign in once in the frame, then press Refresh.</div> }
                      @for (k of [frameKey()]; track k) {
                        <iframe [title]="'Preview of ' + store.project()?.name" [src]="frameSrc()"></iframe>
                      }
                    </div>
                  </div>
                }
                @case ('starting') {
                  <div class="empty"><span class="spin"></span><p>Compiling your project. About half a minute.</p></div>
                }
                @default {
                  <div class="empty">
                    <div style="font-size: 28px">▶</div>
                    <p>See your app here as you approve changes.</p>
                    <button type="button" class="btn pri" [disabled]="preview.busy()" (click)="preview.start()">Start preview</button>
                    @if (preview.status().state === 'failed') {
                      <div class="notice bad" role="alert" style="margin-top: 14px; text-align: start">
                        <span>{{ preview.status().message || 'The preview did not start.' }}</span>
                      </div>
                    }
                    @if (preview.error(); as err) {
                      <div class="notice bad" role="alert" style="margin-top: 14px; text-align: start">{{ err }}</div>
                    }
                    @if (preview.status().log.length) {
                      <pre class="log" aria-label="What the dev server said">{{ preview.status().log.join('\\n') }}</pre>
                    }
                  </div>
                }
              }
            }
            @case ('history') {
              <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px; flex-wrap: wrap">
                @if (store.target(); as t) {
                  <span class="seg" role="group" aria-label="Which changes to show">
                    <button type="button" [class.on]="scope() === 'page'" (click)="scope.set('page')">{{ t.name }}</button>
                    <button type="button" [class.on]="scope() === 'all'" (click)="scope.set('all')">Whole project</button>
                  </span>
                } @else {
                  <span class="muted">Changes made by Launchpad in this project</span>
                }
                <span class="sp"></span>
                @if (tokens().input + tokens().output > 0) {
                  <span class="muted" style="font-size: 12px">{{ tokens().input | number }} in · {{ tokens().output | number }} out</span>
                }
              </div>
              <div class="card">
                @for (h of shownHistory(); track h.id) {
                  <div class="row" style="align-items: flex-start">
                    <div style="min-width: 0">
                      <div class="hsum" [class.open]="openIds().has(h.id)">{{ h.summary }}</div>
                      @if (h.summary.length > 160) {
                        <button type="button" class="more" (click)="toggleOpen(h.id)">{{ openIds().has(h.id) ? 'Show less' : 'Show more' }}</button>
                      }
                      <div class="muted" style="font-size: 12px; margin-top: 2px">{{ h.files.length }} file{{ h.files.length === 1 ? '' : 's' }} · {{ when(h.time) }}</div>
                    </div>
                    <span class="sp"></span>
                    @if (h.undoneAt) {
                      <span class="tag">Undone</span>
                      <button type="button" class="btn sm" [disabled]="changing() === h.id" (click)="redoEntry(h)">Put back</button>
                    } @else {
                      <button type="button" class="btn sm" [disabled]="changing() === h.id" (click)="undoEntry(h)">Undo</button>
                    }
                  </div>
                } @empty {
                  <div class="empty" style="margin: 28px auto">
                    @if (store.target() && scope() === 'page') { Nothing has been changed on this page yet. } @else { Nothing yet. }
                  </div>
                }
              </div>
              @if (store.target() && scope() === 'page' && hiddenCount() > 0) {
                <p class="muted" style="margin: 8px 0 0; font-size: 12px">{{ hiddenCount() }} other change{{ hiddenCount() === 1 ? '' : 's' }} in the project. <button type="button" class="more" (click)="scope.set('all')">Show all</button></p>
              }
              @if (historyMessage()) {
                <div class="notice" style="margin-top: 10px">{{ historyMessage() }}</div>
              }
            }
          }
        </div>
      </section>
    </div>
  `,
})
export class Assist implements OnDestroy {
  protected readonly store = inject(Store);
  protected readonly preview = inject(Preview);
  private readonly api = inject(ApiService);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly examples = EXAMPLES;
  protected readonly actions = ACTIONS;

  protected readonly items = signal<ChatItem[]>([]);
  protected readonly busy = signal(false);
  protected readonly status = signal('');
  protected readonly elapsed = signal(0);
  protected readonly elapsedText = computed(() => formatElapsed(this.elapsed()));
  protected readonly tokens = signal({ input: 0, output: 0 });
  protected readonly draft = signal('');
  protected readonly askFirst = signal(false);
  protected readonly pics = new Attachments();
  protected readonly dragging = signal(false);
  /** Pictures can only go to the assistant when it runs through Claude Code. */
  protected readonly canAttach = computed(() => this.store.settings()?.assistant.kind === 'claude-code');
  protected readonly tab = signal<Tab>('changes');
  protected readonly progress = signal<{ label: string; secs: number; done: boolean }[]>([]);
  protected readonly history = signal<HistoryEntry[]>([]);
  protected readonly changing = signal<string | null>(null);
  protected readonly historyMessage = signal('');
  /** Show the changes to this page, or to the whole project. */
  protected readonly scope = signal<'page' | 'all'>('page');
  protected readonly openIds = signal<ReadonlySet<string>>(new Set());

  private static norm(p: string): string {
    return p.split(String.fromCharCode(92)).join('/').toLowerCase();
  }

  /** The history for the page being changed (a change counts when it touched any of the page's files), or everything. */
  protected readonly shownHistory = computed(() => {
    const all = this.history();
    const page = this.store.target();
    if (!page || this.scope() === 'all') return all;
    const mine = new Set(page.files.map(Assist.norm));
    return all.filter((h) => h.files.some((f) => mine.has(Assist.norm(f.path))));
  });
  protected readonly hiddenCount = computed(() => this.history().length - this.shownHistory().length);

  protected toggleOpen(id: string): void {
    this.openIds.update((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  protected readonly frameKey = signal(0);

  private nextId = 1;
  private stepStarted = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private controller: AbortController | null = null;
  private readonly sent: string[] = [];
  private recall = -1;
  private readonly bottom = viewChild<ElementRef<HTMLElement>>('bottom');

  protected readonly latest = computed(() => {
    const list = this.items();
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (it.kind === 'proposal') return it;
    }
    return null;
  });
  protected readonly pending = computed(() => {
    const l = this.latest();
    return !!l && !l.outcome;
  });
  protected readonly hasLogin = computed(() => !!this.store.project()?.skills?.some((s) => s.id === 'ck-auth'));
  protected readonly route = computed(() => this.latest()?.previewRoute || this.store.target()?.route || '/');
  /** The address the frame shows. It is set when the preview first runs and when the developer presses Refresh, and at no other time. */
  protected readonly frameSrc = signal<SafeResourceUrl | null>(null);
  /** Files changed since the frame was loaded, so the page in it may be out of date. */
  protected readonly stale = signal(false);
  protected readonly modelLabel = computed(() => {
    const s = this.store.settings();
    return s?.ccModels.find((m) => m.id === s.ccModel)?.label ?? (s?.ccModel || 'Default');
  });
  protected readonly placeholder = computed(() =>
    this.store.target() ? `What should change on ${this.store.target()!.name}?` : this.items().length ? 'Ask for a change or another page' : 'Describe the page you want   (@ page, / action)',
  );

  /** What the box is offering: pages after an @, or ready-made changes after a /. */
  protected readonly menu = computed<{ kind: 'page'; pages: PageInfo[] } | { kind: 'action'; actions: { label: string; text: string }[] } | null>(() => {
    const m = /(^|\s)([@/])([^\s]*)$/.exec(this.draft());
    if (!m) return null;
    const q = m[3].toLowerCase();
    if (m[2] === '@') {
      const all = this.store.pages() ?? [];
      return { kind: 'page', pages: all.filter((p) => !q || `${p.name} ${p.route ?? ''} ${p.className}`.toLowerCase().includes(q)).slice(0, 8) };
    }
    return { kind: 'action', actions: ACTIONS.filter((a) => !q || a.label.toLowerCase().includes(q)) };
  });

  constructor() {
    // A different project means a new conversation. This comes first, so it never wipes the request below.
    effect(() => {
      this.store.sessionId();
      untracked(() => {
        this.items.set([]);
        this.history.set([]);
      });
    });
    // The request that opened this screen is sent once.
    effect(() => {
      const first = this.store.firstRequest();
      const id = this.store.sessionId();
      if (first && id) {
        untracked(() => {
          this.store.firstRequest.set(null);
          this.items.set([]);
          this.progress.set([]);
          this.push({ kind: 'user', text: first.label ?? first.text, ...(first.shots?.length ? { images: first.shots } : {}) });
          void this.run({ text: first.text, quick: !this.askFirst(), ...(first.images?.length ? { images: first.images } : {}) });
        });
      }
    });
    effect(() => {
      const running = this.preview.status().state === 'running';
      untracked(() => {
        if (running && !this.frameSrc()) this.reload();
        if (!running) this.frameSrc.set(null);
      });
    });
    // Opened from the Pages list with the preview button: show the preview, and start it if it is not running.
    effect(() => {
      const wanted = this.store.assistTab();
      if (!wanted) return;
      untracked(() => {
        this.store.assistTab.set(null);
        this.tab.set(wanted);
        if (wanted === 'preview') {
          if (this.preview.status().state === 'running') this.reload();
          else if (this.preview.status().state !== 'starting') void this.preview.start();
        }
      });
    });
    // Tell the rest of the app while a request is running, so nothing can lead away from it by accident.
    effect(() => this.store.working.set(this.busy()));
  }

  /** A refresh or a closed tab while the assistant is working would lose the request, so the browser asks first. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.busy()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  ngOnDestroy(): void {
    this.store.working.set(false);
    this.controller?.abort();
    if (this.timer) clearInterval(this.timer);
  }

  protected back(): void {
    // The store asks first when the assistant is working, and says no if the developer stays.
    if (!this.store.go('pages')) return;
    this.controller?.abort();
    this.store.target.set(null);
    void this.store.loadPages();
    void this.store.loadPlan();
  }

  protected when(iso: string): string {
    return new Date(iso).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  }

  /** Loads the page again. Only ever called by the Refresh button, and once when the preview first starts. */
  protected reload(): void {
    const url = this.preview.status().url;
    this.frameSrc.set(url ? this.sanitizer.bypassSecurityTrustResourceUrl(previewAddress(url, this.route())) : null);
    this.frameKey.update((k) => k + 1);
    this.stale.set(false);
  }

  // ---- The request box ----

  private dropToken(): void {
    this.draft.update((d) => d.replace(/(^|\s)[@/][^\s]*$/, '$1'));
  }

  protected pickPage(page: PageInfo): void {
    this.dropToken();
    this.store.target.set(page);
  }

  protected pickAction(a: { label: string; text: string }): void {
    this.dropToken();
    const t = this.store.target();
    if (t) void this.send(`${t.name}: ${a.label}`, editPrompt(t, a.text));
  }

  protected doAction(a: { label: string; text: string }): void {
    const t = this.store.target();
    if (t) void this.send(`${t.name}: ${a.label}`, editPrompt(t, a.text));
  }

  protected insert(token: '@' | '/'): void {
    this.draft.update((d) => (d && !/\s$/.test(d) ? `${d} ${token}` : `${d}${token}`));
    document.getElementById('prompt')?.focus();
  }

  protected onKey(event: KeyboardEvent): void {
    const menu = this.menu();
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey || !event.shiftKey) && !menu) {
      event.preventDefault();
      void this.sendDraft();
      return;
    }
    if (menu && event.key === 'Escape') {
      event.preventDefault();
      this.dropToken();
      return;
    }
    if (menu && (event.key === 'Tab' || event.key === 'Enter')) {
      event.preventDefault();
      if (menu.kind === 'page' && menu.pages[0]) this.pickPage(menu.pages[0]);
      else if (menu.kind === 'action' && menu.actions[0] && this.store.target()) this.pickAction(menu.actions[0]);
      return;
    }
    // Up arrow in an empty box brings back what was sent before.
    if (event.key === 'ArrowUp' && this.sent.length && (this.draft() === '' || this.recall >= 0)) {
      event.preventDefault();
      this.recall = this.recall < 0 ? this.sent.length - 1 : Math.max(0, this.recall - 1);
      this.draft.set(this.sent[this.recall]);
    } else if (event.key === 'ArrowDown' && this.recall >= 0) {
      event.preventDefault();
      this.recall += 1;
      if (this.recall >= this.sent.length) {
        this.recall = -1;
        this.draft.set('');
      } else {
        this.draft.set(this.sent[this.recall]);
      }
    }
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

  protected async sendDraft(): Promise<void> {
    const typed = this.draft().trim();
    const images = this.pics.payload();
    if ((!typed && !images.length) || this.busy()) return;
    const text = typed || 'Please look at the attached picture.';
    const shots = this.pics.urls();
    this.draft.set('');
    this.pics.clear();
    if (typed) this.sent.push(typed);
    this.recall = -1;
    const t = this.store.target();
    await this.send(t ? `${t.name}: ${text}` : text, t ? editPrompt(t, text) : text, images, shots);
  }

  private async send(shown: string, text: string, images: { data: string }[] = [], shots: string[] = []): Promise<void> {
    if (this.busy()) return;
    this.push({ kind: 'user', text: shown, ...(shots.length ? { images: shots } : {}) });
    await this.run({ text, quick: !this.askFirst(), ...(images.length ? { images } : {}) });
  }

  protected async answer(item: ChatItem, content: string, summary?: string): Promise<void> {
    if (this.busy() || (item.kind !== 'ask' && item.kind !== 'spec')) return;
    this.patch(item.id, { answered: summary ?? content });
    await this.run({ answer: { toolUseId: item.toolUseId, content } });
  }

  protected stop(): void {
    this.controller?.abort();
  }

  // ---- Running the assistant ----

  private addStep(label: string): void {
    const now = Date.now();
    this.progress.update((list) => {
      const last = list.at(-1);
      if (last && last.label === label) return list;
      const closed = list.map((p, i) => (i === list.length - 1 ? { ...p, done: true, secs: Math.round((now - (this.stepStarted || now)) / 1000) } : p));
      return [...closed, { label, secs: 0, done: false }];
    });
    this.stepStarted = now;
  }

  private async run(body: { text?: string; answer?: { toolUseId: string; content: string }; quick?: boolean; images?: { data: string }[] }): Promise<void> {
    const sessionId = this.store.sessionId();
    if (!sessionId) return;
    this.busy.set(true);
    this.status.set('Thinking');
    this.progress.set([{ label: 'Thinking', secs: 0, done: false }]);
    this.stepStarted = Date.now();
    this.elapsed.set(0);
    const startedAt = Date.now();
    this.timer = setInterval(() => this.elapsed.set((Date.now() - startedAt) / 1000), 1000);
    this.controller = new AbortController();
    try {
      for await (const event of this.api.stream<AgentEvent>(`/api/sessions/${sessionId}/messages`, body, this.controller.signal)) this.handle(event);
    } catch (e) {
      this.push({ kind: 'error', text: e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong.' });
    } finally {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.busy.set(false);
      this.status.set('');
      this.progress.update((list) => list.map((p) => ({ ...p, done: true })));
      this.controller = null;
    }
  }

  private handle(e: AgentEvent): void {
    switch (e.type) {
      case 'status':
        this.status.set(e.message);
        this.addStep(e.message);
        break;
      case 'text': {
        const last = this.items().at(-1);
        if (last?.kind === 'assistant') this.patch(last.id, { text: last.text + e.delta });
        else this.push({ kind: 'assistant', text: e.delta });
        break;
      }
      case 'ask':
        this.push({ kind: 'ask', toolUseId: e.toolUseId, intro: e.intro, questions: e.questions });
        break;
      case 'spec':
        this.push({ kind: 'spec', toolUseId: e.toolUseId, title: e.title, markdown: e.markdown });
        break;
      case 'proposal':
        this.tab.set('changes');
        this.push({ kind: 'proposal', toolUseId: e.toolUseId, summary: e.summary, files: e.files, findings: e.findings, assumptions: e.assumptions, nextSteps: e.nextSteps, previewRoute: e.previewRoute });
        break;
      case 'error':
        this.push({ kind: 'error', text: e.message });
        break;
      case 'usage':
        this.tokens.update((t) => ({ input: t.input + e.input, output: t.output + e.output }));
        break;
    }
  }

  protected setOutcome(item: ChatItem, outcome: ProposalOutcome): void {
    if (item.kind !== 'proposal') return;
    const before = item.outcome?.kind === 'applied' ? item.outcome : null;
    let next = outcome;
    const page = this.store.pendingPageId();
    if (outcome.kind === 'applied' && !before && page) {
      this.store.pendingPageId.set(null);
      next = { ...outcome, pageId: page };
      void this.store.markPage(page, 'built');
    } else if (outcome.kind === 'applied' && before?.pageId) {
      next = { ...outcome, pageId: before.pageId };
      void this.store.markPage(before.pageId, outcome.undone ? 'todo' : 'built');
    }
    this.patch(item.id, { outcome: next });
    void this.store.loadPages();
    if (outcome.kind === 'applied' && this.preview.status().state === 'running') this.stale.set(true);
  }

  // ---- History ----

  protected async loadHistory(): Promise<void> {
    const root = this.store.project()?.root;
    if (!root) return;
    try {
      this.history.set((await this.api.request<{ history: HistoryEntry[] }>('GET', `/api/projects/history?path=${encodeURIComponent(root)}`)).history);
    } catch {
      this.history.set([]);
    }
  }

  protected async undoEntry(h: HistoryEntry): Promise<void> {
    await this.step(h, 'undo');
  }

  protected async redoEntry(h: HistoryEntry): Promise<void> {
    await this.step(h, 'redo');
  }

  private async step(h: HistoryEntry, kind: 'undo' | 'redo'): Promise<void> {
    const root = this.store.project()?.root;
    if (!root) return;
    this.changing.set(h.id);
    this.historyMessage.set('');
    try {
      const r = await this.api.request<UndoResult | RedoResult>('POST', kind === 'undo' ? '/api/projects/undo' : '/api/projects/redo', { path: root, id: h.id });
      this.historyMessage.set(r.skipped.length ? `Some files were left alone: ${r.skipped.map((s) => s.path).join(', ')}.` : `${kind === 'undo' ? 'Undone' : 'Put back'}: ${h.summary}.`);
      // Keep the chat's card in step.
      for (const item of this.items()) {
        if (item.kind === 'proposal' && item.outcome?.kind === 'applied' && item.outcome.result.id === h.id) {
          this.patch(item.id, { outcome: { ...item.outcome, undone: kind === 'undo' ? 'Undone from the history.' : undefined } });
        }
      }
      void this.store.loadPages();
      if (this.preview.status().state === 'running') this.stale.set(true);
      await this.loadHistory();
    } catch (e) {
      this.historyMessage.set(e instanceof Error ? e.message : 'That did not work.');
    } finally {
      this.changing.set(null);
    }
  }

  // ---- The list ----

  private push(item: DistributiveOmit<ChatItem, 'id'>): void {
    this.items.update((list) => [...list, { ...item, id: this.nextId++ } as ChatItem]);
    this.scrollSoon();
  }

  private patch(id: number, change: Partial<Record<string, unknown>>): void {
    this.items.update((list) => list.map((i) => (i.id === id ? ({ ...i, ...change } as ChatItem) : i)));
    this.scrollSoon();
  }

  private scrollSoon(): void {
    requestAnimationFrame(() => this.bottom()?.nativeElement.scrollIntoView({ block: 'end', behavior: 'smooth' }));
  }
}
