import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ApiService } from './core/api.service';
import type { AutoLearnInfo, Health, PageInfo, ProjectInfo, Settings, SkillSummary, StoredPlan } from './core/models';
import { addRecent, folderName, loadRecents, parentOf, saveRecents } from './core/recent';

/** The server API this page was written for. Keep in step with API_LEVEL in apps/server/src/config.ts. */
export const EXPECTED_API_LEVEL = 11;

/** True when the running server is older than this page (for example, the page was rebuilt but Launchpad was not restarted). */
export function needsRestart(health: { apiLevel?: number }): boolean {
  return health.apiLevel !== EXPECTED_API_LEVEL;
}

/** True when a page's address can be opened by itself (it has no :parameter). */
export const canPreview = (p: { route: string | null }): boolean => !!p.route && !p.route.includes(':');

export type Screen = 'projects' | 'new' | 'pages' | 'assist' | 'skills' | 'theme' | 'project' | 'api';
export type Theme = 'auto' | 'light' | 'dark';

/** The request that asks the assistant to change a page that already exists. It names the files so the assistant reads them first. */
export function editPrompt(page: Pick<PageInfo, 'name' | 'className' | 'route' | 'files'>, instruction: string): string {
  return (
    `Change the existing page "${page.name}" (component ${page.className}${page.route ? `, route ${page.route}` : ', not routed'}). Its files are: ${page.files.join(', ')}. ` +
    'Read those files first, and the files they import that matter. ' +
    `What I want: ${instruction.trim()}\n\n` +
    'Keep everything that is not mentioned working as it does now. Propose only the files that need to change, as complete files, and say in the summary what changed and what did not.'
  );
}

/** Ready-made changes for a page that already exists. */
export const ACTIONS: { label: string; text: string }[] = [
  { label: 'Make it accessible', text: "Fix accessibility: a label for every field, text for every button and link, keyboard use for anything clickable, correct heading order, header cells on tables and a visible focus. Use the library controls' own label inputs." },
  { label: 'Add validation', text: 'Add validation to every field that needs it, with clear inline messages, block saving until the form is valid, and warn about unsaved changes when leaving.' },
  { label: 'Add search and filters', text: 'Add a search box and filters for the main fields, using the library controls. Keep the existing columns and actions.' },
  { label: 'Use the library controls', text: 'Replace any plain HTML form controls, buttons and hand-made components with the matching library controls, keeping the behaviour the same.' },
  { label: 'Add loading and error states', text: 'Add loading, empty and error states with plain-English messages, and a retry action where a call can fail.' },
  { label: 'Tidy the layout', text: 'Tidy the layout: consistent spacing and headings, the shared page layout, and a layout that works at phone width.' },
  { label: 'Add tests', text: "Add unit tests for the page's logic (forms, validation, service calls) without changing how it behaves." },
];

export const EXAMPLES = ['A contact form with name, email, topic and message', 'A customers list with search, filters and paging', 'An edit page for a customer with validation'];

const THEME_KEY = 'launchpad.theme';
const WHERE_KEY = 'launchpad.where';

/** Where the developer was, so a refresh puts them back in the same project, screen and page. */
interface Where {
  path: string;
  screen: Screen;
  targetId: string | null;
}

function loadWhere(): Where | null {
  try {
    const v = JSON.parse(localStorage.getItem(WHERE_KEY) ?? 'null') as Where | null;
    return v && typeof v.path === 'string' ? v : null;
  } catch {
    return null;
  }
}

function saveWhere(where: Where | null): void {
  try {
    if (where) localStorage.setItem(WHERE_KEY, JSON.stringify(where));
    else localStorage.removeItem(WHERE_KEY);
  } catch {
    /* not remembering is fine */
  }
}

function loadTheme(): Theme {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

/** What the whole app shares: settings, the open project, its pages and the conversation's session. */
@Injectable({ providedIn: 'root' })
export class Store {
  private readonly api = inject(ApiService);

  readonly screen = signal<Screen>('projects');
  readonly health = signal<Health | null>(null);
  readonly settings = signal<Settings | null>(null);
  readonly startupError = signal('');
  readonly restartNeeded = signal(false);

  readonly project = signal<ProjectInfo | null>(null);
  readonly sessionId = signal<string | null>(null);
  readonly skills = signal<SkillSummary[]>([]);
  readonly plan = signal<StoredPlan | null>(null);
  readonly house = signal<AutoLearnInfo | null>(null);
  readonly pages = signal<PageInfo[] | null>(null);
  readonly recents = signal<string[]>(loadRecents());
  readonly theme = signal<Theme>(loadTheme());
  readonly settingsOpen = signal(false);
  /** True while the project from before a refresh is being opened again. */
  readonly restoring = signal(false);
  /** The first-run welcome (Claude Code install and sign-in). Opens when Launchpad starts and the assistant is not ready. */
  readonly welcomeOpen = signal(false);
  /** Quick find (Ctrl K). */
  readonly paletteOpen = signal(false);
  /** A package name, or '@project', for the Skills screen to read as soon as it opens (from "Learn it again"). Used once. */
  readonly skillPrefill = signal<string | null>(null);
  /** True while the assistant, the planner or project creation is running. Leaving the screen would lose it, so the app asks first. */
  readonly working = signal(false);
  /** The tab the assistant should show when it opens (for example the preview, from the Pages list). Used once. */
  readonly assistTab = signal<'changes' | 'preview' | 'history' | null>(null);

  /** The page being changed. Null means a new page. */
  readonly target = signal<PageInfo | null>(null);
  /** A request waiting for the assistant screen to send it (set when a page is started from the Pages screen). */
  readonly firstRequest = signal<{ text: string; label?: string; pageId?: string; images?: { data: string }[]; shots?: string[] } | null>(null);
  /** The plan page being built, so it can be ticked off once its files are applied. */
  readonly pendingPageId = signal<string | null>(null);

  readonly ready = computed(() => this.settings()?.assistant.ready ?? false);
  readonly notReadyMessage = computed(() => this.settings()?.assistant.message ?? '');
  readonly libraries = computed(() => this.skills().filter((s) => !s.house));
  readonly libraryNames = computed(() => {
    const names = this.libraries().map((s) => s.name);
    return names.length ? names.join(' · ') : 'Plain Angular';
  });
  readonly recentList = computed(() => this.recents().map((path) => ({ path, name: folderName(path) })));

  constructor() {
    effect(() => {
      const t = this.theme();
      if (t === 'auto') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', t);
      try {
        localStorage.setItem(THEME_KEY, t);
      } catch {
        /* the choice is just not remembered */
      }
    });
    // Remember where the developer is. Not while the last place is being restored.
    effect(() => {
      const project = this.project();
      const screen = this.screen();
      const target = this.target();
      if (this.restoring() || !project) return;
      saveWhere({ path: project.root, screen, targetId: target?.id ?? null });
    });
  }

  async init(): Promise<void> {
    try {
      const health = await this.api.request<Health>('GET', '/api/health');
      this.health.set(health);
      this.restartNeeded.set(needsRestart(health));
      this.settings.set(await this.api.request<Settings>('GET', '/api/settings'));
      if (!this.settings()!.assistant.ready) this.welcomeOpen.set(true);
    } catch (e) {
      this.startupError.set(e instanceof Error ? e.message : 'Cannot reach Launchpad.');
      return;
    }
    const where = loadWhere();
    if (where) await this.restore(where);
  }

  /** Opens the project the developer was in before a refresh, on the screen and page they were on. */
  private async restore(where: Where): Promise<void> {
    this.restoring.set(true);
    try {
      await this.openProject(where.path);
      if (where.screen === 'assist') {
        await this.loadPages();
        this.target.set(this.pages()?.find((p) => p.id === where.targetId) ?? null);
        this.screen.set('assist');
      } else if (where.screen === 'skills' || where.screen === 'new' || where.screen === 'theme' || where.screen === 'project' || where.screen === 'api') {
        this.screen.set(where.screen);
      }
    } catch {
      // The folder is gone, or could not be opened. Start from the Projects screen.
      saveWhere(null);
      this.closeProject();
    } finally {
      this.restoring.set(false);
    }
  }

  /** Whether it is fine to leave the current screen. Asks when something is still running. */
  private canLeave(): boolean {
    return !this.working() || confirm('The assistant is still working. If you leave now, it stops and this request is lost. Leave anyway?');
  }

  /** Goes to a screen. Returns false when the developer chose to stay because something is still running. */
  go(screen: Screen): boolean {
    if ((screen === 'pages' || screen === 'assist' || screen === 'theme' || screen === 'project' || screen === 'api') && !this.project()) screen = 'projects';
    if (screen !== this.screen() && !this.canLeave()) return false;
    this.screen.set(screen);
    return true;
  }

  /** Shows the computer's own folder window. Returns the chosen folder, or null if it was closed without choosing. */
  async chooseFolder(signal?: AbortSignal): Promise<string | null> {
    const last = this.recents()[0];
    const res = await this.api.request<{ path: string | null }>('POST', '/api/fs/pick', { start: last ? parentOf(last) : undefined }, signal);
    return res.path;
  }

  /** Opens a folder as the current project and starts a session for it. Throws a readable error if it cannot. */
  async openProject(path: string): Promise<void> {
    const res = await this.api.request<{ sessionId: string; project: ProjectInfo; skills: SkillSummary[]; house?: AutoLearnInfo }>('POST', '/api/sessions', { path });
    this.house.set(res.house ?? null);
    this.project.set(res.project);
    this.sessionId.set(res.sessionId);
    this.skills.set(res.skills);
    this.target.set(null);
    this.pages.set(null);
    this.recents.update((list) => {
      const next = addRecent(list, res.project.root);
      saveRecents(next);
      return next;
    });
    void this.loadPlan();
    void this.loadPages();
    this.screen.set('pages');
  }

  closeProject(): void {
    if (!this.canLeave()) return;
    saveWhere(null);
    this.project.set(null);
    this.sessionId.set(null);
    this.skills.set([]);
    this.plan.set(null);
    this.house.set(null);
    this.pages.set(null);
    this.target.set(null);
    this.screen.set('projects');
  }

  async loadPages(): Promise<void> {
    const root = this.project()?.root;
    if (!root) return;
    try {
      this.pages.set((await this.api.request<{ pages: PageInfo[] }>('GET', `/api/projects/pages?path=${encodeURIComponent(root)}`)).pages);
    } catch {
      this.pages.set([]);
    }
  }

  async loadPlan(): Promise<void> {
    const root = this.project()?.root;
    if (!root) return;
    try {
      this.plan.set((await this.api.request<{ plan: StoredPlan | null }>('GET', `/api/projects/plan?path=${encodeURIComponent(root)}`)).plan);
    } catch {
      this.plan.set(null);
    }
  }

  async markPage(pageId: string, status: 'todo' | 'built'): Promise<void> {
    const root = this.project()?.root;
    if (!root) return;
    const res = await this.api.request<{ plan: StoredPlan | null }>('POST', '/api/projects/plan/page', { path: root, pageId, status });
    if (res.plan) this.plan.set(res.plan);
  }

  /** Opens the assistant to change an existing page. */
  editPage(page: PageInfo, instruction?: string, label?: string): void {
    this.target.set(page);
    this.firstRequest.set(instruction ? { text: editPrompt(page, instruction), label: label ?? `${page.name}: ${instruction}` } : null);
    this.screen.set('assist');
  }

  /** Shows a page running, on the right of the assistant, without starting a change. */
  previewPage(page: PageInfo): void {
    this.target.set(page);
    this.firstRequest.set(null);
    this.assistTab.set('preview');
    this.screen.set('assist');
  }

  /** Sends the assistant a request that is not about one page (fix a build error, accessibility findings, build the sign-in pages). */
  askAssistant(text: string, label: string): void {
    this.target.set(null);
    this.firstRequest.set({ text, label });
    this.screen.set('assist');
  }

  /** Opens a project whose first build failed, and asks the assistant to find the cause and fix it. */
  async fixBuildWithAssistant(root: string, log: string): Promise<void> {
    await this.openProject(root);
    this.askAssistant(
      'The first build of this project failed (npm run build). Please find the cause and fix it with the smallest change. ' +
        'Do not ask me questions about it, just read the files you need and propose the fix.\n\nBuild output:\n```\n' +
        log.trim() +
        '\n```',
      'Please fix the build error in this project.',
    );
  }

  /** Opens the assistant for a new page, and sends the description straight away. */
  newPage(description: string, pictures?: { images: { data: string }[]; shots: string[] }): void {
    this.target.set(null);
    this.firstRequest.set({ text: description, ...(pictures?.images.length ? { images: pictures.images, shots: pictures.shots } : {}) });
    this.screen.set('assist');
  }

  /** Sends the assistant off to build one page of the project's plan. */
  buildPlanned(page: { id?: string; name: string; route: string; kind: string; description: string }): void {
    this.target.set(null);
    this.pendingPageId.set(page.id ?? null);
    const detail = page.description ? ` It should do this: ${page.description}` : '';
    this.firstRequest.set({
      label: `Build the "${page.name}" page`,
      text:
        `Build the "${page.name}" page (route ${page.route}, a ${page.kind} page).${detail} ` +
        'It is one page of the project plan in docs/PROJECT-PLAN.md, so look at that file for the other pages and keep the same style. ' +
        'Ask me only about things the plan does not answer.',
    });
    this.screen.set('assist');
  }

  async refreshSettings(check = false): Promise<void> {
    this.settings.set(await this.api.request<Settings>('GET', check ? '/api/settings?check=1' : '/api/settings'));
  }

  async saveSettings(update: { model?: string; provider?: 'auto' | 'claude-code' | 'api'; ccModel?: string; autoLearn?: boolean }): Promise<void> {
    this.settings.set(await this.api.request<Settings>('PUT', '/api/settings', update));
  }
}
