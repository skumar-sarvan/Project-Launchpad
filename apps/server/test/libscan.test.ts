import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { ScanError, genericArgs, matchBrace, mergeScans, parseDts, scanDocs, scanPackage, slugify } from '../src/libscan.ts';
import { ACME_DTS, installAcme, makeProject, tempDir } from './helpers.ts';

describe('reading TypeScript text', () => {
  it('finds the end of a block, skipping braces inside strings and comments', () => {
    const src = 'a { b: "}" /* } */ // }\n c { d } } tail';
    assert.equal(src[matchBrace(src, src.indexOf('{'))], '}');
    assert.equal(src.slice(matchBrace(src, src.indexOf('{'))), '} tail');
  });

  it('splits the arguments of a generic type, ignoring commas inside nested parts and arrow types', () => {
    const src = 'X<A, "b,c", { "k": { "x": 1; }; }, (v: number) => void, [1, 2]>';
    const g = genericArgs(src, src.indexOf('<'))!;
    assert.deepEqual(g.args, ['A', '"b,c"', '{ "k": { "x": 1; }; }', '(v: number) => void', '[1, 2]']);
  });

  it('makes names safe to use as file names', () => {
    assert.equal(slugify('[acmeTooltip]'), 'acmetooltip');
    assert.equal(slugify('@scope/My Lib!'), 'scope-my-lib');
    assert.equal(slugify('###'), 'item');
  });
});

describe('reading a library\'s typings', () => {
  const scan = mergeScans([parseDts(ACME_DTS)]); // the same steps scanPackage takes
  const find = (selector: string) => scan.entries.find((e) => e.selector === selector)!;

  it('finds components, directives and pipes, but not what the library does not export', () => {
    assert.deepEqual(scan.entries.map((e) => `${e.kind}:${e.selector}`).sort(), ['component:acme-button', 'component:acme-input', 'directive:[acmeTooltip]', 'pipe:acmeFormat']);
    assert.ok(!scan.entries.some((e) => e.selector === 'acme-secret'), 'an internal component is left out');
  });

  it('reads inputs with their types, whether required, and the doc comment above each', () => {
    const button = find('acme-button');
    assert.deepEqual(button.inputs.map((i) => i.name), ['loading', 'variant']);
    const loading = button.inputs[0];
    assert.equal(loading.type, 'boolean');
    assert.equal(loading.description, 'Shows a spinner and blocks clicks.');
    assert.equal(button.inputs[1].type, "'primary' | 'secondary'");
    const label = find('acme-input').inputs.find((i) => i.name === 'label')!;
    assert.equal(label.required, true);
    assert.equal(label.description, 'The visible label.');
  });

  it('reads outputs with what they carry', () => {
    const pressed = find('acme-button').outputs[0];
    assert.equal(pressed.name, 'pressed');
    assert.equal(pressed.payload, 'MouseEvent');
    assert.equal(pressed.description, 'Fires when the button is pressed.');
  });

  it('knows whether to import a module or just the component, and which module', () => {
    assert.equal(find('acme-button').standalone, false);
    assert.equal(find('acme-button').module, 'AcmeModule');
    assert.equal(find('acme-input').standalone, true);
    assert.equal(find('acme-input').module, null);
  });

  it('knows which components work with Angular forms', () => {
    assert.equal(find('acme-input').cva, true);
    assert.equal(find('acme-button').cva, false);
  });

  it('reads the content slots and the first sentence of each description', () => {
    assert.deepEqual(find('acme-button').contentSlots, ['*']);
    assert.equal(find('acme-button').description, 'A button with a loading state.');
  });

  it('finds services and their public methods, but not private ones', () => {
    assert.deepEqual(scan.services.map((s) => s.className), ['AcmeToastService']);
    const methods = scan.services[0].methods.map((m) => m.signature);
    assert.deepEqual(methods, ['success(text: string, delay?: number): void', 'error(text: string): void']);
    assert.equal(scan.services[0].methods[0].description, 'Shows a success message.');
  });

  it('merges several typings files and keeps each name once', () => {
    const merged = mergeScans([parseDts(ACME_DTS), parseDts(ACME_DTS)]);
    assert.equal(merged.entries.length, scan.entries.length);
  });
});

describe('scanning a package or a folder', () => {
  it('scans a package installed in a project, with its version, README and peers', () => {
    const root = makeProject();
    installAcme(root);
    const r = scanPackage(root, 'acme-ui');
    assert.equal(r.name, 'acme-ui');
    assert.equal(r.version, '3.1.0');
    assert.match(r.readme, /Acme UI/);
    assert.deepEqual(r.peerDependencies, ['@angular/core', '@angular/forms']);
    assert.equal(r.scan.entries.length, 4);
  });

  it('handles a scoped package name', () => {
    const root = makeProject();
    installAcme(root, '@acme/ui');
    assert.equal(scanPackage(root, '@acme/ui').name, '@acme/ui');
  });

  it('explains a package that is not installed, has no typings, or has a bad name', () => {
    const root = makeProject();
    assert.throws(() => scanPackage(root, 'nope'), /not installed/);
    fs.mkdirSync(path.join(root, 'node_modules', 'plain'), { recursive: true });
    fs.writeFileSync(path.join(root, 'node_modules', 'plain', 'package.json'), '{"name":"plain"}');
    assert.throws(() => scanPackage(root, 'plain'), /no typings/);
    for (const bad of ['../x', 'a b', '', 'A/B/C', 'x;y']) assert.throws(() => scanPackage(root, bad), ScanError, bad);
  });

  it('scans a folder of Markdown docs, with titles, and skips other files and node_modules', () => {
    const dir = tempDir('lp-docs-');
    fs.mkdirSync(path.join(dir, 'guides'));
    fs.mkdirSync(path.join(dir, 'node_modules'));
    fs.writeFileSync(path.join(dir, 'intro.md'), '# Getting started\n\nHello.');
    fs.writeFileSync(path.join(dir, 'guides', 'forms.md'), 'No heading here.');
    fs.writeFileSync(path.join(dir, 'logo.png'), 'x');
    fs.writeFileSync(path.join(dir, 'node_modules', 'skip.md'), '# skip');
    const r = scanDocs(dir);
    assert.deepEqual(r.files.map((f) => [f.rel, f.title]).sort(), [['guides/forms.md', 'forms'], ['intro.md', 'Getting started']]);
  });

  it('explains a folder with no docs', () => {
    assert.throws(() => scanDocs(tempDir()), /no Markdown/);
    assert.throws(() => scanDocs(path.join(tempDir(), 'missing')), /does not exist/);
  });
});
