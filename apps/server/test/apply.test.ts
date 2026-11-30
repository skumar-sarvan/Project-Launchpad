import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { applyFiles, HistoryError, listHistory, redoChange, undoChange, undoLast } from '../src/apply.ts';
import { makeProject } from './helpers.ts';

const read = (root: string, rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
const meta = { request: 'make a page', summary: 'A page' };

describe('apply and undo', () => {
  it('creates new files, backs up changed ones, and records history', () => {
    const root = makeProject({ 'src/app/old.ts': 'old' });
    const result = applyFiles(root, [{ path: 'src/app/new/new.ts', content: 'new' }, { path: 'src/app/old.ts', content: 'changed' }], meta);
    assert.deepEqual(result.written.sort(), ['src/app/new/new.ts', 'src/app/old.ts']);
    assert.equal(read(root, 'src/app/old.ts'), 'changed');
    assert.equal(read(root, `.launchpad/backups/${result.id}/src/app/old.ts`), 'old');
    assert.equal(listHistory(root).length, 1);
    assert.match(read(root, '.launchpad/.gitignore'), /\*/); // Launchpad's folder is git-ignored
  });

  it('refuses protected paths and paths outside the project, but still writes the rest', () => {
    const root = makeProject();
    const result = applyFiles(
      root,
      [
        { path: 'package.json', content: '{}' },
        { path: '../escape.ts', content: 'x' },
        { path: 'src/app/ok.ts', content: 'ok' },
      ],
      meta,
    );
    assert.deepEqual(result.written, ['src/app/ok.ts']);
    assert.equal(result.skipped.length, 2);
    assert.ok(!fs.existsSync(path.join(root, '..', 'escape.ts')));
    assert.ok(read(root, 'package.json').includes('@angular/core')); // untouched
  });

  it('undo puts back old files and removes created ones', () => {
    const root = makeProject({ 'src/app/old.ts': 'old' });
    applyFiles(root, [{ path: 'src/app/new.ts', content: 'new' }, { path: 'src/app/old.ts', content: 'changed' }], meta);
    const undone = undoLast(root)!;
    assert.deepEqual(undone.restored, ['src/app/old.ts']);
    assert.deepEqual(undone.deleted, ['src/app/new.ts']);
    assert.equal(read(root, 'src/app/old.ts'), 'old');
    assert.ok(!fs.existsSync(path.join(root, 'src/app/new.ts')));
    assert.equal(undoLast(root), null); // nothing left to undo
  });

  it('undo steps back one change at a time', () => {
    const root = makeProject({ 'src/app/a.ts': 'v0' });
    applyFiles(root, [{ path: 'src/app/a.ts', content: 'v1' }], meta);
    applyFiles(root, [{ path: 'src/app/a.ts', content: 'v2' }], meta);
    undoLast(root);
    assert.equal(read(root, 'src/app/a.ts'), 'v1');
    undoLast(root);
    assert.equal(read(root, 'src/app/a.ts'), 'v0');
  });

  it('undo leaves a file alone if the developer has edited it since', () => {
    const root = makeProject({ 'src/app/a.ts': 'v0' });
    applyFiles(root, [{ path: 'src/app/a.ts', content: 'v1' }], meta);
    fs.writeFileSync(path.join(root, 'src/app/a.ts'), 'my own edit');
    const undone = undoLast(root)!;
    assert.equal(undone.restored.length, 0);
    assert.equal(undone.skipped.length, 1);
    assert.equal(read(root, 'src/app/a.ts'), 'my own edit');
  });

  it('writes nothing and records nothing when every file is refused', () => {
    const root = makeProject();
    const result = applyFiles(root, [{ path: 'package.json', content: '{}' }], meta);
    assert.equal(result.written.length, 0);
    assert.equal(listHistory(root).length, 0);
  });
});

describe('undoing and redoing one change', () => {
  const ok = (root: string, rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

  it('undoes a named change when nothing newer touched the same files', () => {
    const root = makeProject({ 'src/app/a.ts': 'a0', 'src/app/b.ts': 'b0' });
    const first = applyFiles(root, [{ path: 'src/app/a.ts', content: 'a1' }], meta);
    applyFiles(root, [{ path: 'src/app/b.ts', content: 'b1' }], meta);
    const undone = undoChange(root, first.id)!;
    assert.deepEqual(undone.restored, ['src/app/a.ts']);
    assert.equal(ok(root, 'src/app/a.ts'), 'a0');
    assert.equal(ok(root, 'src/app/b.ts'), 'b1', 'the other change stays');
  });

  it('asks for the newer change to be undone first when they touch the same file', () => {
    const root = makeProject({ 'src/app/a.ts': 'v0' });
    const first = applyFiles(root, [{ path: 'src/app/a.ts', content: 'v1' }], { request: 'r', summary: 'First' });
    applyFiles(root, [{ path: 'src/app/a.ts', content: 'v2' }], { request: 'r', summary: 'Second' });
    assert.throws(() => undoChange(root, first.id), /"Second".*Undo that one first/);
    assert.equal(ok(root, 'src/app/a.ts'), 'v2');
  });

  it('refuses an id that is not one of its own, and a change already undone', () => {
    const root = makeProject({ 'src/app/a.ts': 'v0' });
    const r = applyFiles(root, [{ path: 'src/app/a.ts', content: 'v1' }], meta);
    assert.throws(() => undoChange(root, '../../etc/passwd'), HistoryError);
    assert.throws(() => undoChange(root, 'nope-nope-nope'), /not found/);
    undoChange(root, r.id);
    assert.throws(() => undoChange(root, r.id), /already been undone/);
  });

  it('puts an undone change back, including a file it created', () => {
    const root = makeProject({ 'src/app/old.ts': 'old' });
    const r = applyFiles(root, [{ path: 'src/app/new.ts', content: 'new' }, { path: 'src/app/old.ts', content: 'changed' }], meta);
    undoChange(root, r.id);
    assert.ok(!fs.existsSync(path.join(root, 'src/app/new.ts')));
    const redone = redoChange(root)!;
    assert.deepEqual(redone.written.sort(), ['src/app/new.ts', 'src/app/old.ts']);
    assert.equal(ok(root, 'src/app/old.ts'), 'changed');
    assert.equal(ok(root, 'src/app/new.ts'), 'new');
    assert.ok(!listHistory(root)[0].undoneAt, 'it counts as in place again');
    undoChange(root, r.id); // and it can be undone again
    assert.equal(ok(root, 'src/app/old.ts'), 'old');
  });

  it('writes nothing when a file is not as the undo left it', () => {
    const root = makeProject({ 'src/app/a.ts': 'v0', 'src/app/b.ts': 'b0' });
    const r = applyFiles(root, [{ path: 'src/app/a.ts', content: 'v1' }, { path: 'src/app/b.ts', content: 'b1' }], meta);
    undoChange(root, r.id);
    fs.writeFileSync(path.join(root, 'src/app/b.ts'), 'my own work');
    const redone = redoChange(root, r.id)!;
    assert.deepEqual(redone.written, []);
    assert.equal(redone.skipped.length, 1);
    assert.equal(ok(root, 'src/app/a.ts'), 'v0', 'the other file was not touched either');
    assert.equal(ok(root, 'src/app/b.ts'), 'my own work');
  });

  it('says there is nothing to redo, and refuses to redo a change that is in place', () => {
    const root = makeProject({ 'src/app/a.ts': 'v0' });
    assert.equal(redoChange(root), null);
    const r = applyFiles(root, [{ path: 'src/app/a.ts', content: 'v1' }], meta);
    assert.throws(() => redoChange(root, r.id), /already in place/);
  });
});
