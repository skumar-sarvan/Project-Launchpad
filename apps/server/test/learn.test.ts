import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { buildDraft, buildMaterial, listCandidates, plainGuide, skillId, summariseSource, toView, type LearnEvent } from '../src/learn.ts';
import { scanPackage } from '../src/libscan.ts';
import { ModelCaller } from '../src/modelcall.ts';
import { SettingsStore } from '../src/secrets.ts';
import { fakeClient, installAcme, makeAcmeProject, makeProject, message, tempDir, toolUse } from './helpers.ts';

const goodGuide = {
  summary: 'Acme UI is a small library of buttons and form fields.',
  selectionGuide: '| I need | Use | Notes |\n| --- | --- | --- |\n| A button | `acme-button` | Has a loading state |\n| A text field | `acme-input` | Needs a label |',
  conventions: 'Import `AcmeModule` for the button. `acme-input` is standalone. Bind form fields with formControlName.',
  fieldMapping: 'Text: acme-input.',
  rules: ['Use acme-button for every action.', 'Always give acme-input a label.'],
  gaps: ['No data table.'],
};

function deps(script: Parameters<typeof fakeClient>[0], key: string | null = 'sk-test') {
  const fake = fakeClient(script);
  const settings = new SettingsStore(tempDir(), key ? { ANTHROPIC_API_KEY: key } : {});
  return { caller: new ModelCaller(() => fake.client, settings), hasKey: !!key, fake };
}

const collect = () => {
  const events: LearnEvent[] = [];
  return { events, emit: (e: LearnEvent) => events.push(e) };
};

describe('looking before teaching', () => {
  it('summarises a package: what it found, without any AI', () => {
    const root = makeAcmeProject();
    const s = summariseSource({ type: 'package', projectPath: root, package: 'acme-ui' });
    assert.deepEqual([s.kind, s.name, s.version, s.components, s.directives, s.pipes, s.services, s.hasReadme], ['package', 'acme-ui', '3.1.0', 2, 1, 1, 1, true]);
    assert.deepEqual([...s.sample].sort(), ['[acmeTooltip]', 'acme-button', 'acme-input', 'acmeFormat']);
    assert.deepEqual(s.notes, []);
  });

  it('says when no components were found, or there is no README', () => {
    const root = makeProject();
    const dir = path.join(root, 'node_modules', 'bare');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"bare","types":"i.d.ts"}');
    fs.writeFileSync(path.join(dir, 'i.d.ts'), 'export declare const x: number;');
    const s = summariseSource({ type: 'package', projectPath: root, package: 'bare' });
    assert.equal(s.components, 0);
    assert.ok(s.notes.some((n) => /No components were found/.test(n)));
    assert.ok(s.notes.some((n) => /no README/.test(n)));
  });

  it('summarises a docs folder, and says that without a package name the skill will not switch on by itself', () => {
    const dir = tempDir('lp-docs-');
    fs.writeFileSync(path.join(dir, 'a.md'), '# Buttons\n\nUse them.');
    const without = summariseSource({ type: 'docs', path: dir });
    assert.equal(without.docs, 1);
    assert.ok(without.notes.some((n) => /switch on by itself/.test(n)));
    assert.deepEqual(summariseSource({ type: 'docs', path: dir, package: 'acme-ui' }).notes, []);
  });

  it('lists the libraries a project has installed, Angular libraries first, leaving out packages with no typings', () => {
    const root = makeAcmeProject();
    const rxjs = path.join(root, 'node_modules', 'rxjs');
    fs.mkdirSync(rxjs, { recursive: true });
    fs.writeFileSync(path.join(rxjs, 'package.json'), '{"name":"rxjs","version":"7","types":"i.d.ts"}');
    const untyped = path.join(root, 'node_modules', 'left-pad');
    fs.mkdirSync(untyped, { recursive: true });
    fs.writeFileSync(path.join(untyped, 'package.json'), '{"name":"left-pad","version":"1"}');
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    pkg.dependencies.rxjs = '7';
    pkg.dependencies['left-pad'] = '1';
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(pkg));
    const list = listCandidates(root);
    assert.deepEqual(list.map((c) => [c.name, c.isAngularLibrary]), [['acme-ui', true], ['rxjs', false]]);
  });
});

describe('teaching a library with Claude', () => {
  it('reads the library, writes the reference pages, and has Claude write the guide', async () => {
    const d = deps([message([toolUse('save_skill_guide', goodGuide)])]);
    const { events, emit } = collect();
    const draft = await buildDraft({ type: 'package', projectPath: makeAcmeProject(), package: 'acme-ui' }, { useAi: true }, d, emit);

    assert.equal(draft.aiUsed, true);
    assert.match(draft.guide, /^# acme-ui/);
    assert.match(draft.guide, /## Rules\n\n- Use acme-button for every action\./);
    assert.match(draft.guide, /## Which component for which need/);
    assert.match(draft.guide, /## Not covered by this library\n\n- No data table\./);
    const m = draft.manifest;
    assert.deepEqual([m.id, m.library?.package, m.library?.version, m.detect, m.strict, m.aiGuide], ['acme-ui', 'acme-ui', '3.1.0', ['acme-ui'], true, true]);
    assert.deepEqual(m.stats, { components: 2, directives: 1, pipes: 1, services: 1, docs: 1 });
    assert.deepEqual(m.selectorPrefixes, ['acme-']);
    assert.equal(m.description, 'A small pretend UI library.');
    assert.deepEqual(Object.keys(draft.reference).sort(), [
      'reference/components/acme-button.md', 'reference/components/acme-input.md', 'reference/components/acmetooltip.md',
      'reference/components/pipe-acmeformat.md', 'reference/docs/readme.md',
    ]);
    assert.deepEqual(events.filter((e) => e.type === 'step').map((e: any) => `${e.id}:${e.state}`), ['scan:running', 'scan:done', 'write:running', 'write:done', 'finish:running', 'finish:done']);
  });

  it('shows Claude the facts from the typings, and nothing secret', async () => {
    const d = deps([message([toolUse('save_skill_guide', goodGuide)])]);
    await buildDraft({ type: 'package', projectPath: makeAcmeProject(), package: 'acme-ui' }, { useAi: true }, d, () => undefined);
    const sent = JSON.stringify(d.fake.calls[0].messages);
    assert.match(sent, /acme-button/);
    assert.match(sent, /import AcmeModule/);
    assert.match(sent, /inputs: loading: boolean/);
    assert.match(sent, /Import AcmeModule/, 'the README is included');
    assert.equal(d.fake.calls[0].output_config.effort, 'medium');
  });

  it('makes a plain guide, and says so, when there is no Claude key', async () => {
    const d = deps([], null);
    const { events, emit } = collect();
    const draft = await buildDraft({ type: 'package', projectPath: makeAcmeProject(), package: 'acme-ui' }, { useAi: true }, d, emit);
    assert.equal(draft.aiUsed, false);
    assert.equal(draft.manifest.aiGuide, false);
    assert.match(draft.guide, /made without AI/);
    assert.ok(draft.guide.includes('`acme-button`'));
    assert.ok(draft.notes.some((n) => /no Claude key/.test(n)));
    assert.equal(d.fake.calls.length, 0, 'Claude was never called');
    assert.ok(events.some((e: any) => e.id === 'write' && e.state === 'skipped'));
  });

  it('makes a plain guide when the developer chooses to skip the AI step', async () => {
    const d = deps([]);
    const draft = await buildDraft({ type: 'package', projectPath: makeAcmeProject(), package: 'acme-ui' }, { useAi: false }, d, () => undefined);
    assert.equal(draft.aiUsed, false);
    assert.ok(draft.notes.some((n) => /skip the AI step/.test(n)));
  });

  it('falls back to a plain guide, with a reason, if Claude gives nothing usable or cannot be reached', async () => {
    const noTool = deps([message([{ type: 'text', text: 'Sorry.', citations: null } as any], 'end_turn')]);
    const a = await buildDraft({ type: 'package', projectPath: makeAcmeProject(), package: 'acme-ui' }, { useAi: true }, noTool, () => undefined);
    assert.equal(a.aiUsed, false);
    assert.ok(a.notes.some((n) => /did not return a usable guide/.test(n)));

    const bad = deps([message([toolUse('save_skill_guide', { summary: 5 })])]);
    assert.equal((await buildDraft({ type: 'package', projectPath: makeAcmeProject(), package: 'acme-ui' }, { useAi: true }, bad, () => undefined)).aiUsed, false);

    const auth = Anthropic.APIError.generate(401, { type: 'error', error: { type: 'authentication_error', message: 'bad key' } }, 'x', new Headers()) as Error;
    const failing = deps([auth]);
    const b = await buildDraft({ type: 'package', projectPath: makeAcmeProject(), package: 'acme-ui' }, { useAi: true }, failing, () => undefined);
    assert.equal(b.aiUsed, false);
    assert.ok(b.notes.some((n) => /API key was rejected/.test(n)));
  });

  it('teaches from a folder of docs, switching on by the package name if one is given', async () => {
    const dir = tempDir('lp-docs-');
    fs.mkdirSync(path.join(dir, 'components'));
    fs.writeFileSync(path.join(dir, 'components', 'Button.md'), '# Button\n\nA button.');
    fs.writeFileSync(path.join(dir, 'intro.md'), '# Intro\n\nStart here.');
    const d = deps([message([toolUse('save_skill_guide', goodGuide)])]);
    const draft = await buildDraft({ type: 'docs', path: dir, package: 'acme-ui' }, { name: 'Acme Docs', useAi: true }, d, () => undefined);
    assert.equal(draft.manifest.id, 'acme-docs');
    assert.deepEqual(draft.manifest.detect, ['acme-ui']);
    assert.equal(draft.manifest.source.type, 'docs');
    assert.equal(draft.manifest.layout.inventory, null);
    assert.deepEqual(draft.manifest.layout.docs, ['reference/docs']);
    assert.deepEqual(Object.keys(draft.reference).sort(), ['reference/docs/components-button.md', 'reference/docs/intro.md']);
    assert.match(JSON.stringify(d.fake.calls[0].messages), /### Button \(components\/Button\.md\)/);

    const noPackage = await buildDraft({ type: 'docs', path: dir }, { useAi: false }, deps([]), () => undefined);
    assert.deepEqual(noPackage.manifest.detect, []);
  });

  it('refuses the name of the built-in skill, and makes safe names', async () => {
    await assert.rejects(buildDraft({ type: 'package', projectPath: makeAcmeProject(), package: 'acme-ui' }, { name: 'corekit', useAi: false }, deps([]), () => undefined), /built-in/);
    assert.equal(skillId('@acme/ui-kit'), 'acme-ui-kit');
    assert.equal(skillId('1abc'), 'lib-1abc');
    assert.equal(skillId('A'), 'lib-a');
    assert.ok(skillId('x'.repeat(100)).length <= 41);
  });

  it('keeps what Claude is shown inside a budget, however big the library is', () => {
    const root = makeProject();
    installAcme(root, 'huge');
    const scan = scanPackage(root, 'huge');
    const base = scan.scan.entries[0];
    scan.scan.entries = Array.from({ length: 600 }, (_, i) => ({ ...base, selector: `big-${i}`, className: `Big${i}`, inputs: Array.from({ length: 60 }, (_, j) => ({ ...base.inputs[0], name: `input${j}` })) }));
    const material = buildMaterial({ kind: 'package', scan }, 'Huge');
    assert.ok(material.length < 140_000, `material was ${material.length} characters`);
    assert.match(material, /first 160 listed/);
  });

  it('gives the screen a view of the draft with a sample, without the reference pages', async () => {
    const d = deps([], null);
    const draft = await buildDraft({ type: 'package', projectPath: makeAcmeProject(), package: 'acme-ui' }, { useAi: true }, d, () => undefined);
    const view = toView(draft);
    assert.equal(view.draftId, draft.draftId);
    assert.ok(view.sample.some((x) => x.selector === 'acme-button' && x.kind === 'component'));
    assert.ok(!('reference' in view));
  });

  it('has a plain guide that lists docs pages too', () => {
    const guide = plainGuide('Docs', { kind: 'docs', dir: '/x', package: null, scan: { files: [{ rel: 'a.md', title: 'Alpha', text: '' }], totalChars: 0, truncated: false } });
    assert.match(guide, /- Alpha \(a\.md\)/);
  });
});
