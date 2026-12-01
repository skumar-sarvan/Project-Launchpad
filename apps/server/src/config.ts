import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION = '0.7.0';

/**
 * Goes up whenever the server's routes change in a way the screens depend on. The page checks it,
 * so a page that is newer than the running server says "restart Launchpad" instead of showing a confusing error.
 * Keep in step with EXPECTED_API_LEVEL in apps/ui/src/app/workspace.ts.
 */
export const API_LEVEL = 9;

const here = path.dirname(fileURLToPath(import.meta.url));

/** The Launchpad repo root (apps/server/src -> repo root). */
export const REPO_ROOT = path.resolve(here, '..', '..', '..');
/** The skill the assistant is built from: instructions, playbooks, the CK wiki, templates. */
export const SKILL_DIR = path.join(REPO_ROOT, 'skill', 'ck-page-builder');
/** Built-in skills besides CoreKit. */
export const AUTH_SKILL_DIR = path.join(REPO_ROOT, 'skill', 'ck-auth');
/** The built Angular UIs. The new one (apps/ui/projects/web) is served when it has been built. Set LAUNCHPAD_UI=classic for the old one. */
const WEB_DIST = path.join(REPO_ROOT, 'apps', 'ui', 'dist', 'web', 'browser');
const CLASSIC_DIST = path.join(REPO_ROOT, 'apps', 'ui', 'dist', 'ui', 'browser');
export const UI_DIST = process.env['LAUNCHPAD_UI'] !== 'classic' && fs.existsSync(path.join(WEB_DIST, 'index.html')) ? WEB_DIST : CLASSIC_DIST;
/** Per-developer settings, outside any project. */
export const USER_DIR = path.join(os.homedir(), '.launchpad');

export const HOST = '127.0.0.1';
export const PORT = Number(process.env['LAUNCHPAD_PORT'] ?? 4700);

/** Claude Opus 5.5: the default model, a setting the developer can change. */
export const DEFAULT_MODEL = 'claude-opus-5-5';
/** Output room for a page with several files. Streaming keeps this safe from timeouts. */
export const MAX_OUTPUT_TOKENS = 64000;
