import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import type { AutoLearnInfo, Health, PageInfo, ProjectInfo, Settings, SkillSummary, StoredPlan } from './models';
import { addRecent, loadRecents, parentOf, saveRecents } from './recent';

/** The screens. "theme" is reserved for the theme wizard that is coming. */
export type View = 'home' | 'new' | 'build' | 'project' | 'api' | 'skills' | 'learn' | 'theme';

export type ColourMode = 'auto' | 'light' | 'dark';

/** The server API this page was written for. Keep in step with API_LEVEL in apps/server/src/config.ts. */
export const EXPECTED_API_LEVEL = 9;

/** True when the running server is older than this page (for example, the UI was rebuilt but Launchpad was not restarted). */
export function needsRestart(health: { apiLevel?: number }): boolean {
  return health.apiLevel !== EXPECTED_API_LEVEL;
}

/** The request that asks the assistant to change a page that already exists. It names the files so the assistant reads them first. */
export function editPrompt(page: Pick<PageInfo, 'name' | 'className' | 'route' | 'files'>, instruction: string): string {
  return (
    `Change the existing page "${page.name}" (component ${page.className}${page.route ? `, route ${page.route}` : ', not routed'}). Its files are: ${page.files.join(', ')}. ` +
    'Read those files first, and the files they import that matter. ' +
    `What I want: ${instruction.trim()}

` +
    'Keep everything that is not mentioned working as it does now. Propose only the files that need to change, as complete files, and say in the summary what changed and what did not.'
  );
}

/** A folder chosen for a new project, handed from Home to the new-project wizard. */
export interface FolderPreset {
  folder: string;
  /** True when the folder already has files, so the project goes in a new folder inside it. */
  subfolder: boolean;
  suggestedName: string;
}

const COLOUR_KEY = 'launchpad.colour';

function loadColour(): ColourMode {
  try {
    const v = localStorage.getItem(COLOUR_KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

/** What the whole app shares: settings, the open project, and the conversation's session. */
@Injectable({ providedIn: 'root' })
export class Workspace {
  private readonly api = inject(ApiService);

  readonly version = signal('');
  /** What Launchpad reports about itself: its key, its model, and what it knows about the CK controls. */
  readonly health = signal<Health | null>(null);
  readonly settings = signal<Settings | null>(null);
  readonly project = signal<ProjectInfo | null>(null);
  readonly sessionId = signal<string | null>(null);
  /** The libraries the open project uses. */
  readonly projectSkills = signal<SkillSummary[]>([]);
  /** The open project's plan, if it was made with the new-project wizard. */
  readonly plan = signal<StoredPlan | null>(null);
  readonly view = signal<View>('home');
  readonly settingsOpen = signal(false);
  readonly paletteOpen = signal(false);
  readonly startupError = signal('');
  /** The page is newer than the Launchpad that is running. */
  readonly restartNeeded = signal(false);
  /** A request for the build screen to send as soon as it opens (for example, "fix this build error"). Used once. */
  readonly initialPrompt = signal<string | null>(null);
  /** What the chat shows for that request, when the full text is long or technical. */
  readonly initialLabel = signal<string | null>(null);
  /** The plan page the assistant is building now. It is marked built once its files are applied. */
  readonly pendingPageId = signal<string | null>(null);
  /** The existing page the developer is changing with the assistant. Shown as a chip above the message box. */
  readonly editTarget = signal<PageInfo | null>(null);
  /** Something the Project screen should do as soon as it shows (for example, install the packages). Used once. */
  readonly projectAction = signal<'install' | null>(null);
  /** Where the Teach wizard should start, when another screen sends the developer there (for example "learn this skill again"). */
  readonly learnPrefill = signal<{ mode: 'package' | 'project'; package?: string } | null>(null);
  readonly skillMissing = signal<string[]>([]);
  /** Folders opened before, newest first. Remembered in this browser only. */
  readonly recents = signal<string[]>(loadRecents());
  /** Set by Home when it sends an empty or non-Angular folder to the new-project wizard. Used once. */
  readonly folderPreset = signal<FolderPreset | null>(null);
  readonly colour = signal<ColourMode>(loadColour());

  /** The assistant cannot be reached yet (Claude Code is not set up, and there is no API key). Kept under this name for the screens that use it. */
  readonly needsKey = computed(() => this.settings() !== null && !this.settings()!.assistant.ready);
  /** What to tell the developer when the assistant is not ready. */
  readonly assistantMessage = computed(() => this.settings()?.assistant.message ?? '');
  /** What Launchpad did when the project was opened to learn how it is written. */
  readonly house = signal<AutoLearnInfo | null>(null);
  /** The note about it, shown once on the Build screen until it is dismissed. */
  readonly houseNoticeShown = signal(false);
  /** The libraries the project uses (its own style guide is a skill too, but not a library). */
  readonly libraries = computed(() => this.projectSkills().filter((s) => !s.house));
  readonly usesCoreKit = computed(() => this.projectSkills().some((s) => s.id === 'corekit'));

  constructor() {
    // Bootstrap reads data-bs-theme. "auto" follows the computer's own light or dark setting.
    effect(() => {
      const mode = this.colour();
      const dark = mode === 'dark' || (mode === 'auto' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.setAttribute('data-bs-theme', dark ? 'dark' : 'light');
      try {
        localStorage.setItem(COLOUR_KEY, mode);
      } catch {
        /* the choice is just not remembered */
      }
    });
  }

  async init(): Promise<void> {
    try {
      const health = await this.api.request<Health>('GET', '/api/health');
      this.health.set(health);
      this.restartNeeded.set(needsRestart(health));
      this.version.set(health.version);
      this.skillMissing.set(health.skillMissing);
      this.settings.set(await this.api.request<Settings>('GET', '/api/settings'));
    } catch (e) {
      this.startupError.set(e instanceof Error ? e.message : 'Cannot reach Launchpad.');
    }
  }

  go(view: View): void {
    // Project screens need a project. Without one, the way in is Home.
    if ((view === 'build' || view === 'project' || view === 'api') && !this.project()) view = 'home';
    this.view.set(view);
  }

  lastProjectPath(): string {
    return this.recents()[0] ?? '';
  }

  /** Shows the computer's own folder window. Returns the chosen folder, or null if it was closed without choosing. */
  async chooseFolder(signal?: AbortSignal): Promise<string | null> {
    const last = this.lastProjectPath();
    const res = await this.api.request<{ path: string | null }>('POST', '/api/fs/pick', { start: last ? parentOf(last) : undefined }, signal);
    return res.path;
  }

  /** Looks at a folder and says what is in it, without opening it. */
  async inspect(path: string): Promise<ProjectInfo> {
    return this.api.request<ProjectInfo>('POST', '/api/projects/inspect', { path });
  }

  /** Looks at the folder and starts a conversation about it. Throws a readable error if it cannot. */
  async openProject(path: string, goTo: View | null = 'build'): Promise<void> {
    const res = await this.api.request<{ sessionId: string; project: ProjectInfo; skills: SkillSummary[]; house?: AutoLearnInfo }>('POST', '/api/sessions', { path });
    this.house.set(res.house ?? null);
    this.houseNoticeShown.set(!!res.house && ['created', 'updated', 'stale'].includes(res.house.status));
    this.project.set(res.project);
    this.sessionId.set(res.sessionId);
    this.projectSkills.set(res.skills);
    this.recents.update((list) => {
      const next = addRecent(list, res.project.root);
      saveRecents(next);
      return next;
    });
    void this.loadPlan();
    if (goTo) this.view.set(goTo);
  }

  /** The plan saved in a folder, if it has one. Used to remember that a project was made with no UI library on purpose. */
  async storedPlan(path: string): Promise<StoredPlan | null> {
    try {
      return (await this.api.request<{ plan: StoredPlan | null }>('GET', `/api/projects/plan?path=${encodeURIComponent(path)}`)).plan;
    } catch {
      return null;
    }
  }

  /** Reads the project's plan again (after a page is marked built, for example). */
  async loadPlan(): Promise<void> {
    const root = this.project()?.root;
    if (!root) {
      this.plan.set(null);
      return;
    }
    try {
      const res = await this.api.request<{ plan: StoredPlan | null }>('GET', `/api/projects/plan?path=${encodeURIComponent(root)}`);
      this.plan.set(res.plan);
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

  /** Opens the build screen set up to change an existing page, with the instruction sent straight away when one is given. */
  editPage(page: PageInfo, instruction?: string, label?: string): void {
    this.editTarget.set(page);
    if (instruction) {
      this.initialLabel.set(label ?? `${page.name}: ${instruction}`);
      this.initialPrompt.set(editPrompt(page, instruction));
    }
    this.go('build');
  }

  /** Sends the assistant off to build one page of the plan. */
  buildPage(page: { id?: string; name: string; route: string; kind: string; description: string }): void {
    this.pendingPageId.set(page.id ?? null);
    const detail = page.description ? ` It should do this: ${page.description}` : '';
    this.initialLabel.set(`Build the "${page.name}" page`);
    this.initialPrompt.set(
      `Build the "${page.name}" page (route ${page.route}, a ${page.kind} page).${detail} ` +
        'It is one page of the project plan in docs/PROJECT-PLAN.md, so look at that file for the other pages and keep the same style. ' +
        'Ask me only about things the plan does not answer.',
    );
    this.go('build');
  }

  closeProject(): void {
    this.project.set(null);
    this.sessionId.set(null);
    this.projectSkills.set([]);
    this.house.set(null);
    this.houseNoticeShown.set(false);
    this.plan.set(null);
    this.editTarget.set(null);
    this.view.set('home');
  }

  /** Reads the settings again. With `check`, Claude Code is asked again whether it is installed and signed in. */
  async refreshSettings(check = false): Promise<void> {
    this.settings.set(await this.api.request<Settings>('GET', check ? '/api/settings?check=1' : '/api/settings'));
  }

  async saveSettings(update: { apiKey?: string; model?: string; provider?: 'auto' | 'claude-code' | 'api'; ccModel?: string; autoLearn?: boolean }): Promise<void> {
    this.settings.set(await this.api.request<Settings>('PUT', '/api/settings', update));
  }
}
