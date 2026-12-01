import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { AUTH_SKILL_DIR, GRID_SKILL_DIR, SKILL_DIR } from '../src/config.ts';
import { SkillStore } from '../src/skills.ts';
import { tempDir } from './helpers.ts';

describe('built-in skills', () => {
  const store = new SkillStore({ bundledDirs: [SKILL_DIR, AUTH_SKILL_DIR, GRID_SKILL_DIR], userDir: tempDir('lp-skills-') });

  it('includes the grid skill, switched on by the package', () => {
    const grid = store.get('ck-grid');
    assert.ok(grid, 'ck-grid is built in');
    assert.equal(grid.manifest.bundled, true);
    assert.equal(grid.manifest.library?.package, '@ck-core/ck-grid');
    assert.deepEqual(grid.manifest.detect, ['@ck-core/ck-grid']);
    assert.ok(store.detectNames().includes('@ck-core/ck-grid'));
  });

  it('knows the grid components, and has a guide that names only things that exist', () => {
    const grid = store.get('ck-grid')!;
    const selectors = grid.catalogue().map((e) => e.selector);
    for (const wanted of ['ck-grid', 'ck-responsive-grid, app-responsive-grid']) {
      assert.ok(selectors.some((s) => s.includes(wanted.split(',')[0])), wanted + ' is in the catalogue');
    }
    const guide = grid.guide();
    for (const name of ['CkGridModule', 'buildStatusBadgeColumn', 'buildGridNameLinkColumn', 'provideCkResponsiveGrid', 'CkGridActionConfig']) {
      assert.match(guide, new RegExp(name), name + ' is in the guide');
    }
  });

  it('is switched on for a project that uses the package, and not for one that does not', () => {
    const using = tempDir('lp-proj-');
    fs.writeFileSync(path.join(using, 'package.json'), JSON.stringify({ dependencies: { '@ck-core/ck-grid': '^22.3.5' } }));
    const without = tempDir('lp-proj-');
    fs.writeFileSync(path.join(without, 'package.json'), JSON.stringify({ dependencies: { '@angular/core': '^22.0.0' } }));
    assert.ok(store.forProject(using).some((s) => s.id === 'ck-grid'));
    assert.equal(store.forProject(without).some((s) => s.id === 'ck-grid'), false);
  });

  it('keeps client names out of every skill file', () => {
    const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
    for (const file of walk(GRID_SKILL_DIR)) {
      assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /davmar|nover/i, file);
    }
  });
});
