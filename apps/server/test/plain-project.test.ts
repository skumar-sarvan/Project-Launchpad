import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createProject, type SetupEvent } from '../src/scaffold.ts';
import { fakeRunner, tempDir } from './helpers.ts';

describe('a new project with no UI library', () => {
  it('starts from a clean page outlet, not Angular\'s sample page, and has no CoreKit set up', async () => {
    const base = tempDir('lp-plain-');
    const fake = fakeRunner();
    const events: SetupEvent[] = [];
    await createProject({ path: base, name: 'plain-app', angularVersion: '22.3', subfolder: true, library: { kind: 'none' } }, { run: fake.run }, (e) => events.push(e));
    const root = path.join(base, 'plain-app');
    const done = events.at(-1) as Extract<SetupEvent, { type: 'done' }>;
    assert.equal(done.type, 'done');
    assert.ok(done.notes.some((n) => /Replaced the sample page/.test(n)), done.notes.join(' | '));
    assert.equal(fs.readFileSync(path.join(root, 'src/app/app.html'), 'utf8').trim(), '<router-outlet />');
    const text = JSON.stringify(fake.calls);
    assert.ok(!text.includes('@ck-core'), 'nothing from CoreKit is installed or checked');
    assert.ok(!fs.readFileSync(path.join(root, 'src/app/app.html'), 'utf8').includes('ck-toasts'));
  });

  it('leaves a page the developer wrote alone', async () => {
    const base = tempDir('lp-plain-');
    const fake = fakeRunner((call) => {
      // after the project is made, the developer's own page is already there when the build step runs
      if (call.command === 'npm' && call.args[0] === 'run') fs.writeFileSync(path.join(call.cwd, 'src/app/app.html'), '<h1>Mine</h1>\n<router-outlet />\n');
      return null;
    });
    const events: SetupEvent[] = [];
    await createProject({ path: base, name: 'plain-app', angularVersion: '22.3', subfolder: true, library: { kind: 'none' } }, { run: fake.run }, (e) => events.push(e));
    assert.match(fs.readFileSync(path.join(base, 'plain-app', 'src/app/app.html'), 'utf8'), /<h1>Mine<\/h1>/);
  });
});
