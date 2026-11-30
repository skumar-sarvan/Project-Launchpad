import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { SKILL_DIR } from '../src/config.ts';
import { type CheckItem, projectChecks } from '../src/check.ts';
import { inspectProject } from '../src/project.ts';
import { SkillStore } from '../src/skills.ts';
import { acmeSkillFiles, copyAngularFixture, makeAcmeProject, makeProject, tempDir } from './helpers.ts';

const store = () => new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });
const by = (items: CheckItem[], id: string) => items.find((c) => c.id === id)!;

function inspect(root: string, s: SkillStore) {
  const info = inspectProject(root, s.detectNames());
  return projectChecks(info, s.forProject(root));
}

describe('the health check of an existing project', () => {
  it('says what is in order for a CoreKit project that has everything', () => {
    const root = makeProject({ 'src/app/app.config.ts': 'CkControlsModule.forRoot({})', 'src/app/app.html': '<ck-toasts></ck-toasts>' });
    fs.mkdirSync(path.join(root, 'node_modules'), { recursive: true });
    const checks = inspect(root, store());
    assert.equal(by(checks, 'angular').status, 'ok');
    assert.equal(by(checks, 'installed').status, 'ok');
    assert.equal(by(checks, 'library').status, 'ok');
    assert.match(by(checks, 'library').detail, /CoreKit controls/);
    assert.equal(by(checks, 'ck-setup').status, 'ok');
    assert.equal(by(checks, 'toasts').status, 'ok');
  });

  it('offers a fix for the CoreKit set-up and the size limit when they are missing', () => {
    const root = tempDir();
    copyAngularFixture(root);
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    pkg.dependencies['@ck-core/ck-controls'] = '~22.3.3';
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg));
    const checks = inspect(root, store());
    assert.deepEqual([by(checks, 'ck-setup').status, by(checks, 'ck-setup').action], ['warn', 'repair']);
    assert.deepEqual([by(checks, 'budget').status, by(checks, 'budget').action], ['warn', 'repair']);
    assert.match(by(checks, 'budget').detail, /1 MB/);
    assert.equal(by(checks, 'toasts').status, 'warn');
  });

  it('says a project with no known library needs one, and offers CoreKit', () => {
    const root = makeAcmeProject();
    const checks = inspect(root, store());
    assert.deepEqual([by(checks, 'library').status, by(checks, 'library').action], ['todo', 'setup-ck']);
    assert.equal(checks.some((c) => c.id.startsWith('ck-')), false, 'CoreKit checks are not shown for a project that does not use it');
  });

  it('knows a taught library and shows no CoreKit checks for it', () => {
    const s = store();
    s.saveLearned(acmeSkillFiles());
    const checks = inspect(makeAcmeProject(), s);
    assert.equal(by(checks, 'library').status, 'ok');
    assert.match(by(checks, 'library').detail, /Acme UI/);
    assert.equal(checks.some((c) => c.id === 'ck-setup'), false);
  });

  it('warns about a CoreKit version Launchpad does not know, and about missing packages', () => {
    const root = makeProject({ 'package.json': JSON.stringify({ name: 'old', dependencies: { '@angular/core': '^19.0.0', '@ck-core/ck-controls': '19.0.15' } }) });
    const checks = inspect(root, store());
    assert.equal(by(checks, 'ck-version').status, 'warn');
    assert.match(by(checks, 'ck-version').detail, /19\.0\.15/);
    assert.equal(by(checks, 'installed').status, 'warn');
  });

  it('mentions git and the project plan when they exist', () => {
    const root = makeProject();
    fs.mkdirSync(path.join(root, '.git'));
    fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(root, 'docs', 'PROJECT-PLAN.md'), '# Plan');
    const checks = inspect(root, store());
    assert.equal(by(checks, 'git').status, 'ok');
    assert.equal(by(checks, 'plan').status, 'info');
  });
});
