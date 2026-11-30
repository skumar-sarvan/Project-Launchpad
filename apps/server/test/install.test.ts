import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SKILL_DIR } from '../src/config.ts';
import { projectChecks } from '../src/check.ts';
import { inspectProject } from '../src/project.ts';
import { installPackages, type SetupEvent } from '../src/scaffold.ts';
import { SkillStore } from '../src/skills.ts';
import { copyAngularFixture, fakeRunner, makeProject, tempDir } from './helpers.ts';

const collect = async (run: (emit: (e: SetupEvent) => void) => Promise<void>) => {
  const events: SetupEvent[] = [];
  await run((e) => events.push(e));
  return events;
};

describe('installing a project\'s packages', () => {
  it('runs npm install in the project and says when it is done', async () => {
    const root = tempDir('lp-install-');
    copyAngularFixture(root);
    const runner = fakeRunner();
    const events = await collect((emit) => installPackages(root, { run: runner.run }, emit));
    assert.deepEqual(events.filter((e) => e.type === 'step').map((e) => (e as { id: string; state: string }).state), ['running', 'done']);
    assert.equal(events.at(-1)!.type, 'done');
    assert.equal(runner.calls[0].args[0], 'install');
    assert.equal(runner.calls[0].cwd, root);
  });

  it('explains a failure in plain words and offers to try again', async () => {
    const root = tempDir('lp-install-');
    copyAngularFixture(root);
    const runner = fakeRunner((call) => (call.args[0] === 'install' ? { code: 1, output: 'npm error code E401\nnpm error Unable to authenticate' } : null));
    const events = await collect((emit) => installPackages(root, { run: runner.run }, emit));
    const failed = events.at(-1) as Extract<SetupEvent, { type: 'failed' }>;
    assert.equal(failed.type, 'failed');
    assert.equal(failed.step, 'install');
    assert.equal(failed.canRetry, true);
    assert.equal(failed.needsLogin, true, 'a missing feed login is recognised, so the page offers to sign in');
  });

  it('refuses a folder that is not an Angular project', async () => {
    const root = tempDir('lp-install-');
    const events = await collect((emit) => installPackages(root, { run: fakeRunner().run }, emit));
    assert.equal(events.at(-1)!.type, 'failed');
  });
});

describe('the health check for packages', () => {
  const skills = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });

  it('offers to install when node_modules is missing', () => {
    const root = makeProject();
    const check = projectChecks(inspectProject(root), skills.forProject(root)).find((c) => c.id === 'installed')!;
    assert.equal(check.status, 'warn');
    assert.equal(check.action, 'install');
  });
});
