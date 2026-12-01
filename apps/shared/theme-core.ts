/**
 * The theme: brand colours, shape, type and logos. Pure functions only (no files, no network, no framework), so the
 * live preview in the browser and the files the server writes are made by exactly the same code and cannot disagree.
 * Used by apps/server (writes the files) and apps/ui (the wizard). Keep it free of imports and of enums, so Node can run it as it is.
 */

export interface Theme {
  version: 1;
  colours: { primary: string; secondary: string; accent: string };
  shape: { radius: number; spacing: number };
  type: { pair: string; headingWeight: number };
  /** How much of the primary hue goes into greys: 0 none, 1 subtle, 2 strong. */
  tint: 0 | 1 | 2;
  darkMode: 'auto' | 'off';
  /** Drawn in the primary colour until a logo is added. */
  initials: string;
  /** Paths under src/, or null. */
  logos: { light: string | null; dark: string | null; icon: string | null };
}

export interface FontPair {
  id: string;
  name: string;
  sub: string;
  heading: string;
  body: string;
  /** npm packages the developer installs for these fonts. Empty for system fonts. */
  packages: string[];
  /** Lines to add to the app's styles so the fonts load. */
  imports: string[];
}

const w = (pkg: string, weights: number[]) => weights.map((n) => `@fontsource/${pkg}/${n}.css`);

export const FONT_PAIRS: FontPair[] = [
  { id: 'system', name: 'System UI', sub: 'No download, fastest', heading: 'system-ui, -apple-system, "Segoe UI", sans-serif', body: 'system-ui, -apple-system, "Segoe UI", sans-serif', packages: [], imports: [] },
  { id: 'inter', name: 'Inter', sub: 'Clean and neutral', heading: '"Inter", system-ui, sans-serif', body: '"Inter", system-ui, sans-serif', packages: ['@fontsource/inter'], imports: w('inter', [400, 500, 600, 700]) },
  { id: 'poppins-inter', name: 'Poppins + Inter', sub: 'Friendly headings', heading: '"Poppins", system-ui, sans-serif', body: '"Inter", system-ui, sans-serif', packages: ['@fontsource/poppins', '@fontsource/inter'], imports: [...w('poppins', [500, 600, 700]), ...w('inter', [400, 500, 600])] },
  { id: 'merriweather-inter', name: 'Merriweather + Inter', sub: 'Editorial, trustworthy', heading: '"Merriweather", Georgia, serif', body: '"Inter", system-ui, sans-serif', packages: ['@fontsource/merriweather', '@fontsource/inter'], imports: [...w('merriweather', [400, 700]), ...w('inter', [400, 500, 600])] },
  { id: 'roboto-slab', name: 'Roboto Slab + Roboto', sub: 'Sturdy and practical', heading: '"Roboto Slab", Georgia, serif', body: '"Roboto", system-ui, sans-serif', packages: ['@fontsource/roboto-slab', '@fontsource/roboto'], imports: [...w('roboto-slab', [500, 600, 700]), ...w('roboto', [400, 500, 700])] },
  { id: 'dm-sans', name: 'DM Sans', sub: 'Modern, a little playful', heading: '"DM Sans", system-ui, sans-serif', body: '"DM Sans", system-ui, sans-serif', packages: ['@fontsource/dm-sans'], imports: w('dm-sans', [400, 500, 600, 700]) },
];

export const DEFAULT_THEME: Theme = {
  version: 1,
  colours: { primary: '#2563eb', secondary: '#0f766e', accent: '#f59e0b' },
  shape: { radius: 8, spacing: 16 },
  type: { pair: 'system', headingWeight: 600 },
  tint: 1,
  darkMode: 'auto',
  initials: 'AP',
  logos: { light: null, dark: null, icon: null },
};

export const LOGO_SLOTS = ['light', 'dark', 'icon'] as const;
export type LogoSlot = (typeof LOGO_SLOTS)[number];
export const LOGO_EXTENSIONS = ['svg', 'png', 'webp', 'ico'] as const;
/** Where each logo is saved, under src/. */
export const LOGO_BASENAME: Record<LogoSlot, string> = { light: 'logo', dark: 'logo-dark', icon: 'icon' };
const LOGO_PATH = /^assets\/brand\/(logo|logo-dark|icon)\.(svg|png|webp|ico)$/;

export type Validated = { ok: true; theme: Theme } | { ok: false; error: string };

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Normalises #abc and #AABBCC to #aabbcc. Returns null for anything else. */
export function normaliseHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let v = value.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(v)) v = '#' + [...v.slice(1)].map((c) => c + c).join('');
  return HEX.test(v) ? v.toLowerCase() : null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Checks a theme from the browser or from a file. Nothing outside these rules is ever written into a style file. */
export function validateTheme(input: unknown): Validated {
  if (!isObj(input)) return { ok: false, error: 'The theme is not valid.' };
  const c = isObj(input['colours']) ? input['colours'] : {};
  const primary = normaliseHex(c['primary']);
  const secondary = normaliseHex(c['secondary']);
  const accent = normaliseHex(c['accent']);
  if (!primary || !secondary || !accent) return { ok: false, error: 'Each colour must be a hex colour like #2563eb.' };

  const s = isObj(input['shape']) ? input['shape'] : {};
  const radius = Number(s['radius']);
  const spacing = Number(s['spacing']);
  if (!Number.isInteger(radius) || radius < 0 || radius > 32) return { ok: false, error: 'Corners must be a whole number from 0 to 32.' };
  if (!Number.isInteger(spacing) || spacing < 8 || spacing > 32) return { ok: false, error: 'Spacing must be a whole number from 8 to 32.' };

  const t = isObj(input['type']) ? input['type'] : {};
  const pair = String(t['pair'] ?? '');
  if (!FONT_PAIRS.some((p) => p.id === pair)) return { ok: false, error: 'That font pair is not one of the choices.' };
  const headingWeight = Number(t['headingWeight']);
  if (![400, 500, 600, 700, 800].includes(headingWeight)) return { ok: false, error: 'Heading weight must be 400, 500, 600, 700 or 800.' };

  const tint = Number(input['tint']);
  if (![0, 1, 2].includes(tint)) return { ok: false, error: 'Tint must be 0, 1 or 2.' };
  const darkMode = input['darkMode'];
  if (darkMode !== 'auto' && darkMode !== 'off') return { ok: false, error: 'Dark mode must be auto or off.' };
  const initials = String(input['initials'] ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{1,3}$/.test(initials)) return { ok: false, error: 'Initials are one to three letters or numbers.' };

  const l = isObj(input['logos']) ? input['logos'] : {};
  const logos = {} as Theme['logos'];
  for (const slot of LOGO_SLOTS) {
    const v = l[slot];
    if (v === null || v === undefined || v === '') {
      logos[slot] = null;
    } else if (typeof v === 'string' && LOGO_PATH.test(v)) {
      logos[slot] = v;
    } else {
      return { ok: false, error: `The ${slot} logo path is not valid.` };
    }
  }

  return {
    ok: true,
    theme: { version: 1, colours: { primary, secondary, accent }, shape: { radius, spacing }, type: { pair, headingWeight }, tint: tint as 0 | 1 | 2, darkMode, initials, logos },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Colour maths

const toRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb: number[]): string => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

export function mix(a: string, b: string, t: number): string {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/**
 * The label colour for text on a coloured background: white or near black, whichever reads better. If neither reaches
 * 4.5:1 (some mid-tones), pure black does, because for any colour white or black always reaches at least 4.58:1.
 */
export function inkOn(background: string): string {
  const best = contrast('#ffffff', background) >= contrast('#111111', background) ? '#ffffff' : '#111111';
  return contrast(best, background) >= 4.5 ? best : '#000000';
}

/** Moves a colour towards black or white, a little at a time, until it reaches the contrast on a background. */
export function reach(colour: string, background: string, target: number, towards: 'dark' | 'light'): string {
  let c = colour;
  for (let i = 0; i < 40 && contrast(c, background) < target; i++) c = mix(c, towards === 'dark' ? '#000000' : '#ffffff', 0.06);
  return c;
}

export const RAMP_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
/** Ten shades of a colour, light to dark, with the colour itself at 500. */
export function ramp(hex: string): string[] {
  return [0.92, 0.84, 0.68, 0.5, 0.25, 0, -0.12, -0.28, -0.45, -0.62].map((t) => (t >= 0 ? mix(hex, '#ffffff', t) : mix(hex, '#000000', -t)));
}

// ---------------------------------------------------------------------------------------------------------------------
// The two palettes

export interface Palette {
  background: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  primaryInk: string;
  link: string;
  success: string;
  warning: string;
  danger: string;
}

export function derive(theme: Theme): { light: Palette; dark: Palette } {
  const p = theme.colours.primary;
  const t = [0, 0.03, 0.07][theme.tint];

  const lightBg = '#ffffff';
  const light: Palette = {
    background: lightBg,
    surface: mix('#f6f7fb', p, t * 1.2),
    border: mix('#e5e7eb', p, t * 1.5),
    text: mix('#111827', p, t * 0.8),
    muted: reach(mix('#6b7280', p, t), lightBg, 4.5, 'dark'),
    primary: p,
    primaryInk: inkOn(p),
    link: reach(p, lightBg, 4.5, 'dark'),
    success: reach('#16a34a', lightBg, 4.5, 'dark'),
    warning: reach('#d97706', lightBg, 4.5, 'dark'),
    danger: reach('#dc2626', lightBg, 4.5, 'dark'),
  };

  const darkBg = mix('#0b0d12', p, t * 1.6);
  const darkPrimary = reach(mix(p, '#ffffff', 0.12), darkBg, 3, 'light');
  const dark: Palette = {
    background: darkBg,
    surface: mix('#14181f', p, t * 1.8 + 0.02),
    border: mix('#262c38', p, t * 1.8 + 0.03),
    text: '#e8eaf0',
    muted: reach('#9aa3b2', darkBg, 4.5, 'light'),
    primary: darkPrimary,
    primaryInk: inkOn(darkPrimary),
    link: reach(mix(p, '#ffffff', 0.2), darkBg, 4.5, 'light'),
    success: reach('#22c55e', darkBg, 4.5, 'light'),
    warning: reach('#f59e0b', darkBg, 4.5, 'light'),
    danger: reach('#f87171', darkBg, 4.5, 'light'),
  };
  return { light, dark };
}

export interface ContrastCell {
  foreground: string;
  background: string;
  ratio: number;
  pass: boolean;
}
export interface ContrastRow {
  label: string;
  need: number;
  light: ContrastCell;
  /** Null when dark mode is off. */
  dark: ContrastCell | null;
}

/** Every pair a reader depends on, in both modes, with whether it passes WCAG AA. */
export function contrastRows(theme: Theme): ContrastRow[] {
  const { light, dark } = derive(theme);
  const cell = (foreground: string, background: string, need: number): ContrastCell => {
    const ratio = contrast(foreground, background);
    return { foreground, background, ratio, pass: ratio >= need };
  };
  const pairs: [string, (p: Palette) => [string, string], number][] = [
    ['Body text on the page', (p) => [p.text, p.background], 4.5],
    ['Muted text on the page', (p) => [p.muted, p.background], 4.5],
    ['Button label on primary', (p) => [p.primaryInk, p.primary], 4.5],
    ['Links (primary text)', (p) => [p.link, p.background], 4.5],
    ['Primary as an outline or icon', (p) => [p.primary, p.background], 3],
    ['Success text', (p) => [p.success, p.background], 4.5],
    ['Warning text', (p) => [p.warning, p.background], 4.5],
    ['Danger text', (p) => [p.danger, p.background], 4.5],
  ];
  return pairs.map(([label, pick, need]) => ({
    label,
    need,
    light: cell(...pick(light), need),
    dark: theme.darkMode === 'off' ? null : cell(...pick(dark), need),
  }));
}

/** Plain-words notes about what was adjusted so the theme stays readable. */
export function adjustmentNotes(theme: Theme): string[] {
  const { light, dark } = derive(theme);
  const notes: string[] = [];
  if (light.link !== theme.colours.primary) notes.push(`The link colour in light mode was darkened from ${theme.colours.primary} to ${light.link} to reach 4.5:1.`);
  if (theme.darkMode !== 'off' && dark.primary !== theme.colours.primary) notes.push(`In dark mode the primary colour is lightened to ${dark.primary} so it stands out on the dark background.`);
  if (contrast(theme.colours.primary, '#ffffff') < 3) notes.push('The primary colour is very light, so it will not stand out as an outline or icon on white. Consider a darker shade.');
  return notes;
}

export function fontPair(theme: Theme): FontPair {
  return FONT_PAIRS.find((p) => p.id === theme.type.pair) ?? FONT_PAIRS[0];
}

// ---------------------------------------------------------------------------------------------------------------------
// The files

export interface RenderedFile {
  path: string;
  content: string;
}

const rgbList = (hex: string): string => toRgb(hex).join(', ');

function tokenBlock(p: Palette, indent: string): string {
  const line = (k: string, v: string) => `${indent}${k}: ${v};`;
  return [
    line('--brand-primary', p.primary),
    line('--brand-primary-ink', p.primaryInk),
    line('--brand-link', p.link),
    line('--surface', p.background),
    line('--surface-soft', p.surface),
    line('--border', p.border),
    line('--text', p.text),
    line('--text-muted', p.muted),
    line('--success', p.success),
    line('--warning', p.warning),
    line('--danger', p.danger),
    // Bootstrap 5.3 reads these, so a project that uses it picks the theme up with no other change.
    line('--bs-primary', p.primary),
    line('--bs-primary-rgb', rgbList(p.primary)),
    line('--bs-link-color', p.link),
    line('--bs-link-hover-color', p.link),
    line('--bs-body-bg', p.background),
    line('--bs-body-color', p.text),
    line('--bs-border-color', p.border),
    line('--bs-secondary-color', p.muted),
  ].join('\n');
}

/**
 * The three files Launchpad writes for a theme. `scss` chooses the tokens file for a project whose styles are Sass.
 * The same input always gives the same output.
 */
export function renderFiles(theme: Theme, options: { scss: boolean }): RenderedFile[] {
  const { light, dark } = derive(theme);
  const pair = fontPair(theme);
  const r = theme.shape.radius;
  const tokensPath = options.scss ? 'src/styles/_tokens.scss' : 'src/styles/tokens.css';

  const fontNotes = pair.packages.length
    ? `// Fonts: install ${pair.packages.join(' ')} (npm install ${pair.packages.join(' ')}), then add to your styles:\n${pair.imports.map((i) => `//   @import '${i}';`).join('\n')}\n`
    : '// Fonts: this theme uses system fonts, so nothing needs installing.\n';
  const header = `// Generated by Launchpad from src/brand/theme.json. Change the theme in Launchpad (or edit that file) and apply again.\n${fontNotes}`;

  const root = [
    tokenBlock(light, '  '),
    `  --brand-secondary: ${theme.colours.secondary};`,
    `  --brand-accent: ${theme.colours.accent};`,
    `  --radius: ${r}px;`,
    `  --radius-lg: ${Math.round(r * 1.4)}px;`,
    `  --space: ${theme.shape.spacing}px;`,
    `  --font-heading: ${pair.heading};`,
    `  --font-body: ${pair.body};`,
    `  --heading-weight: ${theme.type.headingWeight};`,
    `  --bs-border-radius: ${r}px;`,
    `  --bs-border-radius-lg: ${Math.round(r * 1.4)}px;`,
    `  --bs-body-font-family: ${pair.body};`,
  ].join('\n');

  let css = `${header}\n:root {\n${root}\n}\n\nh1, h2, h3, h4, h5, h6 {\n  font-family: var(--font-heading);\n  font-weight: var(--heading-weight);\n}\n`;
  if (theme.darkMode !== 'off') {
    css +=
      `\n@media (prefers-color-scheme: dark) {\n  :root:not([data-theme='light']):not([data-bs-theme='light']) {\n${tokenBlock(dark, '    ')}\n  }\n}\n` +
      `\n:root[data-theme='dark'],\n:root[data-bs-theme='dark'] {\n${tokenBlock(dark, '  ')}\n}\n`;
  }

  const ts =
    `// Generated by Launchpad from src/brand/theme.json. The values the theme was made from, for use in code.\n` +
    `export const BRAND = {\n` +
    `  colours: { primary: '${theme.colours.primary}', secondary: '${theme.colours.secondary}', accent: '${theme.colours.accent}' },\n` +
    `  shape: { radius: ${r}, spacing: ${theme.shape.spacing} },\n` +
    `  type: { heading: ${JSON.stringify(pair.heading)}, body: ${JSON.stringify(pair.body)}, headingWeight: ${theme.type.headingWeight} },\n` +
    `  initials: '${theme.initials}',\n` +
    `  logos: ${JSON.stringify(theme.logos)},\n` +
    `} as const;\n`;

  return [
    { path: 'src/brand/theme.json', content: JSON.stringify(theme, null, 2) + '\n' },
    { path: tokensPath, content: css },
    { path: 'src/app/brand/theme.ts', content: ts },
  ];
}

/** The one line that makes the app's styles load the tokens file. */
export function stylesImportLine(scss: boolean): string {
  return scss ? "@use './styles/tokens';" : "@import './styles/tokens.css';";
}

// ---------------------------------------------------------------------------------------------------------------------
// Reading colours from somewhere else

const KEYS: Record<'primary' | 'secondary' | 'accent', string[]> = {
  primary: ['primary', 'primarycolor', 'primarycolour', 'brandprimary', 'primary_color', 'maincolor', 'themecolor'],
  secondary: ['secondary', 'secondarycolor', 'secondarycolour', 'brandsecondary', 'secondary_color'],
  accent: ['accent', 'accentcolor', 'accentcolour', 'brandaccent', 'accent_color', 'highlightcolor'],
};

/** Finds brand colours in a JSON answer. Looks one or two levels down (for example { data: { primaryColor } }). */
export function parseBrandColours(json: unknown): Partial<Theme['colours']> {
  const found: Partial<Theme['colours']> = {};
  const visit = (value: unknown, depth: number): void => {
    if (!isObj(value) || depth > 2) return;
    for (const [key, v] of Object.entries(value)) {
      const k = key.toLowerCase().replace(/[-\s]/g, '');
      for (const slot of ['primary', 'secondary', 'accent'] as const) {
        if (!found[slot] && KEYS[slot].includes(k)) {
          const hex = normaliseHex(v);
          if (hex) found[slot] = hex;
        }
      }
      if (isObj(v)) visit(v, depth + 1);
    }
  };
  visit(json, 0);
  return found;
}
