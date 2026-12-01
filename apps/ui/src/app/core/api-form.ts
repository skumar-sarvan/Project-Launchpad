import type { ApiConfig, EnvName, EnvSettings } from './models';

export const ENV_LABELS: Record<EnvName, string> = { development: 'Development', uat: 'UAT', production: 'Production' };
export const ENV_ORDER: EnvName[] = ['development', 'uat', 'production'];

const URL_OK = /^https?:\/\/[^\s'"`\\]+$/i;
const HEADER_OK = /^[A-Za-z][A-Za-z0-9-]{0,40}$/;
const ALIAS_OK = /^[a-z][A-Za-z0-9]{0,29}$/;
const ROUTE_OK = /^\/[\w\-/]{0,60}$/;

/** Mistakes in one address. Empty is fine (the environment is just not set up yet). */
export function urlProblem(url: string): string | null {
  const v = url.trim();
  if (!v) return null;
  return URL_OK.test(v) ? null : 'Use a full address that starts with http:// or https://.';
}

/**
 * Everything wrong with the settings, in plain words, so the page can say so before anything is sent.
 * The server checks the same things again and is the one that decides.
 */
export function apiProblems(cfg: ApiConfig): string[] {
  const out: string[] = [];
  if (!HEADER_OK.test(cfg.apiKeyHeader)) out.push('The API key header name should be letters, numbers and dashes (for example x-api-key).');
  if (!HEADER_OK.test(cfg.tenantHeader)) out.push('The tenant header name should be letters, numbers and dashes (for example x-tenant-id).');
  if (!ROUTE_OK.test(cfg.loginRoute)) out.push('The login address should start with a slash (for example /login).');
  if (!ROUTE_OK.test(cfg.homeRoute)) out.push('The home address should start with a slash (for example /).');
  if (!Number.isInteger(cfg.portalTypeId) || cfg.portalTypeId < 0 || cfg.portalTypeId > 999) out.push('The portal type should be a whole number.');
  for (const env of ENV_ORDER) {
    const e: EnvSettings = cfg.envs[env];
    const name = ENV_LABELS[env];
    for (const [label, value] of [['auth', e.authUrl], ['command', e.commandUrl], ['query', e.queryUrl], ['application', e.applicationUrl]] as const) {
      const p = urlProblem(value);
      if (p) out.push(`${name}, ${label} address: ${p}`);
    }
    const seen = new Set<string>();
    for (const a of e.aliases) {
      if (!ALIAS_OK.test(a.name)) out.push(`${name}: the alias "${a.name || '(empty)'}" should start with a lower case letter and use only letters and numbers.`);
      else if (['auth', 'command', 'query'].includes(a.name)) out.push(`${name}: "${a.name}" is already used by a main API. Choose another alias name.`);
      else if (seen.has(a.name)) out.push(`${name}: two aliases are called "${a.name}".`);
      seen.add(a.name);
      const p = urlProblem(a.url);
      if (p) out.push(`${name}, alias ${a.name}: ${p}`);
    }
    if (/[\r\n]/.test(e.apiKey) || /[\r\n]/.test(e.tenantId)) out.push(`${name}: the API key and the tenant id should be one line.`);
  }
  return out;
}

/** True when an environment has nothing filled in. */
export function envIsEmpty(e: EnvSettings): boolean {
  return !e.authUrl && !e.commandUrl && !e.queryUrl && !e.aliases.length && !e.apiKey && !e.tenantId;
}

/** A copy of one environment's settings, to start another from (the addresses usually differ, so they are cleared when asked). */
export function copyEnv(from: EnvSettings, options: { keepAddresses: boolean }): EnvSettings {
  return {
    authUrl: options.keepAddresses ? from.authUrl : '',
    commandUrl: options.keepAddresses ? from.commandUrl : '',
    queryUrl: options.keepAddresses ? from.queryUrl : '',
    aliases: from.aliases.map((a) => ({ name: a.name, url: options.keepAddresses ? a.url : '' })),
    apiKey: from.apiKey,
    tenantId: from.tenantId,
    applicationUrl: '',
    microsoftClientId: from.microsoftClientId,
  };
}

/** The request that asks the assistant to build the sign-in pages once the settings are in the project. */
export function signInPrompt(cfg: Pick<ApiConfig, 'authMethod' | 'loginRoute' | 'homeRoute'>): string | null {
  if (cfg.authMethod === 'none') return null;
  if (cfg.authMethod === 'ck-auth') {
    return (
      `Build the sign-in pages for this project with CoreKit auth (ck-auth): a login page at ${cfg.loginRoute}, forgot password and reset password pages, and the route guards (guest pages for sign-in, signed-in pages for everything else). ` +
      'Read the ck-auth guide and reference pages first. Provide ck-auth in the app if it is not provided yet. Read src/environments/environment.ts for the API addresses and keys, and never type any of them into a page. ' +
      `After sign-in the user goes to ${cfg.homeRoute}. Ask me only what the guide and the environment file do not answer.`
    );
  }
  return (
    `Build a sign-in page at ${cfg.loginRoute} that signs in with a bearer token against the auth API in src/environments/environment.ts (apiAuthUrl). ` +
    'Keep the token in a service, add an HTTP interceptor that sends the token, the API key header and the tenant header on every call, and a guard for signed-in pages. ' +
    'Never type an address or key into a page. Ask me only what the environment file does not answer.'
  );
}
