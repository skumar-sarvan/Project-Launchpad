import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { autoLearnProject } from '../src/autolearn.ts';
import { SKILL_DIR } from '../src/config.ts';
import { Guard } from '../src/guard.ts';
import { Knowledge } from '../src/knowledge.ts';
import { houseSkillId } from '../src/learn.ts';
import { checkFileAccessibility } from '../src/a11y.ts';
import { projectChecks } from '../src/check.ts';
import { inspectProject } from '../src/project.ts';
import { SettingsStore } from '../src/secrets.ts';
import { SkillStore, libraryPacks, readOverrides, setProjectSkill } from '../src/skills.ts';
import { makeProject, tempDir } from './helpers.ts';

const write = (root: string, rel: string, content: string) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), content);
};

const page = (root: string, name: string, html = '<ck-input label="Name"></ck-input>') => {
  write(root, `src/app/pages/${name}/${name}.ts`, `@Component({ selector: 'app-${name}', templateUrl: './${name}.html', changeDetection: ChangeDetectionStrategy.OnPush })\nexport class ${name[0].toUpperCase()}${name.slice(1)}Page { api = inject(Api); }`);
  write(root, `src/app/pages/${name}/${name}.html`, html);
};

const setup = () => {
  const root = makeProject({ 'src/app/app.routes.ts': "export const routes = [{ path: 'a', component: APage }];" });
  page(root, 'a');
  const skills = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });
  return { root, skills };
};

describe('learning a project when it is opened', () => {
  it('creates a house style skill for the project and switches it on, without any AI', async () => {
    const { root, skills } = setup();
    const r = await autoLearnProject(root, skills);
    assert.equal(r.status, 'created');
    assert.equal(r.ai, false);
    assert.ok(r.pages >= 1 && r.files >= 3);
    const pack = skills.get(r.skillId!)!;
    assert.equal(pack.manifest.house, true);
    assert.equal(pack.manifest.library, null);
    assert.deepEqual(pack.manifest.detect, []);
    assert.match(pack.guide(), /How this project is written/);
    assert.ok(readOverrides(root).enable.includes(r.skillId!), 'on for this project');
    assert.ok(skills.forProject(root).some((p) => p.id === r.skillId));
  });

  it('leaves it alone when nothing has changed, learns again when the project has changed, and keeps an AI-written guide', async () => {
    const { root, skills } = setup();
    const first = await autoLearnProject(root, skills);
    assert.equal((await autoLearnProject(root, skills)).status, 'current');

    page(root, 'b'); // a new page: the project has changed
    assert.equal((await autoLearnProject(root, skills)).status, 'updated');
    assert.equal((await autoLearnProject(root, skills)).status, 'current');

    // a guide written with AI is not thrown away for a plainer one
    const pack = skills.get(first.skillId!)!;
    skills.saveLearned({ manifest: { ...pack.manifest, aiGuide: true }, guide: '# Written by Claude\n\nA careful guide.', inventory: [], reference: {} });
    page(root, 'c');
    const stale = await autoLearnProject(root, skills);
    assert.equal(stale.status, 'stale');
    assert.equal(stale.ai, true);
    assert.match(skills.get(first.skillId!)!.guide(), /Written by Claude/);
  });

  it('respects a developer who switched it off for the project', async () => {
    const { root, skills } = setup();
    const id = (await autoLearnProject(root, skills)).skillId!;
    setProjectSkill(root, id, false);
    const r = await autoLearnProject(root, skills);
    assert.equal(r.status, 'off');
    assert.ok(!skills.forProject(root).some((p) => p.id === id));
  });

  it('has nothing to learn from a folder with no src/app, and does not fail', async () => {
    const skills = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });
    assert.equal((await autoLearnProject(tempDir(), skills)).status, 'skipped');
  });

  it('gives two projects with the same name different skills', () => {
    assert.notEqual(houseSkillId('C:/work/a/app', 'my-app'), houseSkillId('C:/work/b/app', 'my-app'));
    assert.match(houseSkillId('C:/work/a/app', '@scope/My App'), /^house-[a-z0-9-]+-[0-9a-f]{6}$/);
  });
});

describe('a house style is a style guide, not a library', () => {
  const knowledge = new Knowledge(SKILL_DIR);
  const guard = new Guard(knowledge);

  it('keeps a project with no library plain Angular, and adds the project\'s style to the instructions', async () => {
    const { root, skills } = setup();
    const id = (await autoLearnProject(root, skills)).skillId!;
    const active = skills.forProject(root).filter((p) => p.id === id || !p.manifest.bundled);
    const prompt = knowledge.promptFor(active);
    assert.match(prompt, /^# This project uses no UI library Launchpad knows/);
    assert.match(prompt, /# PROJECT STYLE: /);
    assert.match(prompt, /How this project is written/);
    assert.match(prompt, /serves this project's own style guide/);
    assert.ok(!prompt.includes("This project's UI library is"), 'the house style is not announced as a library');
    assert.equal(libraryPacks(active).length, 0);
  });

  it('adds the style on top of CoreKit, with the CoreKit instructions and rules unchanged', async () => {
    const { root, skills } = setup();
    await autoLearnProject(root, skills);
    const used = skills.forProject(root);
    assert.ok(used.some((p) => p.id === 'corekit') && used.some((p) => p.manifest.house));
    const prompt = knowledge.promptFor(used);
    assert.ok(!prompt.includes('This project uses no UI library'));
    assert.ok(!prompt.includes('does not use CoreKit'));
    assert.match(prompt, /# PROJECT STYLE: /);
    // the CoreKit checks still apply
    const bad = guard.check([{ path: 'src/app/x/x.html', content: '<input>' }], () => null, used, libraryPacks(used).length === 0);
    assert.ok(bad.some((f) => f.level === 'error' && /Use the CK control/.test(f.message)));
  });

  it('does not list a project\'s own style as a UI library in the health check', async () => {
    const { root, skills } = setup();
    await autoLearnProject(root, skills);
    const plain = tempDir('lp-plain-');
    write(plain, 'package.json', JSON.stringify({ name: 'plain', dependencies: { '@angular/core': '^22.3.0' } }));
    page(plain, 'a');
    const id = (await autoLearnProject(plain, skills)).skillId!;
    const checks = projectChecks(inspectProject(plain), skills.forProject(plain));
    assert.ok(skills.forProject(plain).some((p) => p.id === id));
    assert.equal(checks.find((c) => c.id === 'library')!.status, 'todo', 'still says no library');
    assert.ok(checkFileAccessibility('a.html', '<img src="x">').length === 1);
  });
});

describe('the setting', () => {
  it('is on unless turned off', () => {
    const store = new SettingsStore(tempDir(), {});
    assert.equal(store.getAutoLearn(), true);
    assert.equal(store.save({ autoLearn: false }).autoLearn, false);
    assert.equal(store.save({ autoLearn: true }).autoLearn, true);
  });
});
