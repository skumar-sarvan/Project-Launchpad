import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { Runner } from './runner.ts';

/**
 * Starts a project's own development server so the developer can see the result, and stops it again.
 * Only fixed commands are run (`npx ng serve` with a port Launchpad picks and a configuration name it has checked
 * against the project's angular.json). Nothing from the browser is put into a command.
 */

export type PreviewState = 'stopped' | 'starting' | 'running' | 'failed';

export interface PreviewStatus {
  state: PreviewState;
  /** The address to open, once the server is ready. */
  url: string | null;
  port: number | null;
  configuration: string | null;
  /** What to tell the developer when it did not start. */
  message: string | null;
  /** Whether the latest build worked. Null until the first build has finished. */
  buildOk: boolean | null;
  /** The last lines the server printed. */
  log: string[];
}

export class PreviewError extends Error {
  readonly code: 'no-project' | 'not-installed' | 'bad-configuration' | 'too-many';
  constructor(code: PreviewError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

interface Session {
  root: string;
  port: number;
  configuration: string | null;
  state: PreviewState;
  log: string[];
  message: string | null;
  controller: AbortController;
  buildOk: boolean | null;
  /** Checking that the page can really be loaded. */
  probing: boolean;
}

const MAX_LOG = 120;
const MAX_SERVERS = 3;
/** The build finished and worked. */
const BUILT = /(bundle generation complete|Compiled successfully)/i;
/** The build finished with errors, or reported one. */
const BROKEN = /(bundle generation failed|✘ \[ERROR\]|error TS\d+|Build failed)/i;
/** The dev server is listening. This can print before the first build is done, so it is not enough on its own. */
const LISTENING = /Local:\s+https?:\/\//i;
/** The configurations Launchpad's API page sets up. Any other name is refused. */
export const PREVIEW_CONFIGURATIONS = ['development', 'uat', 'production'] as const;

/** Looks for a free port, one after the other from `from`. */
export async function findFreePort(from = 4300, tries = 60): Promise<number> {
  for (let port = from; port < from + tries; port++) {
    const free = await new Promise<boolean>((resolve) => {
      const server = net.createServer();
      server.once('error', () => resolve(false));
      server.once('listening', () => server.close(() => resolve(true)));
      server.listen(port, '127.0.0.1');
    });
    if (free) return port;
  }
  throw new Error('No free port was found for the preview.');
}

/**
 * True when the app can really be loaded from the dev server: the page answers, and the first script it points at answers too
 * (the dev server holds the request until that script has been built). A blank page is what a script that is not ready looks like.
 */
export async function probePage(url: string): Promise<boolean> {
  try {
    const page = await fetch(`${url}/`, { signal: AbortSignal.timeout(20_000) });
    if (!page.ok) return false;
    const html = await page.text();
    if (!/<app-root|<[a-z]+-root|<body/i.test(html)) return false;
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/gi)].map((m) => m[1]);
    const main = scripts.find((s) => /main/i.test(s)) ?? scripts[0];
    if (!main) return true;
    const js = await fetch(new URL(main, `${url}/`), { signal: AbortSignal.timeout(30_000) });
    if (!js.ok) return false;
    return (await js.text()).length > 0;
  } catch {
    return false;
  }
}

/** Says in plain words why a dev server stopped before it was ready. */
export function explainPreview(log: string): string {
  if (/EADDRINUSE|address already in use|Port \d+ is already in use/i.test(log)) return 'The port for the preview was already in use. Try again.';
  if (/Cannot find module|MODULE_NOT_FOUND|node_modules/i.test(log) && /ng|angular/i.test(log)) return 'The project\'s packages are not installed properly. Run npm install in the project, then try again.';
  if (/error TS\d+|Could not resolve|NG\d{4}|✘ \[ERROR\]/i.test(log)) return 'The project has a build error, so the preview cannot start. The log shows the first errors. "Ask the assistant to fix it" can read them.';
  if (/not recognized|ENOENT|not found/i.test(log)) return 'The Angular tool could not be run. Check that npm install has been done in the project.';
  return 'The preview stopped before it was ready. The log shows what it said.';
}

export class DevServers {
  private readonly sessions = new Map<string, Session>();
  private readonly run: Runner;
  private readonly pickPort: () => Promise<number>;
  private readonly probe: (url: string) => Promise<boolean>;

  constructor(options: { run: Runner; findPort?: () => Promise<number>; probe?: (url: string) => Promise<boolean> }) {
    this.run = options.run;
    this.probe = options.probe ?? probePage;
    this.pickPort = options.findPort ?? (() => findFreePort(4300));
  }

  private key(root: string): string {
    return path.resolve(root).toLowerCase();
  }

  status(root: string): PreviewStatus {
    const s = this.sessions.get(this.key(root));
    if (!s) return { state: 'stopped', url: null, port: null, configuration: null, message: null, buildOk: null, log: [] };
    return {
      state: s.state,
      url: s.state === 'running' ? `http://localhost:${s.port}` : null,
      port: s.port,
      configuration: s.configuration,
      message: s.message,
      buildOk: s.buildOk,
      log: s.log.slice(-60),
    };
  }

  /** Starts the server (or returns the one that is already running). Rejects with a PreviewError the page can explain. */
  async start(root: string, options: { configuration?: string } = {}): Promise<PreviewStatus> {
    const key = this.key(root);
    const existing = this.sessions.get(key);
    if (existing && (existing.state === 'starting' || existing.state === 'running')) return this.status(root);
    if (existing) {
      // One that stopped working (a build with errors) may still be running. End it, so there is never a second one.
      existing.state = 'stopped';
      existing.controller.abort();
      this.sessions.delete(key);
    }

    const pkg = path.join(root, 'package.json');
    const angular = path.join(root, 'angular.json');
    if (!fs.existsSync(pkg) || !fs.existsSync(angular)) throw new PreviewError('no-project', 'This folder is not an Angular project, so there is nothing to preview.');
    if (!fs.existsSync(path.join(root, 'node_modules', '@angular', 'core'))) {
      throw new PreviewError('not-installed', 'The project\'s packages are not installed. Run npm install in the project first.');
    }
    let configuration: string | null = null;
    if (options.configuration) {
      if (!(PREVIEW_CONFIGURATIONS as readonly string[]).includes(options.configuration)) throw new PreviewError('bad-configuration', 'That configuration is not one Launchpad can preview.');
      if (!this.hasServeConfiguration(angular, options.configuration)) {
        throw new PreviewError('bad-configuration', `The project has no "${options.configuration}" setup yet. Set up the environments on the API page first.`);
      }
      configuration = options.configuration;
    }
    const running = [...this.sessions.values()].filter((s) => s.state === 'starting' || s.state === 'running').length;
    if (running >= MAX_SERVERS) throw new PreviewError('too-many', `Launchpad is already previewing ${MAX_SERVERS} projects. Stop one first.`);

    const port = await this.pickPort();
    const session: Session = { root, port, configuration, state: 'starting', log: [], message: null, controller: new AbortController(), buildOk: null, probing: false };
    this.sessions.set(key, session);

    const args = ['ng', 'serve', '--port', String(port), '--host', '127.0.0.1', ...(configuration ? ['--configuration', configuration] : [])];
    void this.run('npx', args, {
      cwd: root,
      signal: session.controller.signal,
      onLog: (line) => {
        session.log.push(line);
        if (session.log.length > MAX_LOG) session.log.splice(0, session.log.length - MAX_LOG);
        this.onLine(session, line);
      },
    }).then((result) => {
      if (session.state === 'stopped') return; // stopped on purpose
      if (session.state === 'starting' || session.state === 'failed') {
        // It never got as far as running. Keep the reason it already gave, if it gave one.
        session.state = 'failed';
        session.message = session.message ?? explainPreview(`${session.log.join('\n')}\n${result.output}`);
      } else {
        session.state = 'stopped';
        session.message = 'The preview server has stopped.';
      }
    });
    return this.status(root);
  }

  /**
   * Moves the preview along as the dev server talks. It is only "running" once the build has worked AND the page and its main
   * script can really be fetched, so a tab opened on it is never blank. A build with errors is "did not start" with the reason,
   * and it recovers by itself when the next build works (the dev server rebuilds when a file changes).
   */
  private onLine(session: Session, line: string): void {
    if (BROKEN.test(line)) {
      session.buildOk = false;
      if (session.state === 'starting') {
        session.state = 'failed';
        session.message = explainPreview(session.log.join('\n'));
      } else if (session.state === 'running') {
        session.message = 'The latest change has a build error, so the page may be out of date. See the log.';
      }
      return;
    }
    if (BUILT.test(line)) {
      session.buildOk = true;
      if (session.state === 'running') session.message = null;
      else void this.verify(session);
      return;
    }
    if (LISTENING.test(line) && session.state === 'starting' && session.buildOk !== false) void this.verify(session);
  }

  /** Waits until the page can be fetched, then calls the preview running. */
  private async verify(session: Session): Promise<void> {
    if (session.probing) return;
    session.probing = true;
    try {
      const url = `http://localhost:${session.port}`;
      for (let i = 0; i < 40 && !session.controller.signal.aborted; i++) {
        if (session.buildOk === false) return;
        if (await this.probe(url)) {
          if (session.state === 'starting' || session.state === 'failed') {
            session.state = 'running';
            session.message = null;
          }
          return;
        }
        await new Promise((r) => setTimeout(r, 750));
      }
      if (session.state === 'starting') {
        session.state = 'failed';
        session.message = 'The dev server started but the page could not be loaded from it. The log shows what it said.';
      }
    } finally {
      session.probing = false;
    }
  }

  stop(root: string): PreviewStatus {
    const key = this.key(root);
    const s = this.sessions.get(key);
    if (s) {
      s.state = 'stopped';
      s.controller.abort();
      this.sessions.delete(key);
    }
    return this.status(root);
  }

  /** Called when Launchpad itself closes, so no dev server is left running. */
  stopAll(): void {
    for (const s of this.sessions.values()) {
      s.state = 'stopped';
      s.controller.abort();
    }
    this.sessions.clear();
  }

  private hasServeConfiguration(angularJson: string, name: string): boolean {
    try {
      const json = JSON.parse(fs.readFileSync(angularJson, 'utf8')) as { projects?: Record<string, { architect?: { serve?: { configurations?: Record<string, unknown> } } }> };
      return Object.values(json.projects ?? {}).some((p) => !!p.architect?.serve?.configurations?.[name]);
    } catch {
      return false;
    }
  }
}
