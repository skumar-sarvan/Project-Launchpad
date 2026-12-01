import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, inject } from '@angular/core';
import { Assist } from './assist';
import { Icon } from './icon';
import { ApiSettings } from './api-settings';
import { NewProject } from './new-project';
import { type Command, Palette } from './palette';
import { Project } from './project';
import { ThemeWizard } from './theme';
import { Welcome } from './welcome';
import { Pages } from './pages';
import { Projects } from './projects';
import { SettingsDialog } from './settings';
import { Skills } from './skills';
import { Store, canPreview } from './store';

@Component({
  selector: 'lp-app',
  imports: [Projects, NewProject, Pages, Assist, Skills, SettingsDialog, Icon, ThemeWizard, Welcome, Project, ApiSettings, Palette],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
    }
    .top {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      gap: 12px;
      height: 52px;
      padding: 0 20px;
      background: var(--panel);
      border-bottom: 1px solid var(--line);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0;
      border: 0;
      background: none;
      font-weight: 650;
    }
    .mark {
      display: block;
      width: 26px;
      height: 26px;
      border-radius: 7px;
    }
    .crumb {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      color: var(--muted);
    }
    .crumb button {
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
    }
    .crumb button:hover {
      color: var(--ink);
    }
    .crumb b {
      color: var(--ink);
      font-weight: 600;
    }
    .menu {
      position: relative;
    }
    .menu summary {
      list-style: none;
    }
    .menu summary::-webkit-details-marker {
      display: none;
    }
    .menu .list {
      position: absolute;
      inset-block-start: calc(100% + 6px);
      inset-inline-end: 0;
      z-index: 30;
      min-width: 220px;
      padding: 6px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--panel);
      box-shadow: var(--shadow);
    }
    .menu summary {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .menu .list hr {
      margin: 6px 0;
      border: 0;
      border-top: 1px solid var(--line);
    }
    .iconbtn {
      padding: 6px 8px;
    }
    .menu .item {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 7px 10px;
      border: 0;
      border-radius: 6px;
      background: none;
      text-align: start;
    }
    .menu .item:hover {
      background: var(--soft);
    }
    .banner {
      padding: 10px 20px;
      background: var(--warn-soft);
      border-bottom: 1px solid var(--line);
    }
    kbd {
      padding: 0 5px;
      border: 1px solid var(--line);
      border-radius: 4px;
      color: var(--muted);
    }
  `,
  template: `
    <header class="top">
      <button type="button" class="brand" (click)="store.go(store.project() ? 'pages' : 'projects')">
        <img class="mark" src="launchpad-mark.svg" alt="" width="26" height="26" /> Launchpad
      </button>
      @if (store.project(); as p) {
        <span class="crumb">
          /
          <button type="button" (click)="store.go('pages')">{{ p.name }}</button>
          @if (store.screen() === 'assist') { / <b>Assistant</b> }
          @if (store.screen() === 'theme') { / <b>Theme</b> }
          @if (store.screen() === 'project') { / <b>Overview and health</b> }
          @if (store.screen() === 'api') { / <b>API and sign-in</b> }
        </span>
      } @else if (store.screen() === 'skills') {
        <span class="crumb">/ <b>Skills</b></span>
      } @else if (store.screen() === 'new') {
        <span class="crumb">/ <b>New project</b></span>
      }
      <span class="sp"></span>


      <button type="button" class="btn ghost" title="Quick find (Ctrl K)" aria-label="Quick find" (click)="store.paletteOpen.set(true)"><lp-icon name="search" /> <kbd>Ctrl K</kbd></button>

      @if (store.project()) {
        <details class="menu" #pm>
          <summary class="btn ghost" aria-label="Project actions" aria-haspopup="menu">
            <lp-icon name="folder" /> Project <lp-icon name="chevron" [size]="14" />
          </summary>
          <div class="list" role="menu" (click)="pm.open = false">
            <button type="button" class="item" role="menuitem" (click)="vscode()"><lp-icon name="code" /> Open in VS Code</button>
            <button type="button" class="item" role="menuitem" (click)="store.go('projects')"><lp-icon name="swap" /> Switch project</button>
            <button type="button" class="item" role="menuitem" (click)="store.go('project')"><lp-icon name="page" /> Overview and health</button>
            <button type="button" class="item" role="menuitem" (click)="store.go('api')"><lp-icon name="settings" /> API and sign-in</button>
            <button type="button" class="item" role="menuitem" (click)="store.go('theme')"><lp-icon name="palette" /> Theme</button>
            <button type="button" class="item" role="menuitem" (click)="store.go('new')"><lp-icon name="plus" /> Start a new project</button>
            <hr />
            <button type="button" class="item" role="menuitem" (click)="store.closeProject()"><lp-icon name="close" /> Close this project</button>
          </div>
        </details>
      }

      <details class="menu" #sm>
        <summary class="btn ghost" aria-label="Settings" aria-haspopup="menu">
          <lp-icon name="settings" /> Settings
          @if (!store.ready() && store.settings()) { <span class="tag w">Set up</span> }
          <lp-icon name="chevron" [size]="14" />
        </summary>
        <div class="list" role="menu" (click)="sm.open = false">
          <button type="button" class="item" role="menuitem" (click)="store.settingsOpen.set(true)"><lp-icon name="bot" /> Claude Code and model</button>
          <button type="button" class="item" role="menuitem" (click)="store.go('skills')"><lp-icon name="brain" /> Skills</button>
          <hr />
          <button type="button" class="item" role="menuitem" (click)="cycleTheme()">
            <lp-icon [name]="store.theme() === 'dark' ? 'moon' : 'sun'" /> Colours: {{ store.theme() }}
          </button>
        </div>
      </details>
    </header>

    @if (store.startupError(); as err) {
      <div class="banner" role="alert"><strong>Launchpad could not start.</strong> {{ err }}</div>
    } @else if (store.restartNeeded()) {
      <div class="banner" role="alert">
        <strong>Launchpad needs a restart.</strong> This page is newer than the copy that is running. Stop it (Ctrl+C), start it again with <code>npm start</code>, and reload.
      </div>
    }

    <main id="main">
      @if (store.restoring()) {
        <div class="page" role="status"><span class="spin"></span> Opening your project again…</div>
      } @else {
      @switch (store.screen()) {
        @case ('projects') { <lp-projects /> }
        @case ('new') { <lp-new-project /> }
        @case ('pages') { <lp-pages /> }
        @case ('assist') { <lp-assist /> }
        @case ('skills') { <lp-skills /> }
        @case ('theme') { <lp-theme /> }
        @case ('project') { <lp-project /> }
        @case ('api') { <lp-api-settings /> }
      }
      }
    </main>

    @if (store.welcomeOpen()) {
      <lp-welcome />
    }

    @if (store.paletteOpen()) {
      <lp-palette [commands]="commands()" (closed)="store.paletteOpen.set(false)" />
    }

    @if (store.settingsOpen()) {
      <lp-settings />
    }
  `,
})
export class App implements OnInit {
  protected readonly store = inject(Store);

  ngOnInit(): void {
    void this.store.init();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.store.settingsOpen.set(false);
    this.closeMenus(null);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    this.closeMenus(event.target as Node | null);
  }

  /** Closes every open menu that does not contain the click. */
  private closeMenus(inside: Node | null): void {
    document.querySelectorAll<HTMLDetailsElement>('details.menu[open]').forEach((d) => {
      if (!inside || !d.contains(inside)) d.open = false;
    });
  }

  @HostListener('document:keydown', ['$event'])
  protected onKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.store.paletteOpen.update((v) => !v);
    }
  }

  /** Everything quick find can do, for the open project or without one. */
  protected readonly commands = computed<Command[]>(() => {
    const s = this.store;
    const list: Command[] = [
      { id: 'projects', label: 'Go to Projects', hint: 'open or start a project', run: () => s.go('projects') },
      { id: 'new', label: 'Start a new project', hint: 'plan it with AI', run: () => s.go('new') },
      { id: 'skills', label: 'Go to Skills', hint: 'what Launchpad knows, teach a new one', run: () => s.go('skills') },
      { id: 'settings', label: 'Open settings', hint: 'Claude Code and model', run: () => s.settingsOpen.set(true) },
      { id: 'colours', label: 'Change colours', hint: 'automatic, dark or light', run: () => this.cycleTheme() },
    ];
    if (s.project()) {
      list.splice(
        1,
        0,
        { id: 'pages', label: 'Go to Pages', hint: s.project()!.name, run: () => s.go('pages') },
        { id: 'overview', label: 'Overview and health', hint: 'checks, accessibility, plan', run: () => s.go('project') },
        { id: 'api', label: 'API and sign-in settings', hint: 'addresses, keys, environments', run: () => s.go('api') },
        { id: 'theme', label: 'Theme', hint: 'colours, shape, type, logos', run: () => s.go('theme') },
        { id: 'vscode', label: 'Open in VS Code', run: () => this.vscode() },
      );
      for (const pg of s.pages() ?? []) {
        list.push({ id: 'edit:' + pg.id, label: 'Edit ' + pg.name + ' with AI', hint: pg.route ?? 'component', run: () => s.editPage(pg) });
        if (canPreview(pg)) list.push({ id: 'prev:' + pg.id, label: 'Preview ' + pg.name, hint: pg.route ?? '', run: () => s.previewPage(pg) });
      }
    }
    for (const r of s.recentList().slice(0, 5)) list.push({ id: 'recent:' + r.path, label: 'Open ' + r.name, hint: r.path, run: () => void s.openProject(r.path).catch(() => s.go('projects')) });
    return list;
  });

  protected cycleTheme(): void {
    this.store.theme.update((t) => (t === 'auto' ? 'dark' : t === 'dark' ? 'light' : 'auto'));
  }

  /** Hands the folder to VS Code through its own link. Launchpad runs no command. */
  protected vscode(): void {
    const root = this.store.project()?.root;
    if (root) window.location.href = 'vscode://file/' + encodeURI(root.split(String.fromCharCode(92)).join('/'));
  }
}
