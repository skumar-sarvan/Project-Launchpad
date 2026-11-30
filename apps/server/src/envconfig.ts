import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/**
 * The API settings of a project: for each environment (development, UAT, production) the auth, command and query API
 * addresses, any extra named API addresses (aliases), the API key header, the tenant id and how the app signs in.
 * They are written as the project's environment files, in the shape the CoreKit auth package (ck-auth) expects,
 * and as one JSON file that this page reads back. These are the values a browser app sends anyway, so they are
 * not secrets. Never put a server secret in them.
 */

export const ENV_NAMES = ['development', 'uat', 'production'] as const;
export type EnvName = (typeof ENV_NAMES)[number];

const ENV_FILE: Record<EnvName, string> = {
  development: 'environment.ts',
  uat: 'environment.uat.ts',
  production: 'environment.prod.ts',
};

const urlOrEmpty = z
  .string()
  .max(500)
  .transform((v) => v.trim())
  .refine((v) => v === '' || /^https?:\/\/[^\s'"`\\]+$/i.test(v), 'Use a full address that starts with http:// or https://.')
  .transform((v) => (v && !v.endsWith('/') ? `${v}/` : v));

const plainText = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.trim())
    .refine((v) => !/[\r\n\u0000]/.test(v), 'Use one line of plain text.');

export const AliasSchema = z.object({
  name: z.string().regex(/^[a-z][A-Za-z0-9]{0,29}$/, 'Start with a lower case letter and use only letters and numbers (for example payments).'),
  url: urlOrEmpty,
});

export const EnvSettingsSchema = z.object({
  authUrl: urlOrEmpty,
  commandUrl: urlOrEmpty,
  queryUrl: urlOrEmpty,
  aliases: z.array(AliasSchema).max(12),
  apiKey: plainText(300),
  tenantId: plainText(100),
  /** Where the app itself is served (the redirect address for sign-in with Microsoft). */
  applicationUrl: urlOrEmpty.default(''),
  /** Microsoft client id, only for sign-in with Microsoft. Leave empty otherwise. */
  microsoftClientId: plainText(80).default(''),
});

export const ApiConfigSchema = z
  .object({
    version: z.literal(1).default(1),
    projectName: plainText(80),
    /** The header the API key is sent in. */
    apiKeyHeader: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,40}$/, 'Use letters, numbers and dashes (for example x-api-key).'),
    tenantHeader: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,40}$/, 'Use letters, numbers and dashes (for example x-tenant-id).'),
    portalTypeId: z.number().int().min(0).max(999),
    /** How the app signs in: with the CoreKit auth package (ck-auth), with its own bearer-token login, or not at all. */
    authMethod: z.enum(['ck-auth', 'bearer', 'none']),
    loginRoute: z.string().regex(/^\/[\w\-/]{0,60}$/, 'Start with a slash (for example /login).'),
    homeRoute: z.string().regex(/^\/[\w\-/]{0,60}$/, 'Start with a slash (for example /).').default('/'),
    envs: z.object({ development: EnvSettingsSchema, uat: EnvSettingsSchema, production: EnvSettingsSchema }),
  })
  .superRefine((cfg, ctx) => {
    for (const env of ENV_NAMES) {
      const names = cfg.envs[env].aliases.map((a) => a.name);
      if (new Set(names).size !== names.length) ctx.addIssue({ code: 'custom', message: `Two aliases in ${env} have the same name.`, path: ['envs', env, 'aliases'] });
      const reserved = names.filter((n) => ['auth', 'command', 'query'].includes(n));
      if (reserved.length) ctx.addIssue({ code: 'custom', message: `"${reserved[0]}" is already used by the main APIs. Choose another alias name.`, path: ['envs', env, 'aliases'] });
    }
  });
export type ApiConfig = z.infer<typeof ApiConfigSchema>;
export type EnvSettings = z.infer<typeof EnvSettingsSchema>;

const emptyEnv = (): EnvSettings => ({ authUrl: '', commandUrl: '', queryUrl: '', aliases: [], apiKey: '', tenantId: '', applicationUrl: '', microsoftClientId: '' });

export function defaultApiConfig(projectName: string): ApiConfig {
  return {
    version: 1,
    projectName: projectName.slice(0, 80),
    apiKeyHeader: 'x-api-key',
    tenantHeader: 'x-tenant-id',
    portalTypeId: 1,
    authMethod: 'ck-auth',
    loginRoute: '/login',
    homeRoute: '/',
    envs: { development: emptyEnv(), uat: emptyEnv(), production: emptyEnv() },
  };
}

const JSON_FILE = 'src/environments/launchpad-api.json';

export function readApiConfig(root: string, projectName: string): { config: ApiConfig; saved: boolean } {
  const file = path.join(root, JSON_FILE);
  try {
    const parsed = ApiConfigSchema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')));
    if (parsed.success) return { config: parsed.data, saved: true };
  } catch {
    /* no file yet, or not readable: start from the default */
  }
  return { config: defaultApiConfig(projectName), saved: false };
}

/* ------------------------------------------------------------------------------------------------ */

const lit = (v: string | number | boolean) => JSON.stringify(v);

function renderModel(): string {
  return `/** Shape shared by every environment file, so a missing value is a compile error. Written by Launchpad (API page). */
export interface AppEnvironment {
  production: boolean;
  /** development, uat or production */
  appEnv: string;
  projectName: string;
  /** Sign-in service (login, refresh token, password flows). Also called apiAuthUrl by the CoreKit auth package. */
  apiAuthUrl: string;
  /** Writes (commands). */
  commandUrl: string;
  /** Reads (queries). */
  queryUrl: string;
  /** Other APIs by name, for example aliases['payments']. */
  aliases: Record<string, string>;
  /** Header name and value sent on every request. It identifies the app. It is not a secret. */
  apiKey: string;
  apiAuthentication: { header: string; key: string };
  /** Sent in the tenant header, and as the tenant on login. */
  tenantId: string;
  tenantHeader: string;
  portalTypeId: number;
  loginRoute: string;
  homeRoute: string;
  forgotPasswordRoute: string;
  /** Where the app is served. Used by sign-in with Microsoft. */
  applicationUrl: string;
  /** Optional social sign-in ids. Empty means that sign-in is off. */
  microsoftClientId: string;
  googleClientId: string;
  facebookAppId: string;
  defaultImageUrl: string;
  authMethod: 'ck-auth' | 'bearer' | 'none';
}
`;
}

function renderEnv(cfg: ApiConfig, env: EnvName): string {
  const e = cfg.envs[env];
  const aliases = e.aliases.length ? `{\n${e.aliases.map((a) => `    ${lit(a.name)}: ${lit(a.url)},`).join('\n')}\n  }` : '{}';
  const exportName = 'environment';
  return `import type { AppEnvironment } from './environment.model';

/** ${env === 'development' ? 'Development. The default for ng serve and ng build.' : env === 'uat' ? 'UAT. Replaces environment.ts in the "uat" configuration (angular.json).' : 'Production. Replaces environment.ts in the "production" configuration (angular.json).'} Written by Launchpad (API page). */
export const ${exportName}: AppEnvironment = {
  production: ${lit(env === 'production')},
  appEnv: ${lit(env)},
  projectName: ${lit(cfg.projectName)},
  apiAuthUrl: ${lit(e.authUrl)},
  commandUrl: ${lit(e.commandUrl)},
  queryUrl: ${lit(e.queryUrl)},
  aliases: ${aliases},
  apiKey: ${lit(e.apiKey)},
  apiAuthentication: { header: ${lit(cfg.apiKeyHeader)}, key: ${lit(e.apiKey)} },
  tenantId: ${lit(e.tenantId)},
  tenantHeader: ${lit(cfg.tenantHeader)},
  portalTypeId: ${lit(cfg.portalTypeId)},
  loginRoute: ${lit(cfg.loginRoute)},
  homeRoute: ${lit(cfg.homeRoute)},
  forgotPasswordRoute: '/forgot-password',
  applicationUrl: ${lit(e.applicationUrl)},
  microsoftClientId: ${lit(e.microsoftClientId)},
  googleClientId: '',
  facebookAppId: '',
  defaultImageUrl: '',
  authMethod: ${lit(cfg.authMethod)},
};
`;
}

export interface PlannedFile {
  path: string;
  content: string;
  action: 'create' | 'update' | 'unchanged';
}

/** The files that would be written, and what each would do. Nothing is written. */
export function planApiFiles(root: string, cfg: ApiConfig): PlannedFile[] {
  const files: { path: string; content: string }[] = [
    { path: 'src/environments/environment.model.ts', content: renderModel() },
    ...ENV_NAMES.map((env) => ({ path: `src/environments/${ENV_FILE[env]}`, content: renderEnv(cfg, env) })),
    { path: JSON_FILE, content: `${JSON.stringify(cfg, null, 2)}\n` },
  ];
  return files.map((f) => {
    const abs = path.join(root, f.path);
    const existing = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
    return { ...f, action: existing === null ? 'create' : existing === f.content ? 'unchanged' : 'update' };
  });
}

/**
 * Makes sure angular.json can build and serve each environment: "uat" and "production" swap in their own environment
 * file, and "serve" has a matching setup for each. Only adds what is missing. Never lowers or removes anything.
 */
export function wireEnvironmentBuilds(root: string): { changed: boolean; note: string } {
  const file = path.join(root, 'angular.json');
  if (!fs.existsSync(file)) return { changed: false, note: 'There is no angular.json, so the build setups were not added.' };
  const json = JSON.parse(fs.readFileSync(file, 'utf8')) as { projects?: Record<string, any> };
  const entry = Object.entries(json.projects ?? {}).find(([, p]) => p?.architect?.build);
  if (!entry) return { changed: false, note: 'No application build was found in angular.json.' };
  const [name, project] = entry;
  const build = project.architect.build;
  build.configurations ??= {};
  const serve = (project.architect.serve ??= {});
  serve.configurations ??= {};
  let changed = false;

  const swap = (withFile: string) => ({ replace: 'src/environments/environment.ts', with: `src/environments/${withFile}` });
  const ensureReplacement = (conf: string, withFile: string, base: Record<string, unknown>) => {
    const existing = (build.configurations[conf] ??= { ...base });
    const list: { replace: string; with: string }[] = (existing.fileReplacements ??= []);
    if (!list.some((r) => r.replace === 'src/environments/environment.ts')) {
      list.push(swap(withFile));
      changed = true;
    }
  };
  ensureReplacement('uat', 'environment.uat.ts', { optimization: false, extractLicenses: false, sourceMap: true });
  ensureReplacement('production', 'environment.prod.ts', {});
  if (!build.configurations['development']) {
    build.configurations['development'] = { optimization: false, extractLicenses: false, sourceMap: true };
    changed = true;
  }
  for (const conf of ['development', 'uat', 'production']) {
    if (!serve.configurations[conf]) {
      serve.configurations[conf] = { buildTarget: `${name}:build:${conf}` };
      changed = true;
    }
  }
  if (changed) fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
  return { changed, note: changed ? 'Added the "uat" and "production" setups to angular.json.' : 'angular.json already has the environment setups.' };
}

/** Writes the environment files and wires angular.json. Paths are fixed, so nothing outside the project can be reached. */
export function writeApiConfig(root: string, cfg: ApiConfig): { files: PlannedFile[]; wiring: string } {
  const plan = planApiFiles(root, cfg);
  for (const f of plan) {
    if (f.action === 'unchanged') continue;
    const abs = path.join(root, f.path);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, f.content, 'utf8');
  }
  return { files: plan, wiring: wireEnvironmentBuilds(root).note };
}

/* ------------------------------------------------------------------------------------------------ */

export interface EndpointResult {
  url: string;
  ok: boolean;
  status: number | null;
  ms: number | null;
  message: string;
}

/** Link-local addresses (cloud metadata services) are never contacted. */
function blockedHost(host: string): boolean {
  return /^169\.254\./.test(host);
}

/**
 * Checks that an address answers, from this computer, sending the API key and tenant headers a real call would.
 * Any HTTP answer counts as reachable (a 401 or 404 still proves the address and the network are right).
 */
export async function testEndpoint(
  url: string,
  headers: Record<string, string>,
  fetchFn: typeof fetch = fetch,
): Promise<EndpointResult> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { url, ok: false, status: null, ms: null, message: 'That is not a full address.' };
  }
  if (!/^https?:$/.test(parsed.protocol)) return { url, ok: false, status: null, ms: null, message: 'Only http and https addresses can be checked.' };
  if (blockedHost(parsed.hostname)) return { url, ok: false, status: null, ms: null, message: 'That address is not allowed.' };
  const started = Date.now();
  try {
    const res = await fetchFn(parsed, { method: 'GET', headers, signal: AbortSignal.timeout(8000), redirect: 'manual' });
    const ms = Date.now() - started;
    const note =
      res.status < 300
        ? 'Reachable.'
        : res.status === 401 || res.status === 403
          ? 'Reachable. It refused the request (401 or 403), which is normal without a signed-in user, but check the API key and tenant if every call is refused.'
          : res.status === 404
            ? 'Reachable. This exact address has no page (404), which is usual for the base address of an API.'
            : res.status < 400
              ? 'Reachable (it redirects).'
              : `Reachable, but the server answered ${res.status}.`;
    return { url, ok: res.status < 500, status: res.status, ms, message: note };
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return { url, ok: false, status: null, ms: null, message: timedOut ? 'No answer within 8 seconds.' : 'Could not connect. Check the address and your network or VPN.' };
  }
}
