import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_THEME, FONT_PAIRS, contrast, contrastRows, derive, normaliseHex, parseBrandColours, renderFiles, validateTheme } from '../../shared/theme-core.ts';
import { undoChange } from '../src/apply.ts';
import { applyTheme, checkLogo, fetchBrandColours, planTheme, readThemeState } from '../src/theme.ts';
import { makeProject } from './helpers.ts';

// A 1x1 PNG, and a WebP header, to stand in for pictures.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHvwjJgAAAABJRU5ErkJggg==', 'base64');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';

describe('theme-core: validation', () => {
  it('accepts the default theme and normalises hex colours', () => {
    const v = validateTheme({ ...DEFAULT_THEME, colours: { primary: '#ABC', secondary: '#0F766E', accent: '#f59e0b' } });
    assert.ok(v.ok);
    if (v.ok) assert.equal(v.theme.colours.primary, '#aabbcc');
    assert.equal(normaliseHex('red'), null);
    assert.equal(normaliseHex('#12345'), null);
  });

  it('refuses anything that could break out of a style declaration', () => {
    for (const bad of ['#fff;}body{display:none', 'url(x)', 'javascript:alert(1)', '#gggggg']) {
      const v = validateTheme({ ...DEFAULT_THEME, colours: { ...DEFAULT_THEME.colours, primary: bad } });
      assert.equal(v.ok, false, bad);
    }
  });

  it('checks shape, type, tint, dark mode, initials and logo paths', () => {
    const bad = (patch: Record<string, unknown>) => validateTheme({ ...DEFAULT_THEME, ...patch }).ok;
    assert.equal(bad({ shape: { radius: 99, spacing: 16 } }), false);
    assert.equal(bad({ shape: { radius: 8, spacing: 3 } }), false);
    assert.equal(bad({ type: { pair: 'comic-sans', headingWeight: 600 } }), false);
    assert.equal(bad({ type: { pair: 'inter', headingWeight: 650 } }), false);
    assert.equal(bad({ tint: 5 }), false);
    assert.equal(bad({ darkMode: 'sometimes' }), false);
    assert.equal(bad({ initials: 'a<b' }), false);
    assert.equal(bad({ logos: { light: '../../etc/passwd', dark: null, icon: null } }), false);
    assert.equal(bad({ logos: { light: 'assets/brand/logo.svg', dark: null, icon: null } }), true);
    assert.equal(validateTheme(null).ok, false);
  });
});

describe('theme-core: palettes and files', () => {
  it('keeps text readable (WCAG AA) in both modes for a range of brand colours', () => {
    for (const primary of ['#2563eb', '#f59e0b', '#fde047', '#7c3aed', '#0f766e', '#dc2626', '#111111', '#ffffff']) {
      const rows = contrastRows({ ...DEFAULT_THEME, colours: { ...DEFAULT_THEME.colours, primary } });
      for (const row of rows) {
        // An outline or icon only has to reach 3:1, and a very light primary cannot on white. Everything that is text must pass.
        if (row.need === 3) continue;
        assert.ok(row.light.pass, `${primary}: ${row.label} in light mode is ${row.light.ratio.toFixed(2)}`);
        assert.ok(row.dark?.pass, `${primary}: ${row.label} in dark mode is ${row.dark?.ratio.toFixed(2)}`);
      }
    }
  });

  it('chooses a readable label colour for the primary button', () => {
    const { light } = derive({ ...DEFAULT_THEME, colours: { ...DEFAULT_THEME.colours, primary: '#fde047' } });
    assert.ok(contrast(light.primaryInk, light.primary) >= 4.5);
  });

  it('renders the same files every time, with the dark block only when dark mode is on', () => {
    const a = renderFiles(DEFAULT_THEME, { scss: true });
    const b = renderFiles(DEFAULT_THEME, { scss: true });
    assert.deepEqual(a, b);
    assert.deepEqual(a.map((f) => f.path), ['src/brand/theme.json', 'src/styles/_tokens.scss', 'src/app/brand/theme.ts']);
    assert.match(a[1].content, /prefers-color-scheme: dark/);
    const off = renderFiles({ ...DEFAULT_THEME, darkMode: 'off' }, { scss: true });
    assert.doesNotMatch(off[1].content, /prefers-color-scheme: dark/);
    assert.equal(renderFiles(DEFAULT_THEME, { scss: false })[1].path, 'src/styles/tokens.css');
  });

  it('tells the developer how to install the fonts it needs', () => {
    const inter = FONT_PAIRS.find((p) => p.id === 'poppins-inter')!;
    const css = renderFiles({ ...DEFAULT_THEME, type: { pair: inter.id, headingWeight: 600 } }, { scss: true })[1].content;
    assert.match(css, /npm install @fontsource\/poppins @fontsource\/inter/);
    assert.match(renderFiles(DEFAULT_THEME, { scss: true })[1].content, /system fonts/);
  });

  it('reads brand colours from the shapes an API might use', () => {
    assert.deepEqual(parseBrandColours({ primaryColor: '#123456', secondary: '#ABCDEF', accent_color: '#fff' }), { primary: '#123456', secondary: '#abcdef', accent: '#ffffff' });
    assert.deepEqual(parseBrandColours({ data: { brand: { Primary: '#112233' } } }), { primary: '#112233' });
    assert.deepEqual(parseBrandColours({ primary: 'blue', name: 'x' }), {});
  });
});

describe('theme: reading, planning and applying', () => {
  it('finds what the project already has', () => {
    const root = makeProject({
      'src/styles.scss': ":root { --ck-primary: #1d4ed8; }\nbody { font-family: 'Inter', sans-serif; }\n",
      'src/environments/launchpad-api.json': 'not json',
    });
    const state = readThemeState(root, 'acme');
    assert.equal(state.saved, false);
    assert.equal(state.found.primary, '#1d4ed8');
    assert.equal(state.found.font, 'Inter');
    assert.equal(state.styles.path, 'src/styles.scss');
    assert.equal(state.styles.scss, true);
    assert.equal(state.styles.imported, false);
  });

  it('plans without writing, then applies the files and the import line, and undoes it all', () => {
    const root = makeProject({ 'src/styles.scss': "body { margin: 0; }\n" });
    const planned = planTheme(root, DEFAULT_THEME, [], true);
    assert.ok(planned.ok);
    if (!planned.ok) return;
    assert.deepEqual(planned.plan.files.map((f) => `${f.action} ${f.path}`), ['create src/brand/theme.json', 'create src/styles/_tokens.scss', 'create src/app/brand/theme.ts', 'update src/styles.scss']);
    assert.equal(fs.existsSync(path.join(root, 'src/brand/theme.json')), false, 'planning writes nothing');

    const done = applyTheme(root, DEFAULT_THEME, [], true);
    assert.ok(done.ok);
    if (!done.ok) return;
    assert.equal(done.result.written.length, 4);
    assert.match(fs.readFileSync(path.join(root, 'src/styles.scss'), 'utf8'), /^@use '\.\/styles\/tokens';\nbody \{ margin: 0; \}/);
    assert.equal(readThemeState(root, 'acme').saved, true);
    assert.equal(readThemeState(root, 'acme').styles.imported, true);

    // Applying the same theme again changes nothing.
    const again = applyTheme(root, DEFAULT_THEME, [], true);
    assert.equal(again.ok, false);

    const undone = undoChange(root, done.result.id);
    assert.ok(undone);
    assert.equal(fs.existsSync(path.join(root, 'src/brand/theme.json')), false);
    assert.equal(fs.readFileSync(path.join(root, 'src/styles.scss'), 'utf8'), 'body { margin: 0; }\n');
  });

  it('writes a Sass import for a Sass project and a CSS import for a CSS project', () => {
    const css = makeProject({ 'src/styles.css': 'body { margin: 0; }\n' });
    const p = planTheme(css, DEFAULT_THEME, [], true);
    assert.ok(p.ok);
    if (p.ok) {
      assert.ok(p.plan.files.some((f) => f.path === 'src/styles/tokens.css'));
      assert.match(p.plan.files.find((f) => f.path === 'src/styles.css')!.content, /^@import '\.\/styles\/tokens\.css';/);
    }
  });

  it('stores a picture logo, undoes it, and refuses files that are not what they claim', () => {
    const root = makeProject({ 'src/styles.scss': 'body {}\n' });
    const done = applyTheme(root, DEFAULT_THEME, [{ slot: 'light', filename: 'My Logo.PNG', data: PNG.toString('base64') }], false);
    assert.ok(done.ok);
    if (!done.ok) return;
    // The file name is chosen by Launchpad, never taken from the upload.
    assert.equal(done.theme.logos.light, 'assets/brand/logo.png');
    assert.deepEqual(fs.readFileSync(path.join(root, 'src/assets/brand/logo.png')), PNG);
    undoChange(root, done.result.id);
    assert.equal(fs.existsSync(path.join(root, 'src/assets/brand/logo.png')), false);

    assert.equal(checkLogo({ slot: 'light', filename: 'x.png', data: Buffer.from('not a png').toString('base64') }).ok, false);
    assert.equal(checkLogo({ slot: 'light', filename: 'x.exe', data: PNG.toString('base64') }).ok, false);
    assert.equal(checkLogo({ slot: 'light', filename: 'x.svg', data: Buffer.from('<svg><script>alert(1)</script></svg>').toString('base64') }).ok, false);
    assert.equal(checkLogo({ slot: 'light', filename: 'x.svg', data: Buffer.from('<svg onload="x()"></svg>').toString('base64') }).ok, false);
    assert.equal(checkLogo({ slot: 'light', filename: 'x.svg', data: Buffer.from(SVG).toString('base64') }).ok, true);
    assert.equal(checkLogo({ slot: 'light', filename: 'big.png', data: Buffer.concat([PNG, Buffer.alloc(1_100_000)]).toString('base64') }).ok, false);
    assert.equal(checkLogo({ slot: 'icon', filename: 'x.webp', data: '' }).ok, false);
  });

  it('keeps an undone logo change safe when the picture was edited since', () => {
    const root = makeProject({ 'src/styles.scss': 'body {}\n' });
    const done = applyTheme(root, DEFAULT_THEME, [{ slot: 'light', filename: 'l.png', data: PNG.toString('base64') }], false);
    assert.ok(done.ok);
    if (!done.ok) return;
    fs.writeFileSync(path.join(root, 'src/assets/brand/logo.png'), Buffer.from('edited by hand'));
    const undone = undoChange(root, done.result.id);
    assert.equal(undone?.skipped.some((s) => s.path === 'src/assets/brand/logo.png'), true);
    assert.equal(fs.readFileSync(path.join(root, 'src/assets/brand/logo.png'), 'utf8'), 'edited by hand');
  });

  it('refuses an invalid theme and never writes it', () => {
    const root = makeProject({ 'src/styles.scss': 'body {}\n' });
    const r = applyTheme(root, { ...DEFAULT_THEME, colours: { ...DEFAULT_THEME.colours, primary: 'red; } x {' } }, [], true);
    assert.equal(r.ok, false);
    assert.equal(fs.existsSync(path.join(root, 'src/brand')), false);
  });
});

describe('theme: brand colours from the API', () => {
  const reply = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;

  it('returns colours from a good answer', async () => {
    const root = makeProject();
    const r = await fetchBrandColours(root, 'acme', 'https://api.acme.test/brand-settings', reply(JSON.stringify({ primaryColor: '#7c3aed' })));
    assert.deepEqual(r, { ok: true, colours: { primary: '#7c3aed' }, url: 'https://api.acme.test/brand-settings' });
  });

  it('explains each way it can go wrong', async () => {
    const root = makeProject();
    const url = 'https://api.acme.test/brand-settings';
    assert.match((await fetchBrandColours(root, 'acme', 'not a url', reply('{}')) as { error: string }).error, /full address/);
    assert.match((await fetchBrandColours(root, 'acme', 'ftp://x.test/a', reply('{}')) as { error: string }).error, /http and https/);
    assert.match((await fetchBrandColours(root, 'acme', 'http://169.254.169.254/latest', reply('{}')) as { error: string }).error, /not allowed/);
    assert.match((await fetchBrandColours(root, 'acme', url, reply('', 401)) as { error: string }).error, /refused/);
    assert.match((await fetchBrandColours(root, 'acme', url, reply('<html>')) as { error: string }).error, /not with JSON/);
    assert.match((await fetchBrandColours(root, 'acme', url, reply('{"name":"x"}')) as { error: string }).error, /no brand colours/);
    assert.match((await fetchBrandColours(root, 'acme', url, (async () => { throw new Error('down'); }) as unknown as typeof fetch) as { error: string }).error, /Could not connect/);
  });

  it('sends the API key only to the project\'s own API', async () => {
    const root = makeProject({
      'src/environments/launchpad-api.json': JSON.stringify({
        version: 1,
        projectName: 'acme',
        apiKeyHeader: 'x-api-key',
        tenantHeader: 'x-tenant-id',
        portalTypeId: 1,
        authMethod: 'none',
        loginRoute: '/login',
        homeRoute: '/',
        envs: {
          development: { authUrl: '', commandUrl: '', queryUrl: 'https://api.acme.test/q', aliases: [], apiKey: 'secret-key', tenantId: 't1', applicationUrl: '', microsoftClientId: '' },
          uat: { authUrl: '', commandUrl: '', queryUrl: '', aliases: [], apiKey: '', tenantId: '', applicationUrl: '', microsoftClientId: '' },
          production: { authUrl: '', commandUrl: '', queryUrl: '', aliases: [], apiKey: '', tenantId: '', applicationUrl: '', microsoftClientId: '' },
        },
      }),
    });
    const seen: Record<string, string>[] = [];
    const spy = (async (_u: unknown, init?: RequestInit) => {
      seen.push(init?.headers as Record<string, string>);
      return new Response('{"primary":"#112233"}');
    }) as unknown as typeof fetch;
    await fetchBrandColours(root, 'acme', 'https://api.acme.test/brand-settings', spy);
    await fetchBrandColours(root, 'acme', 'https://elsewhere.test/brand-settings', spy);
    assert.equal(seen[0]['x-api-key'], 'secret-key');
    assert.equal(seen[1]['x-api-key'], undefined);
    assert.equal(seen[1]['x-tenant-id'], undefined);
  });
});
