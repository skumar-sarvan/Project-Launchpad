import fs from 'node:fs';
import path from 'node:path';

export class PathError extends Error {}

/**
 * Turns a project-relative path into an absolute one, and refuses anything that leaves the project.
 * The check is on the real path (symlinks followed) of the deepest part that already exists.
 */
export function resolveInside(root: string, relative: string): string {
  if (!relative || relative.includes('\0')) {
    throw new PathError('Empty or invalid path.');
  }
  if (path.isAbsolute(relative) || /^[a-zA-Z]:/.test(relative)) {
    throw new PathError(`"${relative}" is an absolute path. Use a path inside the project.`);
  }
  const rootReal = fs.realpathSync(root);
  const target = path.resolve(rootReal, relative);
  if (!isInside(rootReal, target)) {
    throw new PathError(`"${relative}" is outside the project.`);
  }
  // Follow symlinks on the part that exists, so a link inside the project cannot point out of it.
  let probe = target;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) {
      break;
    }
    probe = parent;
  }
  if (!isInside(rootReal, fs.realpathSync(probe))) {
    throw new PathError(`"${relative}" resolves outside the project.`);
  }
  return target;
}

function isInside(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
}

/** Always forward slashes, no leading "./", so paths compare and display the same on every system. */
export function toPosix(relative: string): string {
  return relative.replace(/\\/g, '/').replace(/^\.\//, '');
}

/**
 * Files the assistant may not write. The reason is shown to the assistant and the developer.
 * Returns null when the path is fine.
 */
export function writeBlockReason(relative: string): string | null {
  const p = toPosix(relative);
  const segments = p.split('/');
  const name = segments[segments.length - 1];

  if (segments.includes('.launchpad')) return 'Launchpad keeps its own files in .launchpad. They are not editable.';
  if (segments.includes('node_modules')) return 'node_modules is installed packages.';
  if (segments.includes('.git')) return '.git is the repository.';
  if (segments.includes('.angular') || segments[0] === 'dist') return 'This is build output.';
  if (/\.generated\./.test(name)) return 'Generated files (*.generated.*) are written by Launchpad theming and are never edited by hand.';
  if (/^\.env(\.|$)/.test(name) || /environment\.local\./.test(name) || /secrets?\.json$/i.test(name)) {
    return 'This file can hold secrets. Edit it by hand.';
  }
  if (['package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml'].includes(name) && segments.length === 1) {
    return 'Dependencies are changed by the developer, not by the assistant. Say which package is needed instead.';
  }
  if (['angular.json', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.spec.json'].includes(name) && segments.length === 1) {
    return 'Project configuration is changed by the developer, not by the assistant. Explain the change needed instead.';
  }
  return null;
}

/** Files the assistant may not read, because they can hold secrets. */
export function readBlockReason(relative: string): string | null {
  const p = toPosix(relative);
  const segments = p.split('/');
  const name = segments[segments.length - 1];
  if (segments.includes('node_modules') || segments.includes('.git') || segments.includes('.launchpad')) {
    return 'Not available to the assistant.';
  }
  if (/^\.env(\.|$)/.test(name) || /environment\.local\./.test(name) || /secrets?\.json$/i.test(name) || /\.(pem|key|pfx)$/i.test(name)) {
    return 'This file can hold secrets, so it is not shared with the assistant.';
  }
  return null;
}

/**
 * Hides values that look like secrets before any file is shown to the assistant.
 * Environment files hold API keys and tenant details in this company's projects.
 */
export function maskSecrets(text: string): string {
  return text.replace(
    /((?:api[-_]?key|secret|token|password|passwd|aes|iv|client[-_]?secret|private[-_]?key|authorization)\w*['"]?\s*[:=]\s*)(['"`])(.*?)\2/gi,
    (_m, head: string, quote: string) => `${head}${quote}***masked***${quote}`,
  );
}
