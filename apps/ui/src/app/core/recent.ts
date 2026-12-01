const KEY = 'launchpad.recentProjects';
const MAX = 6;

const BACKSLASH = String.fromCharCode(92);

/** Index of the last slash of either kind, or -1. */
function lastSlash(path: string): number {
  return Math.max(path.lastIndexOf(BACKSLASH), path.lastIndexOf('/'));
}

function trimEnd(path: string): string {
  return path.replace(/[\\/]+$/, '');
}

/** Puts a folder at the front of the recent list, without repeats (Windows paths ignore case). */
export function addRecent(list: string[], path: string, max = MAX): string[] {
  const norm = (p: string) => trimEnd(p).toLowerCase();
  return [path, ...list.filter((p) => norm(p) !== norm(path))].slice(0, max);
}

/** The folder that holds this one, for either kind of slash. Used to open the picker beside the last project. */
export function parentOf(path: string): string {
  const trimmed = trimEnd(path);
  const cut = lastSlash(trimmed);
  if (cut < 0) return path;
  const parent = trimmed.slice(0, cut);
  return /^[a-zA-Z]:$/.test(parent) ? parent + BACKSLASH : parent || '/';
}

/** The last part of a path, for showing a short name. */
export function folderName(path: string): string {
  const trimmed = trimEnd(path);
  return trimmed.slice(lastSlash(trimmed) + 1) || path;
}

export function loadRecents(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((p): p is string => typeof p === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function saveRecents(list: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* remembering folders is a convenience only */
  }
}
