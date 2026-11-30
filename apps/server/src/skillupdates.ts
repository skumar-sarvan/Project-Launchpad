import fs from 'node:fs';
import path from 'node:path';
import { PACKAGE_NAME } from './libscan.ts';
import type { Runner } from './runner.ts';
import type { SkillPack } from './skills.ts';

/**
 * Checks whether what Launchpad knows about a library is out of step with the project: the project may have a newer
 * version installed than the skill was made from, and a newer version may exist on the registry.
 * The registry check is optional (it needs the network, and CoreKit needs the developer's own feed sign-in).
 */

export type UpdateStatus = 'current' | 'project-newer' | 'project-older' | 'update-available' | 'not-installed' | 'unknown';

export interface SkillUpdate {
  id: string;
  name: string;
  package: string;
  bundled: boolean;
  /** The version the skill was made from. */
  knownVersion: string | null;
  installedVersion: string | null;
  latestVersion: string | null;
  status: UpdateStatus;
  message: string;
  /** What the developer can do about it. */
  action: 'relearn' | 'upgrade-package' | 'update-launchpad' | 'none';
}

/** Compares two versions by major, minor, patch. Pre-release tags are ignored. Returns negative, zero or positive. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => (/(\d+)\.(\d+)\.(\d+)/.exec(v) ?? /(\d+)\.(\d+)()/.exec(v) ?? /(\d+)()()/.exec(v) ?? [0, '0', '0', '0']).slice(1, 4).map((n) => Number(n) || 0);
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

export function installedVersion(root: string, pkg: string): string | null {
  if (!PACKAGE_NAME.test(pkg)) return null;
  try {
    const json = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', ...pkg.split('/'), 'package.json'), 'utf8')) as { version?: string };
    return json.version ?? null;
  } catch {
    return null;
  }
}

/** Looks up the newest version on the registry the project uses. Null when it cannot be reached. Remembered for six hours. */
const latestCache = new Map<string, { at: number; version: string | null }>();
const SIX_HOURS = 6 * 60 * 60 * 1000;

export async function latestVersion(root: string, pkg: string, run: Runner, now = Date.now()): Promise<string | null> {
  if (!PACKAGE_NAME.test(pkg)) return null;
  const key = `${path.resolve(root)}|${pkg}`;
  const hit = latestCache.get(key);
  if (hit && now - hit.at < SIX_HOURS) return hit.version;
  let version: string | null = null;
  try {
    // Run from the project folder, so the project's own registry settings and the developer's own sign-in apply.
    const res = await run('npm', ['view', pkg, 'version'], { cwd: root, onLog: () => undefined, signal: AbortSignal.timeout(15_000) });
    const m = res.code === 0 ? /(\d+\.\d+\.\d+\S*)/.exec(res.output.split('\n').reverse().join('\n')) : null;
    version = m ? m[1] : null;
  } catch {
    version = null;
  }
  latestCache.set(key, { at: now, version });
  return version;
}

export function clearLatestCache(): void {
  latestCache.clear();
}

export async function checkSkillUpdates(root: string, skills: SkillPack[], options: { online: boolean; run?: Runner }): Promise<SkillUpdate[]> {
  const out: SkillUpdate[] = [];
  for (const pack of skills) {
    const lib = pack.manifest.library;
    if (!lib) continue;
    const bundled = pack.manifest.bundled;
    const installed = installedVersion(root, lib.package);
    const latest = options.online && options.run ? await latestVersion(root, lib.package, options.run) : null;
    const known = lib.version;
    let status: UpdateStatus = 'current';
    let action: SkillUpdate['action'] = 'none';
    let message = `${pack.manifest.name} is up to date with ${installed ?? 'the project'}.`;

    if (!installed) {
      status = 'not-installed';
      message = `${lib.package} is not installed in this project yet.`;
    } else if (known && compareVersions(installed, known) > 0) {
      status = 'project-newer';
      action = bundled ? 'update-launchpad' : 'relearn';
      message = bundled
        ? `Your project has ${lib.package} ${installed}, but Launchpad's built-in knowledge is for ${known}. Pages may use controls Launchpad does not know yet. Update Launchpad when a newer version of its knowledge is released.`
        : `Your project has ${lib.package} ${installed}, but this skill was learned from ${known}. Learn it again to pick up what changed.`;
    } else if (known && compareVersions(installed, known) < 0) {
      status = 'project-older';
      message = `Your project has ${lib.package} ${installed}, older than the ${known} this skill knows. Pages may use newer features than your project has. Consider upgrading the package.`;
      action = 'upgrade-package';
    } else if (!known) {
      status = 'unknown';
      message = `This skill was taught from documents, so it has no version to compare. The project has ${installed}.`;
    }
    if (latest && installed && compareVersions(latest, installed) > 0) {
      // A newer version exists on the registry. That matters most when nothing else needs attention.
      if (status === 'current' || status === 'unknown') {
        status = 'update-available';
        action = 'upgrade-package';
        message = `${lib.package} ${latest} is available (the project has ${installed}). After you upgrade, ${bundled ? 'check Launchpad has newer knowledge' : 'learn the skill again'}.`;
      } else {
        message += ` ${latest} is also available on the registry.`;
      }
    }
    out.push({ id: pack.id, name: pack.manifest.name, package: lib.package, bundled, knownVersion: known, installedVersion: installed, latestVersion: latest, status, message, action });
  }
  return out;
}
