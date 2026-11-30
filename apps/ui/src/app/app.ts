import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, effect, inject, untracked } from '@angular/core';
import { ApiPage } from './api-page';
import { PreviewService } from './preview.service';
import { BuildStep } from './build-step';
import { Home } from './home';
import { LearnWizard } from './learn-wizard';
import { NewProject } from './new-project';
import { Palette, type Command } from './palette';
import { ProjectPage } from './project-page';
import { SettingsDialog } from './settings-dialog';
import { SkillsPage } from './skills-page';
import { ThemePage } from './theme-page';
import { folderName } from './recent';
import { Workspace, type View } from './workspace';

interface NavItem {
  view: View;
  label: string;
  icon: string;
  needsProject?: boolean;
  soon?: boolean;
}

/** Screens about the open project. */
const PROJECT_NAV: NavItem[] = [
  { view: 'build', label: 'Build pages', icon: '🛠️' },
  { view: 'project', label: 'Overview and health', icon: '📋' },
  { view: 'api', label: 'API and sign-in', icon: '🔌' },
];

/** Screens about Launchpad itself. */
const APP_NAV: NavItem[] = [
  { view: 'home', label: 'Home', icon: '🏠' },
  { view: 'skills', label: 'Skills', icon: '🎓' },
  { view: 'theme', label: 'Theme', icon: '🎨', soon: true },
];

@Component({
  selector: 'app-root',
  imports: [Home, NewProject, BuildStep, ProjectPage, ApiPage, SkillsPage, LearnWizard, ThemePage, SettingsDialog, Palette],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit {
  protected readonly ws = inject(Workspace);
  protected readonly projectNav = PROJECT_NAV;
  protected readonly appNav = APP_NAV;
  protected readonly preview = inject(PreviewService);

  constructor() {
    // When the screen changes, move the keyboard and the screen reader to the new screen's content.
    let first = true;
    effect(() => {
      this.ws.view();
      untracked(() => {
        if (first) {
          first = false;
          return;
        }
        queueMicrotask(() => document.getElementById('main')?.focus({ preventScroll: true }));
      });
    });
  }

  /** The sidebar highlights "Skills" while teaching a library, and "Home" while planning a new project. */
  protected readonly active = computed<View>(() => {
    const v = this.ws.view();
    return v === 'learn' ? 'skills' : v === 'new' ? 'home' : v;
  });

  protected readonly commands = computed<Command[]>(() => {
    const ws = this.ws;
    const list: Command[] = [
      { id: 'home', label: 'Go to Home', run: () => ws.go('home') },
      { id: 'new', label: 'Start a new project', hint: 'plan with AI', run: () => ws.go('new') },
      { id: 'skills', label: 'Go to Skills', hint: 'libraries Launchpad knows', run: () => ws.go('skills') },
      { id: 'learn', label: 'Teach Launchpad a library', run: () => ws.go('learn') },
      { id: 'theme', label: 'Theme wizard', hint: 'coming soon', run: () => ws.go('theme') },
      { id: 'settings', label: 'Open settings', hint: 'key and model', run: () => ws.settingsOpen.set(true) },
      ...(ws.project()
        ? [
            { id: 'api', label: 'API and sign-in settings', hint: 'addresses, keys, environments', run: () => ws.go('api') },
            { id: 'preview', label: 'Preview the project', hint: 'start the dev server and open it', run: () => void this.preview.open('/') },
          ]
        : []),
      { id: 'dark', label: 'Switch dark and light mode', run: () => this.cycleColour() },
    ];
    if (ws.project()) {
      list.splice(1, 0, { id: 'build', label: 'Build a page', hint: ws.project()!.name, run: () => ws.go('build') }, { id: 'project', label: 'Project health and plan', hint: ws.project()!.name, run: () => ws.go('project') });
    }
    for (const path of ws.recents().slice(0, 5)) {
      list.push({ id: `recent:${path}`, label: `Open ${folderName(path)}`, hint: path, run: () => void ws.openProject(path).catch(() => ws.go('home')) });
    }
    return list;
  });

  ngOnInit(): void {
    void this.ws.init();
  }

  @HostListener('document:keydown', ['$event'])
  protected onKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.ws.paletteOpen.update((v) => !v);
    }
  }

  protected skipToMain(): void {
    document.getElementById('main')?.focus();
  }

  /** "CoreKit controls · CoreKit auth", or "Plain Angular". */
  protected libraryNames(): string {
    const names = this.ws.libraries().map((s) => s.name);
    return names.length ? names.join(' · ') : 'Plain Angular';
  }

  protected previewDot(): string {
    return { stopped: '', starting: 'is-warn', running: 'is-ok', failed: 'is-fail' }[this.preview.status().state];
  }

  protected previewText(): string {
    return { stopped: 'is off', starting: 'is starting…', running: 'is running', failed: 'did not start' }[this.preview.status().state];
  }

  protected cycleColour(): void {
    this.ws.colour.update((c) => (c === 'auto' ? 'dark' : c === 'dark' ? 'light' : 'auto'));
  }

  protected colourLabel(): string {
    return { auto: 'Colours: automatic', dark: 'Colours: dark', light: 'Colours: light' }[this.ws.colour()];
  }
}
