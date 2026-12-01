import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_THEME,
  LOGO_BASENAME,
  LOGO_EXTENSIONS,
  LOGO_SLOTS,
  type LogoSlot,
  type Theme,
  fontPair,
  normaliseHex,
  parseBrandColours,
  renderFiles,
  stylesImportLine,
  validateTheme,
} from '../../shared/theme-core.ts';
import { applyFiles, type ApplyResult } from './apply.ts';
import { readApiConfig } from './envconfig.ts';
import { resolveInside } from './paths.ts';

/**
 * The project theme. Launchpad writes only fixed files (src/brand/theme.json, the tokens file, src/app/brand/theme.ts,
 * logo files in src/assets/brand, and one import line in the app's styles), always through the same writer as every
 * other change, so each is backed up, listed in History and can be undone. Nothing from the browser becomes a path:
 * the file names come from this file, and every value is checked by validateTheme first.
 */

const MAX_LOGO_BYTES = 1_000_000;
const THEME_FILE = 'src/brand/theme.json';
const BRAND_FETCH_BYTES = 200_000;

export interface LogoUpload {
  slot: LogoSlot;
  filename: string;
  /** The file, base64 encoded. */
  data: string;
}

export interface ThemeFound {
  primary: string | null;
  font: string | null;
  /** Where each thing was found, for "Found in this project". */
  from: string[];
}

export interface ThemeState {
  theme: Theme;
  /** True when src/brand/theme.json exists (the theme was made here before). */
  saved: boolean;
  found: ThemeFound;
  styles: { path: string | null; scss: boolean; imported: boolean };
  /** Which logo files exist right now. */
  logos: Record<LogoSlot, boolean>;
  /** A suggested address for brand settings, from the project's API settings. Empty when there is none. */
  brandUrl: string;
}

export interface PlannedThemeFile {
  path: string;
  action: 'create' | 'update' | 'unchanged';
  /** Text, or base64 for a picture. */
  content: string;
  encoding: 'utf8' | 'base64';
  /** The current text of the file, for the diff. Null for a new file or a picture. */
  existing: string | null;
  note?: string;
}

export interface ThemePlan {
  files: PlannedThemeFile[];
  /** What to install for the fonts, if anything. */
  fonts: { packages: string[]; imports: string[] };
  /** Reasons a logo was refused, and similar. */
  problems: string[];
}

function read(root: string, rel: string): string | null {
  try {
    return fs.readFileSync(resolveInside(root, rel), 'utf8');
  } catch {
    return null;
  }
}

/** The app's main styles file. Sass and plain CSS are supported. Anything else gets no automatic import line. */
export function stylesEntry(root: string): { path: string | null; scss: boolean } {
  if (fs.existsSync(path.join(root, 'src', 'styles.scss'))) return { path: 'src/styles.scss', scss: true };
  if (fs.existsSync(path.join(root, 'src', 'styles.css'))) return { path: 'src/styles.css', scss: false };
  return { path: null, scss: fs.existsSync(path.join(root, 'src', 'styles')) ? !fs.readdirSync(path.join(root, 'src', 'styles')).some((f) => f.endsWith('.css')) : true };
}

function detectFound(root: string): ThemeFound {
  const found: ThemeFound = { primary: null, font: null, from: [] };
  const candidates = ['src/styles.scss', 'src/styles.css', 'src/styles/_variables.scss', 'src/styles/variables.scss', 'src/styles/_theme.scss'];
  for (const rel of candidates) {
    const text = read(root, rel);
    if (!text) continue;
    const colour = /--(?:ck-|brand-|bs-)?primary(?:-color)?\s*:\s*(#[0-9a-fA-F]{3,6})\b/.exec(text) ?? /\$primary\s*:\s*(#[0-9a-fA-F]{3,6})\b/.exec(text);
    const hex = colour ? normaliseHex(colour[1]) : null;
    if (hex && !found.primary) {
      found.primary = hex;
      found.from.push(`primary colour ${hex} in ${rel}`);
    }
    const family = /font-family\s*:\s*['"]?([A-Za-z][A-Za-z ]{2,30})['"]?\s*[,;]/.exec(text);
    if (family && !found.font && !/^(system|sans|serif|var|inherit)/i.test(family[1])) {
      found.font = family[1].trim();
      found.from.push(`font ${found.font} in ${rel}`);
    }
  }
  const index = read(root, 'src/index.html');
  const link = index ? /fonts\.googleapis\.com\/css2?\?family=([A-Za-z+]+)/.exec(index) : null;
  if (link && !found.font) {
    found.font = link[1].replace(/\+/g, ' ');
    found.from.push(`font ${found.font} in src/index.html`);
  }
  return found;
}

/** A suggestion for where brand settings live: the project's query address plus /brand-settings. */
function suggestBrandUrl(root: string, projectName: string): string {
  try {
    const { config } = readApiConfig(root, projectName);
    const base = config.envs.development.queryUrl || config.envs.development.commandUrl || config.envs.production.queryUrl || '';
    return base ? base.replace(/\/+$/, '') + '/brand-settings' : '';
  } catch {
    return '';
  }
}

export function readThemeState(root: string, projectName: string): ThemeState {
  let theme: Theme = DEFAULT_THEME;
  let saved = false;
  const text = read(root, THEME_FILE);
  if (text) {
    try {
      const v = validateTheme(JSON.parse(text));
      if (v.ok) {
        theme = v.theme;
        saved = true;
      }
    } catch {
      /* a file that is not valid JSON counts as no theme */
    }
  }
  const entry = stylesEntry(root);
  const styles = entry.path ? read(root, entry.path) : null;
  const logos = { light: false, dark: false, icon: false } as Record<LogoSlot, boolean>;
  for (const slot of LOGO_SLOTS) {
    const p = theme.logos[slot];
    logos[slot] = !!p && fs.existsSync(path.join(root, 'src', p));
  }
  return {
    theme,
    saved,
    found: detectFound(root),
    styles: { path: entry.path, scss: entry.scss, imported: !!styles && /styles\/tokens/.test(styles) },
    logos,
    brandUrl: suggestBrandUrl(root, projectName),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Logos

function startsWith(bytes: Buffer, signature: number[], offset = 0): boolean {
  return signature.every((b, i) => bytes[offset + i] === b);
}

/** Checks a logo is really the kind of picture its name says, is small, and (for SVG) carries no script. */
export function checkLogo(upload: LogoUpload): { ok: true; extension: string; bytes: Buffer } | { ok: false; error: string } {
  const extension = path.extname(upload.filename).slice(1).toLowerCase();
  if (!(LOGO_EXTENSIONS as readonly string[]).includes(extension)) return { ok: false, error: `${upload.filename}: use an SVG, PNG, WebP or ICO file.` };
  if (upload.slot === 'icon' && extension === 'webp') return { ok: false, error: 'The icon should be an SVG, PNG or ICO file.' };
  if (!/^[A-Za-z0-9+/=\s]*$/.test(upload.data)) return { ok: false, error: `${upload.filename}: the file could not be read.` };
  const bytes = Buffer.from(upload.data, 'base64');
  if (!bytes.length) return { ok: false, error: `${upload.filename}: the file is empty.` };
  if (bytes.length > MAX_LOGO_BYTES) return { ok: false, error: `${upload.filename}: more than 1 MB.` };
  if (extension === 'png' && !startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return { ok: false, error: `${upload.filename} is not a PNG file.` };
  if (extension === 'webp' && !(startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8))) return { ok: false, error: `${upload.filename} is not a WebP file.` };
  if (extension === 'ico' && !startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) return { ok: false, error: `${upload.filename} is not an ICO file.` };
  if (extension === 'svg') {
    const text = bytes.toString('utf8');
    if (!/<svg[\s>]/i.test(text)) return { ok: false, error: `${upload.filename} is not an SVG file.` };
    if (/<script|javascript:|\son\w+\s*=|<foreignObject|<iframe|<embed/i.test(text)) return { ok: false, error: `${upload.filename} contains scripts or embedded content, so it was refused.` };
  }
  return { ok: true, extension, bytes };
}

// ---------------------------------------------------------------------------------------------------------------------
// Plan and apply

/**
 * What applying would do, file by file, without writing anything. Logo uploads are checked and become part of the
 * theme (the file name is chosen here, never taken from the upload). `includeStyles` adds the one import line.
 */
export function planTheme(root: string, input: unknown, uploads: LogoUpload[], includeStyles: boolean): { ok: true; theme: Theme; plan: ThemePlan } | { ok: false; error: string } {
  const valid = validateTheme(input);
  if (!valid.ok) return valid;
  const theme: Theme = { ...valid.theme, logos: { ...valid.theme.logos } };
  const problems: string[] = [];
  const files: PlannedThemeFile[] = [];

  const entry = stylesEntry(root);
  const seen = new Set<LogoSlot>();
  for (const up of uploads) {
    if (seen.has(up.slot)) {
      problems.push(`Two files were given for the ${up.slot} logo. The first is used.`);
      continue;
    }
    seen.add(up.slot);
    const checked = checkLogo(up);
    if (!checked.ok) {
      problems.push(checked.error);
      continue;
    }
    const rel = `assets/brand/${LOGO_BASENAME[up.slot]}.${checked.extension}`;
    theme.logos[up.slot] = rel;
    const abs = `src/${rel}`;
    const existed = fs.existsSync(path.join(root, abs));
    files.push({ path: abs, action: existed ? 'update' : 'create', content: checked.bytes.toString('base64'), encoding: 'base64', existing: null, note: `${up.slot === 'icon' ? 'Icon' : up.slot === 'dark' ? 'Logo for dark backgrounds' : 'Logo'} · ${Math.max(1, Math.round(checked.bytes.length / 1024))} KB` });
  }

  const rendered = renderFiles(theme, { scss: entry.scss });
  const text: PlannedThemeFile[] = rendered.map((f) => {
    const existing = read(root, f.path);
    const action = existing === null ? 'create' : existing === f.content ? 'unchanged' : 'update';
    return { path: f.path, action, content: f.content, encoding: 'utf8', existing };
  });
  files.unshift(...text);

  if (includeStyles && entry.path) {
    const current = read(root, entry.path) ?? '';
    if (!/styles\/tokens/.test(current)) {
      files.push({ path: entry.path, action: 'update', content: `${stylesImportLine(entry.scss)}\n${current}`, encoding: 'utf8', existing: current, note: 'One line added at the top so the app loads the theme.' });
    }
  }

  const pair = fontPair(theme);
  return { ok: true, theme, plan: { files, fonts: { packages: pair.packages, imports: pair.imports }, problems } };
}

export function applyTheme(root: string, input: unknown, uploads: LogoUpload[], includeStyles: boolean): { ok: true; result: ApplyResult; theme: Theme; plan: ThemePlan } | { ok: false; error: string } {
  const planned = planTheme(root, input, uploads, includeStyles);
  if (!planned.ok) return planned;
  if (planned.plan.problems.length && uploads.length && planned.plan.problems.length >= uploads.length && planned.plan.files.every((f) => f.action === 'unchanged')) {
    return { ok: false, error: planned.plan.problems[0] };
  }
  const changing = planned.plan.files.filter((f) => f.action !== 'unchanged');
  if (!changing.length) return { ok: false, error: 'The project already has this theme. Nothing to write.' };
  const result = applyFiles(
    root,
    changing.map((f) => ({ path: f.path, content: f.content, encoding: f.encoding })),
    { request: 'Theme', summary: 'Applied the brand theme: colours, shape, type and logos.' },
  );
  return { ok: true, result, theme: planned.theme, plan: planned.plan };
}

// ---------------------------------------------------------------------------------------------------------------------
// Brand colours from the project's API

export type FetchLike = typeof fetch;

/**
 * Reads brand colours from an address (GET). Only http and https, never a link-local address, a short wait, a small
 * answer. The API key and tenant headers from the project's settings are sent only when the address is on the same
 * server as that API, so a typed address cannot be used to send a key somewhere else.
 */
export async function fetchBrandColours(root: string, projectName: string, url: string, fetchFn: FetchLike = fetch): Promise<{ ok: true; colours: Partial<Theme['colours']>; url: string } | { ok: false; error: string }> {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return { ok: false, error: 'That is not a full address.' };
  }
  if (!/^https?:$/.test(target.protocol)) return { ok: false, error: 'Only http and https addresses can be used.' };
  if (/^169\.254\./.test(target.hostname)) return { ok: false, error: 'That address is not allowed.' };

  const headers: Record<string, string> = { accept: 'application/json' };
  try {
    const { config } = readApiConfig(root, projectName);
    const env = config.envs.development;
    const own = [env.queryUrl, env.commandUrl, env.authUrl].filter(Boolean).map((u) => {
      try {
        return new URL(u).origin;
      } catch {
        return '';
      }
    });
    if (own.includes(target.origin)) {
      if (env.apiKey) headers[config.apiKeyHeader] = env.apiKey;
      if (env.tenantId) headers[config.tenantHeader] = env.tenantId;
    }
  } catch {
    /* no API settings, so no headers */
  }

  try {
    const res = await fetchFn(target, { method: 'GET', headers, signal: AbortSignal.timeout(8000), redirect: 'manual' });
    if (res.status >= 300) return { ok: false, error: res.status === 401 || res.status === 403 ? 'The API refused the request (401 or 403). It may need a signed-in user.' : `The API answered ${res.status}.` };
    const textBody = await res.text();
    if (textBody.length > BRAND_FETCH_BYTES) return { ok: false, error: 'The answer was too large to be brand settings.' };
    const colours = parseBrandColours(JSON.parse(textBody));
    if (!colours.primary && !colours.secondary && !colours.accent) return { ok: false, error: 'The API answered, but no brand colours were found in it (looked for primary, secondary and accent as hex colours).' };
    return { ok: true, colours, url: target.toString() };
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return { ok: false, error: timedOut ? 'No answer within 8 seconds.' : e instanceof SyntaxError ? 'The API answered, but not with JSON.' : 'Could not connect. Check the address and your network or VPN.' };
  }
}
