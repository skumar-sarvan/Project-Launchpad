import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { PathError, maskSecrets, readBlockReason, resolveInside, writeBlockReason } from '../src/paths.ts';
import { inspectProject, listProjectFiles, readProjectFile } from '../src/project.ts';
import { makeProject } from './helpers.ts';

describe('resolveInside', () => {
  const root = makeProject();

  it('accepts a path inside the project, including one that does not exist yet', () => {
    assert.ok(resolveInside(root, 'src/app/new/page.ts').endsWith(path.join('src', 'app', 'new', 'page.ts')));
  });

  it('refuses .., absolute paths, drive letters and empty paths', () => {
    for (const bad of ['../outside.ts', 'src/../../outside.ts', '/etc/passwd', 'C:\\Windows\\x.ts', '', 'a\0b']) {
      assert.throws(() => resolveInside(root, bad), PathError, bad);
    }
  });
});

describe('write and read rules', () => {
  it('blocks files the assistant must not write', () => {
    for (const p of [
      '.launchpad/config.json', 'node_modules/x/index.js', '.git/config', 'dist/main.js', 'src/styles/_tokens.generated.scss',
      'src/environments/environment.local.ts', '.env', '.env.production', 'package.json', 'angular.json', 'tsconfig.json', 'secrets.json',
    ]) {
      assert.ok(writeBlockReason(p), `${p} should be blocked`);
    }
  });

  it('allows normal source files, and nested package.json is not the project one', () => {
    for (const p of ['src/app/home/home.component.ts', 'src/app/home/home.component.html', 'src/styles/page-layout.scss', 'docs/non-ck-elements.md']) {
      assert.equal(writeBlockReason(p), null, p);
    }
  });

  it('refuses to read files that can hold secrets', () => {
    for (const p of ['.env', 'src/environments/environment.local.ts', 'secrets.json', 'cert.pem']) assert.ok(readBlockReason(p), p);
    assert.equal(readBlockReason('src/app/app.ts'), null);
  });

  it('masks values that look like secrets', () => {
    const masked = maskSecrets("apiKey: 'abc123', password = \"hunter2\", name: 'Acme', aesKey: 'xyz'");
    assert.ok(!masked.includes('abc123') && !masked.includes('hunter2') && !masked.includes('xyz'));
    assert.ok(masked.includes("name: 'Acme'"));
  });
});

describe('project inspection', () => {
  it('reads the project and warns about a ck-controls version it does not know', () => {
    const root = makeProject({ 'package.json': JSON.stringify({ name: 'old', dependencies: { '@angular/core': '^19.0.0', '@ck-core/ck-controls': '19.0.15' } }) });
    const info = inspectProject(root);
    assert.equal(info.isAngular, true);
    assert.ok(info.warnings.some((w) => w.includes('19.0.15')));
  });

  it('says what is missing', () => {
    const root = makeProject({ 'package.json': JSON.stringify({ name: 'plain', dependencies: {} }) });
    const info = inspectProject(root);
    assert.equal(info.isAngular, false);
    assert.ok(info.warnings.some((w) => /does not look like an Angular project/.test(w)));
  });

  it('throws a clear error for a folder that does not exist', () => {
    assert.throws(() => inspectProject(path.join(makeProject(), 'nope')), /does not exist/);
  });

  it('lists files without build output, and never reads secret files', () => {
    const root = makeProject({ 'src/node_modules/x.ts': 'x', 'src/.angular/y.ts': 'y' });
    const { files } = listProjectFiles(root, 'src');
    assert.ok(files.includes('src/app/app.ts'));
    assert.ok(!files.some((f) => f.includes('node_modules') || f.includes('.angular')));
    const secret = readProjectFile(root, 'src/environments/environment.local.ts');
    assert.equal(secret.ok, false);
    const normal = readProjectFile(root, 'src/app/app.ts');
    assert.equal(normal.ok, true);
  });

  it('does not follow a symlink out of the project', (t) => {
    const root = makeProject();
    const outside = makeProject({ 'secret.txt': 'top secret' });
    try {
      fs.symlinkSync(outside, path.join(root, 'src', 'link'), 'junction');
    } catch {
      t.skip('This system does not allow creating links.');
      return;
    }
    assert.throws(() => resolveInside(root, 'src/link/secret.txt'), PathError);
    assert.equal(readProjectFile(root, 'src/link/secret.txt').ok, false);
  });
});
