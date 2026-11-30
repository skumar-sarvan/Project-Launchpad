import fs from 'node:fs';
import path from 'node:path';
import type { ProjectInfo } from './project.ts';
import type { SkillPack } from './skills.ts';

export type CheckStatus = 'ok' | 'warn' | 'todo' | 'fail' | 'info';

export interface CheckItem {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
  /** A button the screen can offer next to this item. */
  action: 'repair' | 'setup-ck' | 'teach' | 'install' | null;
}

/** "1MB", "500kB" as kilobytes. */
function sizeInKb(size: unknown): number | null {
  const m = /^(\d+(?:\.\d+)?)\s*(kb|mb|b)?$/i.exec(String(size ?? '').trim());
  if (!m) return null;
  const n = Number.parseFloat(m[1]);
  const unit = (m[2] ?? 'b').toLowerCase();
  return unit === 'mb' ? n * 1024 : unit === 'kb' ? n : n / 1024;
}

/** The smallest "stop the build" size limit for the main bundle, in kilobytes, or null if there is none. */
function initialBudgetKb(root: string): number | null {
  try {
    const json = JSON.parse(fs.readFileSync(path.join(root, 'angular.json'), 'utf8'));
    const limits: number[] = [];
    for (const project of Object.values<any>(json.projects ?? {})) {
      for (const config of Object.values<any>(project?.architect?.build?.configurations ?? {})) {
        for (const b of config?.budgets ?? []) {
          const kb = b?.type === 'initial' ? sizeInKb(b.maximumError) : null;
          if (kb !== null) limits.push(kb);
        }
      }
    }
    return limits.length ? Math.min(...limits) : null;
  } catch {
    return null;
  }
}

/**
 * The health check of an existing project, in plain words. Each line says what was found and, where Launchpad can
 * help, which button to offer. Nothing here changes the project.
 */
export function projectChecks(info: ProjectInfo, skills: SkillPack[]): CheckItem[] {
  const out: CheckItem[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string, action: CheckItem['action'] = null) =>
    out.push({ id, label, status, detail, action });

  if (info.isAngular) add('angular', 'Angular', 'ok', `Version ${info.angularVersion?.replace(/^[^\d]*/, '') ?? 'unknown'}`);
  else add('angular', 'Angular', 'fail', 'No Angular found in this folder.');

  if (fs.existsSync(path.join(info.root, 'node_modules'))) add('installed', 'Packages installed', 'ok', 'node_modules is there.');
  else add('installed', 'Packages installed', 'warn', 'node_modules is missing, so the project cannot be built or previewed yet.', 'install');

  const libs = skills.filter((s) => !s.manifest.house);
  if (libs.length) add('library', 'UI library', 'ok', `Launchpad knows ${libs.map((s) => s.manifest.name).join(', ')} and will build pages with ${libs.length > 1 ? 'them' : 'it'}.`);
  else add('library', 'UI library', 'todo', 'This project uses no library Launchpad knows. Add CoreKit, or teach Launchpad the library you use.', info.isAngular ? 'setup-ck' : null);

  if (skills.some((s) => s.id === 'corekit')) {
    const installed = info.ckControlsInstalled ?? info.ckControlsDeclared?.replace(/^[\^~]/, '') ?? null;
    if (installed && !installed.startsWith('22.3.')) add('ck-version', 'CoreKit version', 'warn', `Version ${installed}. Launchpad's knowledge is for 22.3.x, so some controls may not match.`);
    else add('ck-version', 'CoreKit version', 'ok', installed ? `Version ${installed}.` : 'Version not known yet.');

    if (info.ckConfigured) add('ck-setup', 'CoreKit set up in the app', 'ok', 'CkControlsModule.forRoot is in the app configuration.');
    else add('ck-setup', 'CoreKit set up in the app', 'warn', 'CkControlsModule.forRoot was not found. "Fix the project" adds it.', 'repair');

    if (info.hasToasts) add('toasts', 'Toast messages', 'ok', '<ck-toasts> is in a page.');
    else add('toasts', 'Toast messages', 'warn', 'Add <ck-toasts></ck-toasts> once to the main page so messages can show.');

    const limit = initialBudgetKb(info.root);
    if (limit !== null && limit < 2048) add('budget', 'Build size limit', 'warn', "Angular's default limit (1 MB) is smaller than the CoreKit controls, so a production build can stop. \"Fix the project\" raises it.", 'repair');
    else add('budget', 'Build size limit', 'ok', limit === null ? 'No size limit is set.' : 'The limit leaves room for the CoreKit controls.');
  }

  add('git', 'Version control', fs.existsSync(path.join(info.root, '.git')) ? 'ok' : 'info', fs.existsSync(path.join(info.root, '.git')) ? 'A git repository. You can review Launchpad\'s changes in git as well.' : 'No git repository. Every change is still backed up and can be undone from Launchpad.');

  if (fs.existsSync(path.join(info.root, 'docs', 'PROJECT-PLAN.md'))) add('plan', 'Project plan', 'info', 'docs/PROJECT-PLAN.md describes what this project is for. The assistant reads it.');
  return out;
}
