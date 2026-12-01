import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PathError, resolveInside, toPosix, writeBlockReason } from './paths.ts';

export interface HistoryFile {
  path: string;
  action: 'create' | 'update';
  /** Hash of what Launchpad wrote, so undo can tell if the developer has changed the file since. */
  writtenHash: string;
}

export interface HistoryEntry {
  id: string;
  time: string;
  request: string;
  summary: string;
  files: HistoryFile[];
  undoneAt?: string;
}

export interface ApplyResult {
  id: string;
  written: string[];
  skipped: { path: string; reason: string }[];
}

export interface UndoResult {
  id: string;
  summary?: string;
  restored: string[];
  deleted: string[];
  skipped: { path: string; reason: string }[];
}

export interface RedoResult {
  id: string;
  summary: string;
  written: string[];
  skipped: { path: string; reason: string }[];
}

/** A change cannot be undone or redone as asked. The message says why, in plain words. */
export class HistoryError extends Error {}

/** Change ids are made by Launchpad (a time and six hex digits). Anything else is refused before it is used in a path. */
export const HISTORY_ID = /^[0-9A-Za-z-]{10,60}$/;

/** Hashes the bytes, so a text file and a picture are checked the same way. Text hashes the same as before. */
const hash = (data: string | Buffer) => crypto.createHash('sha256').update(data).digest('hex');

/** Launchpad's own folder inside a project. It is git-ignored, and deleting it removes every trace. */
export function lpDir(root: string): string {
  const dir = path.join(root, '.launchpad');
  fs.mkdirSync(dir, { recursive: true });
  const ignore = path.join(dir, '.gitignore');
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '*\n');
  return dir;
}

/**
 * Writes approved files. Before each write the old file is copied to .launchpad/backups, and the change is
 * recorded in .launchpad/history. Content comes from the server's own copy of the proposal, never from the browser.
 */
export function applyFiles(
  root: string,
  files: { path: string; content: string; /** "base64" for a picture. Text by default. */ encoding?: 'utf8' | 'base64' }[],
  meta: { request: string; summary: string },
): ApplyResult {
  const dir = lpDir(root);
  // Each change is strictly later than the one before it, even within the same millisecond, so the order is always clear.
  const latest = listHistory(root)[0]?.time;
  const stamp = new Date(Math.max(Date.now(), latest ? Date.parse(latest) + 1 : 0)).toISOString();
  const id = stamp.replace(/[:.]/g, '-') + '-' + crypto.randomBytes(3).toString('hex');
  const written: HistoryFile[] = [];
  const skipped: ApplyResult['skipped'] = [];

  for (const f of files) {
    const rel = toPosix(f.path);
    const blocked = writeBlockReason(rel);
    if (blocked) {
      skipped.push({ path: rel, reason: blocked });
      continue;
    }
    let abs: string;
    try {
      abs = resolveInside(root, rel);
    } catch (e) {
      skipped.push({ path: rel, reason: e instanceof PathError ? e.message : 'Invalid path.' });
      continue;
    }
    if (fs.existsSync(abs) && !fs.statSync(abs).isFile()) {
      skipped.push({ path: rel, reason: 'A folder with this name exists.' });
      continue;
    }
    const existed = fs.existsSync(abs);
    if (existed) {
      const backup = path.join(dir, 'backups', id, rel);
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(abs, backup);
    }
    const data = f.encoding === 'base64' ? Buffer.from(f.content, 'base64') : Buffer.from(f.content, 'utf8');
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, data);
    // Kept so the change can be put back (redo) after it has been undone.
    const kept = path.join(dir, 'applied', id, rel);
    fs.mkdirSync(path.dirname(kept), { recursive: true });
    fs.writeFileSync(kept, data);
    written.push({ path: rel, action: existed ? 'update' : 'create', writtenHash: hash(data) });
  }

  if (written.length) {
    const entry: HistoryEntry = { id, time: stamp, request: meta.request, summary: meta.summary, files: written };
    fs.mkdirSync(path.join(dir, 'history'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'history', `${id}.json`), JSON.stringify(entry, null, 2));
  }
  return { id, written: written.map((w) => w.path), skipped };
}

export function listHistory(root: string): HistoryEntry[] {
  const dir = path.join(root, '.launchpad', 'history');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as HistoryEntry)
    .sort((a, b) => b.time.localeCompare(a.time));
}

const entryFile = (root: string, id: string) => path.join(root, '.launchpad', 'history', `${id}.json`);

function writeEntry(root: string, entry: HistoryEntry): void {
  fs.writeFileSync(entryFile(root, entry.id), JSON.stringify(entry, null, 2));
}

/**
 * Undoes a change: puts old files back and removes files Launchpad created. With no id it is the most recent change
 * that has not been undone. With an id it is that change, as long as no newer change touched the same files
 * (the newer one has to be undone first, so no work is lost). A file the developer has edited since is left alone and reported.
 */
export function undoChange(root: string, id?: string): UndoResult | null {
  if (id !== undefined && !HISTORY_ID.test(id)) throw new HistoryError('That change was not found.');
  const all = listHistory(root);
  const entry = id === undefined ? all.find((e) => !e.undoneAt) : all.find((e) => e.id === id);
  if (!entry) {
    if (id === undefined) return null;
    throw new HistoryError('That change was not found.');
  }
  if (entry.undoneAt) throw new HistoryError('That change has already been undone.');
  const mine = new Set(entry.files.map((f) => f.path));
  const newer = all.find((e) => !e.undoneAt && e.time > entry.time && e.files.some((f) => mine.has(f.path)));
  if (newer) throw new HistoryError(`A newer change ("${newer.summary}") touched the same files. Undo that one first.`);

  const dir = lpDir(root);
  const result: UndoResult = { id: entry.id, summary: entry.summary, restored: [], deleted: [], skipped: [] };
  for (const f of entry.files) {
    const abs = resolveInside(root, f.path);
    const current = fs.existsSync(abs) ? fs.readFileSync(abs) : null;
    if (current !== null && hash(current) !== f.writtenHash) {
      result.skipped.push({ path: f.path, reason: 'Changed since Launchpad wrote it, so it was left as it is.' });
      continue;
    }
    if (f.action === 'create') {
      if (current !== null) {
        fs.rmSync(abs);
        result.deleted.push(f.path);
      }
    } else {
      const backup = path.join(dir, 'backups', entry.id, f.path);
      if (!fs.existsSync(backup)) {
        result.skipped.push({ path: f.path, reason: 'The backup is missing.' });
        continue;
      }
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.copyFileSync(backup, abs);
      result.restored.push(f.path);
    }
  }
  writeEntry(root, { ...entry, undoneAt: new Date().toISOString() });
  return result;
}

/** Undoes the most recent change that has not been undone. */
export function undoLast(root: string): UndoResult | null {
  return undoChange(root);
}

/**
 * Puts an undone change back. With no id it is the change undone most recently. It is all or nothing: every file must be
 * exactly as the undo left it (so nothing the developer did since is overwritten), otherwise nothing is written.
 */
export function redoChange(root: string, id?: string): RedoResult | null {
  if (id !== undefined && !HISTORY_ID.test(id)) throw new HistoryError('That change was not found.');
  const all = listHistory(root);
  const entry = id === undefined ? all.filter((e) => e.undoneAt).sort((a, b) => b.undoneAt!.localeCompare(a.undoneAt!))[0] : all.find((e) => e.id === id);
  if (!entry) {
    if (id === undefined) return null;
    throw new HistoryError('That change was not found.');
  }
  if (!entry.undoneAt) throw new HistoryError('That change is already in place.');

  const dir = lpDir(root);
  const plan: { rel: string; abs: string; content: Buffer }[] = [];
  const skipped: RedoResult['skipped'] = [];
  for (const f of entry.files) {
    const abs = resolveInside(root, f.path);
    const blocked = writeBlockReason(f.path);
    const kept = path.join(dir, 'applied', entry.id, f.path);
    if (blocked) {
      skipped.push({ path: f.path, reason: blocked });
      continue;
    }
    if (!fs.existsSync(kept)) {
      skipped.push({ path: f.path, reason: 'This change was made before Launchpad kept a copy, so it cannot be redone.' });
      continue;
    }
    const current = fs.existsSync(abs) ? fs.readFileSync(abs) : null;
    let same: boolean;
    if (f.action === 'create') {
      same = current === null; // the undo removed it
    } else {
      const backup = path.join(dir, 'backups', entry.id, f.path);
      same = current !== null && fs.existsSync(backup) && hash(current) === hash(fs.readFileSync(backup)); // the undo put the old file back
    }
    if (same) plan.push({ rel: f.path, abs, content: fs.readFileSync(kept) });
    else skipped.push({ path: f.path, reason: 'This file is not as the undo left it, so nothing was redone.' });
  }
  if (skipped.length) return { id: entry.id, summary: entry.summary, written: [], skipped };
  for (const p of plan) {
    fs.mkdirSync(path.dirname(p.abs), { recursive: true });
    fs.writeFileSync(p.abs, p.content);
  }
  const { undoneAt: _undone, ...rest } = entry;
  writeEntry(root, rest);
  return { id: entry.id, summary: entry.summary, written: plan.map((p) => p.rel), skipped: [] };
}
