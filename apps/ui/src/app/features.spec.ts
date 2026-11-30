import { describe, expect, it } from 'vitest';
import { formatElapsed } from './chat';
import { apiProblems, copyEnv, envIsEmpty, signInPrompt, urlProblem } from './api-form';
import type { ApiConfig, EnvSettings } from './models';
import { EDIT_ACTIONS, canPreview } from './pages-panel';
import { previewAddress } from './preview.service';
import { editPrompt } from './workspace';

const env = (patch: Partial<EnvSettings> = {}): EnvSettings => ({
  authUrl: '',
  commandUrl: '',
  queryUrl: '',
  aliases: [],
  apiKey: '',
  tenantId: '',
  applicationUrl: '',
  microsoftClientId: '',
  ...patch,
});

const config = (patch: Partial<ApiConfig> = {}): ApiConfig => ({
  version: 1,
  projectName: 'demo',
  apiKeyHeader: 'x-api-key',
  tenantHeader: 'x-tenant-id',
  portalTypeId: 1,
  authMethod: 'ck-auth',
  loginRoute: '/login',
  homeRoute: '/',
  envs: { development: env(), uat: env(), production: env() },
  ...patch,
});

describe('the preview address', () => {
  it('joins the server address and a route with exactly one slash', () => {
    expect(previewAddress('http://localhost:4300', '/customers')).toBe('http://localhost:4300/customers');
    expect(previewAddress('http://localhost:4300/', 'customers')).toBe('http://localhost:4300/customers');
    expect(previewAddress('http://localhost:4300', '/')).toBe('http://localhost:4300/');
    expect(previewAddress('http://localhost:4300', null)).toBe('http://localhost:4300/');
  });

  it('only previews a page whose address can be opened on its own', () => {
    expect(canPreview({ route: '/customers' })).toBe(true);
    expect(canPreview({ route: '/customers/:id' })).toBe(false);
    expect(canPreview({ route: null })).toBe(false);
  });
});

describe('the API settings form', () => {
  it('accepts empty addresses (an environment not set up yet) and full http or https ones', () => {
    expect(urlProblem('')).toBeNull();
    expect(urlProblem('https://api.example.com/v1/')).toBeNull();
    expect(urlProblem('ftp://x')).not.toBeNull();
    expect(urlProblem("https://x/'; alert(1)")).not.toBeNull();
    expect(urlProblem('api.example.com')).not.toBeNull();
  });

  it('finds every mistake in plain words, naming the environment', () => {
    expect(apiProblems(config())).toEqual([]);
    const bad = config({
      apiKeyHeader: 'x api key',
      loginRoute: 'login',
      envs: {
        development: env({ queryUrl: 'nope', aliases: [{ name: 'payments', url: '' }, { name: 'payments', url: '' }, { name: 'query', url: '' }, { name: 'Bad Name', url: '' }] }),
        uat: env(),
        production: env({ tenantId: 'a\nb' }),
      },
    });
    const problems = apiProblems(bad);
    expect(problems.some((p) => /API key header/.test(p))).toBe(true);
    expect(problems.some((p) => /login address/.test(p))).toBe(true);
    expect(problems.some((p) => /Development, query address/.test(p))).toBe(true);
    expect(problems.some((p) => /two aliases are called "payments"/.test(p))).toBe(true);
    expect(problems.some((p) => /"query" is already used/.test(p))).toBe(true);
    expect(problems.some((p) => /"Bad Name"/.test(p))).toBe(true);
    expect(problems.some((p) => /Production: the API key and the tenant id should be one line/.test(p))).toBe(true);
  });

  it('knows an empty environment, and starts another from a copy', () => {
    expect(envIsEmpty(env())).toBe(true);
    const dev = env({ authUrl: 'https://a/', apiKey: 'k', tenantId: 't', aliases: [{ name: 'payments', url: 'https://m/' }], applicationUrl: 'http://localhost:4200/' });
    expect(envIsEmpty(dev)).toBe(false);
    const fresh = copyEnv(dev, { keepAddresses: false });
    expect(fresh).toMatchObject({ authUrl: '', apiKey: 'k', tenantId: 't', applicationUrl: '' });
    expect(fresh.aliases).toEqual([{ name: 'payments', url: '' }]);
    expect(copyEnv(dev, { keepAddresses: true }).authUrl).toBe('https://a/');
    dev.aliases[0].name = 'changed';
    expect(fresh.aliases[0].name).toBe('payments'); // a copy, not the same list
  });

  it('asks for the sign-in pages in the way that matches the chosen method', () => {
    const ck = signInPrompt(config({ authMethod: 'ck-auth' }))!;
    expect(ck).toMatch(/CoreKit auth \(ck-auth\)/);
    expect(ck).toMatch(/\/login/);
    expect(ck).toMatch(/never type any of them/);
    expect(signInPrompt(config({ authMethod: 'bearer' }))).toMatch(/interceptor/);
    expect(signInPrompt(config({ authMethod: 'none' }))).toBeNull();
  });
});

describe('changing an existing page', () => {
  const page = { name: 'Customer list', className: 'CustomerListComponent', route: '/customers', files: ['src/app/c/c.ts', 'src/app/c/c.html'] };

  it('names the page and its files so the assistant reads them first, and asks for the smallest change', () => {
    const text = editPrompt(page, ' Add a search box ');
    expect(text).toContain('"Customer list"');
    expect(text).toContain('CustomerListComponent');
    expect(text).toContain('route /customers');
    expect(text).toContain('src/app/c/c.ts, src/app/c/c.html');
    expect(text).toContain('What I want: Add a search box');
    expect(text).toMatch(/Keep everything that is not mentioned working/);
    expect(text).toMatch(/Propose only the files that need to change/);
  });

  it('says so when the page is not routed', () => {
    expect(editPrompt({ ...page, route: null }, 'x')).toContain('not routed');
  });

  it('offers ready-made changes that are each a clear instruction', () => {
    expect(EDIT_ACTIONS.length).toBeGreaterThanOrEqual(6);
    for (const a of EDIT_ACTIONS) {
      expect(a.label.length).toBeGreaterThan(3);
      expect(a.text.length).toBeGreaterThan(30);
    }
    expect(EDIT_ACTIONS.some((a) => /accessib/i.test(a.label))).toBe(true);
  });
});

describe('how long the assistant has been working', () => {
  it('shows seconds, then minutes and seconds', () => {
    expect(formatElapsed(0)).toBe('0 s');
    expect(formatElapsed(45.9)).toBe('45 s');
    expect(formatElapsed(60)).toBe('1 min 00 s');
    expect(formatElapsed(125)).toBe('2 min 05 s');
    expect(formatElapsed(-3)).toBe('0 s');
  });
});
