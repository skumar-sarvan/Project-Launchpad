import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { SKILL_DIR } from '../src/config.ts';
import { Guard, type ProposedFile } from '../src/guard.ts';
import { Knowledge } from '../src/knowledge.ts';
import { type SkillPack, SkillStore } from '../src/skills.ts';
import { acmeSkillFiles, tempDir } from './helpers.ts';

let knowledge: Knowledge;
let guard: Guard;
let ck: SkillPack;
let acme: SkillPack;
let loose: SkillPack;

before(() => {
  knowledge = new Knowledge(SKILL_DIR);
  guard = new Guard(knowledge);
  const store = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir('lp-skills-') });
  ck = store.get('corekit')!;
  acme = store.saveLearned(acmeSkillFiles());
  loose = store.saveLearned(acmeSkillFiles({ id: 'acme-loose', name: 'Acme loose', strict: false }));
});

const errors = (files: ProposedFile[], skills: SkillPack[]) => guard.check(files, () => null, skills).filter((f) => f.level === 'error').map((f) => f.message);
const warnings = (files: ProposedFile[], skills: SkillPack[]) => guard.check(files, () => null, skills).filter((f) => f.level === 'warn').map((f) => f.message);
const html = (content: string): ProposedFile[] => [{ path: 'src/app/a.html', content }];

describe('the guard for a library Launchpad was taught', () => {
  it('accepts the library\'s components, inputs and outputs, with no CoreKit rules in the way', () => {
    const files = html('<acme-button variant="primary" [loading]="busy" (pressed)="go()">Save</acme-button><acme-input label="Name" formControlName="n"></acme-input>');
    assert.deepEqual(guard.check(files, () => null, [acme]), []);
  });

  it('warns about a component or an input that the library does not have, but does not call it an error', () => {
    const f = guard.check(html('<acme-nope></acme-nope><acme-button fooBar="1" (nothing)="x()"></acme-button>'), () => null, [acme]);
    assert.equal(f.filter((x) => x.level === 'error').length, 0);
    assert.ok(f.some((x) => /<acme-nope> is not in the library's reference pages/.test(x.message)));
    assert.ok(f.some((x) => /input "fooBar"/.test(x.message)));
    assert.ok(f.some((x) => /output "nothing"/.test(x.message)));
  });

  it('still refuses plain form controls when the library is strict, but not a library control written as a plain tag', () => {
    assert.equal(errors(html('<input type="text"><button>Go</button>'), [acme]).filter((m) => m.startsWith('Raw')).length, 2);
    assert.match(errors(html('<input>'), [acme])[0], /library's control/);
    assert.deepEqual(errors(html('<button acmeTooltip="Save">Save</button>'), [acme]), [], "acmeTooltip makes it one of the library's controls");
  });

  it('allows plain form controls when the library is not strict', () => {
    assert.deepEqual(errors(html('<input type="text">'), [loose]), []);
  });

  it('does not apply CoreKit rules to a project that does not use CoreKit', () => {
    assert.deepEqual(errors(html('<ck-whatever></ck-whatever>'), [acme]), [], 'ck- is just another tag here');
    const noModule = [
      { path: 'src/app/a.component.ts', content: '@Component({ imports: [] }) class A {}' },
      { path: 'src/app/a.component.html', content: '<acme-button>Go</acme-button>' },
    ];
    assert.deepEqual(errors(noModule, [acme]), [], 'CkControlsModule is not needed');
    // but the general rules still apply
    assert.ok(errors([{ path: 'src/app/a.component.ts', content: '@Component({ imports: [] }) class A {}' }, { path: 'src/app/a.component.html', content: '<a routerLink="/x">x</a>' }], [acme]).some((m) => /RouterLink/.test(m)));
  });

  it('refuses another UI library, but allows the one the project uses', () => {
    const other = [{ path: 'src/app/a.component.ts', content: "import { MatButton } from '@angular/material/button';" }];
    assert.ok(errors(other, [acme]).some((m) => /UI library other than the one this project uses. Use Acme UI/.test(m)));
    const same = [{ path: 'src/app/a.component.ts', content: "import { AcmeModule } from 'acme-ui';" }];
    assert.deepEqual(errors(same, [acme]), []);
    // A project that uses Angular Material (once taught) may import it.
    const store = new SkillStore({ bundledDirs: [SKILL_DIR], userDir: tempDir() });
    const material = store.saveLearned(acmeSkillFiles({ id: 'material', name: 'Angular Material', library: { package: '@angular/material', version: '22.0.0' }, detect: ['@angular/material'], selectorPrefixes: ['mat-'] }));
    assert.deepEqual(errors(other, [material]), []);
  });

  it('behaves exactly as before with no libraries given, or with CoreKit', () => {
    assert.ok(errors(html('<input>'), []).some((m) => /Use the CK control/.test(m)));
    assert.ok(errors(html('<ck-select></ck-select>'), [ck]).some((m) => /Unknown CK selector/.test(m)));
    assert.ok(errors([{ path: 'a.ts', content: "import { X } from 'primeng/button';" }], [ck]).some((m) => /non-CK UI library/.test(m)));
  });

  it('knows CoreKit and a taught library together', () => {
    const files = html('<ck-button text="a"></ck-button><acme-button></acme-button>');
    assert.deepEqual(guard.check(files, () => null, [ck, acme]), []);
  });
});

describe('what the assistant knows for a taught library', () => {
  it('uses the CoreKit instructions unchanged for a CoreKit project', () => {
    const prompt = knowledge.systemPrompt([ck]);
    assert.equal(prompt, knowledge.systemPrompt());
    assert.ok(!prompt.includes('does not use CoreKit'));
    assert.ok(!prompt.includes('LIBRARY SKILL'));
  });

  it('adds the library\'s guide, and a note that the CoreKit rules apply to it instead, when CoreKit is not used', () => {
    const prompt = knowledge.systemPrompt([acme]);
    assert.ok(prompt.startsWith('# This project does not use CoreKit'));
    assert.match(prompt, /UI library is Acme UI \(acme-ui\)/);
    assert.match(prompt, /# LIBRARY SKILL: Acme UI \(acme-ui 3\.1\.0\)/);
    assert.match(prompt, /Use Acme components for every control/);
    assert.match(prompt, /Every UI control on a page must come from this library/);
    assert.ok(prompt.includes('How you work in this environment'), 'the workflow is still there');
  });

  it('adds the library without the CoreKit note when the project uses both', () => {
    const prompt = knowledge.systemPrompt([ck, acme]);
    assert.ok(!prompt.includes('does not use CoreKit'));
    assert.match(prompt, /# LIBRARY SKILL: Acme UI/);
  });

  it('says "prefer" rather than "must" for a library that is not strict', () => {
    assert.match(knowledge.systemPrompt([loose]), /Prefer this library for UI controls/);
  });

  it('finds a reference page in a taught library first, then in CoreKit', () => {
    const own = knowledge.getLibraryDocs('acme-button', [acme]);
    assert.ok(own.ok);
    assert.match((own as any).text, /Shows a spinner and blocks clicks/);
    assert.ok(knowledge.getLibraryDocs('ck-input', [acme]).ok, 'CoreKit pages are still available');
    assert.match((knowledge.getLibraryDocs('guide', [acme]) as any).text, /Use Acme components/);
  });

  it('lists the pages that exist when one is not found, so the assistant can raise the gap', () => {
    const miss = knowledge.getLibraryDocs('acme-table', [acme]);
    assert.equal(miss.ok, false);
    assert.match((miss as any).message, /No reference page for "acme-table"/);
    assert.match((miss as any).message, /Acme UI\/acme-button/);
  });
});
