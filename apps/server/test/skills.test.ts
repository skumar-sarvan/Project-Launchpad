import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { SKILL_DIR } from '../src/config.ts';
import { SkillManifestSchema, SkillStore, readOverrides, renderEntryPage, setProjectSkill } from '../src/skills.ts';
import { acmeSkillFiles, makeAcmeProject, makeProject, tempDir } from './helpers.ts';

const newStore = () => new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });

describe('the built-in CoreKit skill', () => {
  const store = newStore();
  const ck = store.get('corekit')!;

  it('is listed first, as built in, with its library and what switches it on', () => {
    assert.equal(store.list()[0].id, 'corekit');
    assert.equal(ck.manifest.bundled, true);
    assert.equal(ck.manifest.library?.package, '@ck-core/ck-controls');
    assert.deepEqual(ck.manifest.detect, ['@ck-core/ck-controls']);
  });

  it('has a catalogue in the common shape, from the wiki inventory', () => {
    const entries = ck.catalogue();
    assert.ok(entries.length >= 40);
    const input = entries.find((e) => e.selector === 'ck-input')!;
    assert.equal(input.kind, 'component');
    assert.equal(input.cva, true);
    assert.ok(input.inputs.length > 20);
    assert.equal(entries.find((e) => e.selector === '[appInputMask]')!.kind, 'directive');
  });

  it('finds a control page by selector, alias, directive name or file name', () => {
    for (const name of ['ck-input', 'CK-MULTI-SELECT-2', 'add-button', '[appInputMask]', 'ck-input.md']) assert.ok(ck.getDoc(name), name);
    assert.equal(ck.getDoc('ck-nonsense'), null);
    assert.ok(ck.docNames().length >= 41);
  });
});

describe('which skills a project uses', () => {
  it('switches on the skill whose package the project depends on', () => {
    const store = newStore();
    assert.deepEqual(store.forProject(makeProject()).map((p) => p.id), ['corekit']);
    assert.deepEqual(store.forProject(makeAcmeProject()).map((p) => p.id), [], 'a library Launchpad has not been taught is not known');
    store.saveLearned(acmeSkillFiles());
    assert.deepEqual(store.forProject(makeAcmeProject()).map((p) => p.id), ['acme-ui']);
  });

  it('lets the developer turn a skill on or off for one project, whatever its package says', () => {
    const store = newStore();
    store.saveLearned(acmeSkillFiles());
    const root = makeProject(); // uses CoreKit
    setProjectSkill(root, 'acme-ui', true);
    assert.deepEqual(store.forProject(root).map((p) => p.id), ['corekit', 'acme-ui']);
    setProjectSkill(root, 'corekit', false);
    assert.deepEqual(store.forProject(root).map((p) => p.id), ['acme-ui']);
    assert.deepEqual(readOverrides(root), { enable: ['acme-ui'], disable: ['corekit'] });
    assert.match(fs.readFileSync(path.join(root, '.launchpad', '.gitignore'), 'utf8'), /\*/, 'kept in the git-ignored folder');
    setProjectSkill(root, 'corekit', true);
    assert.ok(store.forProject(root).some((p) => p.id === 'corekit'));
  });

  it('lists every package name that switches a skill on', () => {
    const store = newStore();
    store.saveLearned(acmeSkillFiles());
    assert.deepEqual(store.detectNames().sort(), ['@ck-core/ck-controls', 'acme-ui']);
  });
});

describe('keeping taught skills', () => {
  it('saves a taught skill and reads it back, with its guide, catalogue and pages', () => {
    const store = newStore();
    const pack = store.saveLearned(acmeSkillFiles());
    assert.equal(pack.manifest.name, 'Acme UI');
    assert.match(pack.guide(), /Use Acme components/);
    assert.deepEqual(pack.catalogue().map((e) => e.selector).sort(), ['[acmeTooltip]', 'acme-button', 'acme-input', 'acmeFormat']);
    assert.match(pack.getDoc('acme-button')!.text, /Shows a spinner and blocks clicks/);
    assert.ok(pack.getDoc('readme'));
    assert.equal(store.get('acme-ui')!.manifest.stats.components, 2);
  });

  it('replaces an earlier version of the same skill, and leaves no half-written folder if it fails', () => {
    const store = newStore();
    store.saveLearned(acmeSkillFiles());
    store.saveLearned(acmeSkillFiles({ description: 'Second version.' }));
    assert.equal(store.get('acme-ui')!.manifest.description, 'Second version.');
    assert.throws(() => store.saveLearned({ ...acmeSkillFiles(), manifest: { ...acmeSkillFiles().manifest, id: 'x' } }));
    assert.ok(!fs.readdirSync(store.userDir).some((n) => n.includes('.tmp-')));
  });

  it('removes a taught skill, but never a built-in one', () => {
    const store = newStore();
    store.saveLearned(acmeSkillFiles());
    assert.equal(store.remove('acme-ui'), true);
    assert.equal(store.get('acme-ui'), null);
    assert.equal(store.remove('acme-ui'), false);
    assert.throws(() => store.remove('corekit'), /built-in/);
  });

  it('refuses to save a skill under the name of a built-in one', () => {
    assert.throws(() => newStore().saveLearned(acmeSkillFiles({ id: 'corekit' })), /built-in/);
  });

  it('leaves out a damaged skill folder instead of breaking everything', () => {
    const store = newStore();
    store.saveLearned(acmeSkillFiles());
    fs.mkdirSync(path.join(store.userDir, 'broken'));
    fs.writeFileSync(path.join(store.userDir, 'broken', 'skill.json'), '{ not json');
    assert.deepEqual(store.list().map((p) => p.id), ['corekit', 'acme-ui']);
  });
});

describe('sharing a skill with a team', () => {
  it("exports a skill to a folder and imports it into another developer's store", () => {
    const mine = newStore();
    mine.saveLearned(acmeSkillFiles());
    const shared = tempDir('lp-shared-');
    const exported = mine.exportSkill('acme-ui', shared);
    assert.equal(path.basename(exported), 'acme-ui');

    const theirs = newStore();
    const pack = theirs.importSkill(exported);
    assert.equal(pack.id, 'acme-ui');
    assert.equal(pack.catalogue().length, 4);
    assert.match(pack.guide(), /Acme UI/);
  });

  it('will not overwrite an export, and explains a folder that does not exist', () => {
    const store = newStore();
    store.saveLearned(acmeSkillFiles());
    const shared = tempDir();
    store.exportSkill('acme-ui', shared);
    assert.throws(() => store.exportSkill('acme-ui', shared), /already a folder called/);
    assert.throws(() => store.exportSkill('acme-ui', path.join(shared, 'nope')), /does not exist/);
    assert.throws(() => store.exportSkill('missing', shared), /not found/);
  });

  it('checks a folder before importing it, because it may have come from anyone', () => {
    const store = newStore();
    const make = (setup: (dir: string) => void) => {
      const dir = tempDir('lp-imp-');
      fs.writeFileSync(path.join(dir, 'skill.json'), JSON.stringify(acmeSkillFiles().manifest));
      setup(dir);
      return dir;
    };
    const manifest = (patch: object) => (d: string) => fs.writeFileSync(path.join(d, 'skill.json'), JSON.stringify({ ...acmeSkillFiles().manifest, ...patch }));
    assert.throws(() => store.importSkill(tempDir()), /not a Launchpad skill/);
    assert.throws(() => store.importSkill(make((d) => fs.writeFileSync(path.join(d, 'skill.json'), '{"nope":1}'))), /not valid/);
    assert.throws(() => store.importSkill(make((d) => fs.writeFileSync(path.join(d, 'run.exe'), 'MZ'))), /cannot include/);
    assert.throws(() => store.importSkill(make(manifest({ bundled: true }))), /built-in/);
    assert.throws(() => store.importSkill(make(manifest({ id: 'corekit' }))), /built-in/);
    assert.equal(store.get('acme-ui'), null, 'nothing was imported by any of those');
  });
});

describe('the manifest and the reference pages', () => {
  it('only accepts a safe skill name', () => {
    const ok = acmeSkillFiles().manifest;
    assert.ok(SkillManifestSchema.safeParse(ok).success);
    for (const id of ['', 'A', '../x', 'a b', '1abc']) assert.equal(SkillManifestSchema.safeParse({ ...ok, id }).success, false, id);
  });

  it('writes a component page from its typings: how to import it, the inputs and outputs', () => {
    const entry = acmeSkillFiles().inventory.find((e) => e.selector === 'acme-button')!;
    const page = renderEntryPage(entry, { package: 'acme-ui', version: '3.1.0' });
    assert.match(page, /^# acme-button/);
    assert.match(page, /import `AcmeModule`/);
    assert.match(page, /\| `loading` \| `boolean` \|  \| Shows a spinner and blocks clicks\. \|/);
    assert.match(page, /\| `pressed` \| `MouseEvent` \| Fires when the button is pressed\. \|/);
    assert.match(page, /Only the inputs and outputs above exist/);
  });
});
