import { ImagesSchema, MAX_IMAGE_BYTES, checkImages, type ImageInput } from './images.ts';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { Agent, type AgentEvent } from './agent.ts';
import { scanProjectAccessibility } from './a11y.ts';
import { type AutoLearnResult, autoLearnProject } from './autolearn.ts';
import type { ClaudeCodeAgent, ClaudeCodePlanner } from './claude-agent.ts';
import type { ClaudeInfo } from './claudecode.ts';
import { DevServers, PreviewError } from './devserver.ts';
import type { McpHub } from './mcp.ts';
import { ApiConfigSchema, planApiFiles, readApiConfig, testEndpoint, writeApiConfig } from './envconfig.ts';
import { scanPages } from './pages.ts';
import { checkSkillUpdates } from './skillupdates.ts';
import { applyFiles, HistoryError, listHistory, redoChange, undoChange } from './apply.ts';
import { API_LEVEL, VERSION } from './config.ts';
import { projectChecks } from './check.ts';
import { type LearnEvent, buildDraft, listCandidates, summariseSource, toView } from './learn.ts';
import { ScanError } from './libscan.ts';
import { PlanSchema, readPlan, setPageStatus, tidyPlan, writePlan } from './plan.ts';
import type { Guard } from './guard.ts';
import type { Knowledge } from './knowledge.ts';
import type { ModelCaller } from './modelcall.ts';
import type { Planner, PlannerEvent } from './planner.ts';
import { type SkillPack, SkillError, type SkillStore, setProjectSkill, libraryPacks } from './skills.ts';
import { PickerBusy, PickerUnavailable, pickFolder } from './pick.ts';
import { ProjectError, inspectProject, projectBrief } from './project.ts';
import { applyTheme, fetchBrandColours, planTheme, readThemeState } from './theme.ts';
import type { Runner } from './runner.ts';
import { CK_MODULES, type LibraryChoice, RECOMMENDED_ANGULAR, SetupError, checkBuild, createProject, installPackages, repairProject, setupCk, signInCoreKit, type SetupEvent } from './scaffold.ts';
import type { SettingsStore } from './secrets.ts';
import { SessionStore } from './sessions.ts';

export interface ClaudeServices {
  agent: ClaudeCodeAgent;
  planner: ClaudeCodePlanner;
  /** Writes a skill guide through Claude Code. */
  guide: (system: string, material: string, signal?: AbortSignal) => Promise<unknown>;
  hub: McpHub;
  /** What is installed and whether it is signed in. Remembered for a short while unless `force` is set. */
  status: (force?: boolean) => Promise<ClaudeInfo>;
  /** Signs in with Claude Code's own sign-in, and reports each step. */
  login: (emit: (e: SetupEvent) => void, signal: AbortSignal) => Promise<void>;
}

export interface AppDeps {
  skills: SkillStore;
  /** Plans new projects with the developer. */
  planner: Planner;
  /** Calls Claude for the skill teacher. */
  caller: ModelCaller;
  settings: SettingsStore;
  knowledge: Knowledge;
  guard: Guard;
  agent: Agent;
  uiDist: string;
  /** Runs npm and the Angular tool. A fake in tests. */
  runner: Runner;
  /** The assistant through Claude Code, when it is set up. Without it the API key is the only way. */
  claude?: ClaudeServices;
  /** Runs the projects' dev servers for the preview. A fake runner is used in tests. */
  preview?: DevServers;
  /** Opens the computer's folder window. A fake in tests. */
  pick?: typeof pickFolder;
  /** Fixed in tests. A random value is made for each run otherwise. */
  token?: string;
}

/** Claude Code's model names. The first (empty) uses whatever Claude Code is set to use. */
export const CC_MODELS = [
  { id: '', label: "Claude Code's own default" },
  { id: 'sonnet', label: 'Sonnet (faster, uses less of your plan)' },
  { id: 'opus', label: 'Opus (most capable, uses more of your plan)' },
  { id: 'haiku', label: 'Haiku (fastest, simple pages only)' },
];

/** Models offered in Settings. The first is the default. Any model id can also be typed in. */
export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (default)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (faster, lower cost)' },
  { id: 'claude-fable-5-2', label: 'Claude Fable 5.2 (most capable, highest cost)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fastest, simple pages only)' },
];

const PathBody = z.object({ path: z.string() });
const ChangeBody = z.object({ path: z.string(), id: z.string().max(80).optional() });
const SettingsBody = z.object({
  apiKey: z.string().max(500).optional(),
  model: z.string().max(100).optional(),
  provider: z.enum(['auto', 'claude-code', 'api']).optional(),
  autoLearn: z.boolean().optional(),
  ccModel: z.string().max(100).regex(/^[A-Za-z0-9._\-\[\]]*$/).optional(),
});
/** The message with its checked pictures. Pictures with no words get a plain sentence, so the assistant knows what to do with them. */
function withPictures<T extends { text?: string }>(body: T, images: ImageInput[]): T & { images?: ImageInput[] } {
  if (!images.length) return { ...body, images: undefined };
  return { ...body, text: body.text?.trim() ? body.text : 'Please look at the attached picture.', images };
}
const MessageBody = z.object({
  text: z.string().max(20_000).optional(),
  answer: z.object({ toolUseId: z.string(), content: z.string().max(50_000) }).optional(),
  quick: z.boolean().optional(),
  /** Pictures (base64) to show the assistant. Checked by checkImages: real type, size and count. */
  images: ImagesSchema.optional(),
});
const SourceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('package'), projectPath: z.string().min(1), package: z.string().min(1).max(214) }),
  z.object({ type: z.literal('docs'), path: z.string().min(1), package: z.string().max(214).optional() }),
  z.object({ type: z.literal('project'), path: z.string().min(1) }),
]);
const SourceBody = z.object({ source: SourceSchema });
const DraftBody = z.object({ source: SourceSchema, name: z.string().max(80).optional(), strict: z.boolean().optional(), useAi: z.boolean().optional() });
const SaveBody = z.object({ draftId: z.string(), name: z.string().max(80).optional(), guide: z.string().max(80_000).optional(), strict: z.boolean().optional() });
const FolderBody = z.object({ folder: z.string().min(1) });
const ProjectSkillBody = z.object({ path: z.string().min(1), id: z.string().min(1).max(60), enabled: z.boolean() });
const PlanCreateBody = z.object({ folder: z.string().min(1), subfolder: z.boolean(), plan: PlanSchema, modules: z.array(z.string().max(30)).max(20).optional() });
const PreviewBody = z.object({ path: z.string().min(1), configuration: z.enum(['development', 'uat', 'production']).optional() });
const ApiConfigBody = z.object({ path: z.string().min(1), config: ApiConfigSchema });
const ApiTestBody = z.object({
  url: z.string().min(1).max(500),
  apiKeyHeader: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,40}$/),
  apiKey: z.string().max(300).optional(),
  tenantHeader: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,40}$/),
  tenantId: z.string().max(100).optional(),
});
const ThemeBody = z.object({
  path: z.string().min(1),
  theme: z.unknown(),
  logos: z.array(z.object({ slot: z.enum(['light', 'dark', 'icon']), filename: z.string().min(1).max(120), data: z.string().max(1_500_000) })).max(3).optional(),
  includeStyles: z.boolean().optional(),
});
const BrandBody = z.object({ path: z.string().min(1), url: z.string().max(500).optional() });
const PageStatusBody = z.object({ path: z.string().min(1), pageId: z.string().max(60), status: z.enum(['todo', 'built']) });
const PickBody = z.object({ start: z.string().max(1000).optional() });
const CreateBody = z.object({
  path: z.string().min(1),
  name: z.string().min(1).max(60),
  angularVersion: z.string().min(1).max(20),
  subfolder: z.boolean(),
  modules: z.array(z.string().max(30)).max(20).optional(),
});
const ApplyBody = z.object({ toolUseId: z.string(), paths: z.array(z.string()).min(1), acknowledgeErrors: z.boolean().optional() });
const RejectBody = z.object({ toolUseId: z.string(), reason: z.string().max(2000).optional() });

export function createApp(deps: AppDeps) {
  const token = deps.token ?? crypto.randomBytes(24).toString('hex');
  const sessions = new SessionStore();
  /** Skills that have been read and written but not yet saved, waiting for the developer's review. */
  const drafts = new Map<string, Awaited<ReturnType<typeof buildDraft>>>();
  const app = express();
  app.disable('x-powered-by');
  const smallJson = express.json({ limit: '2mb' });
  const themeJson = express.json({ limit: '6mb' });
  // A message with pictures: up to MAX_IMAGES of MAX_IMAGE_BYTES each, as base64.
  const imageJson = express.json({ limit: `${Math.ceil((MAX_IMAGE_BYTES * 4 * 4) / 3 / 1024 / 1024) + 2}mb` });
  app.use((req, res, next) => (req.path.startsWith('/mcp/') ? next() : req.path.startsWith('/api/projects/theme/') ? themeJson(req, res, next) : /^\/api\/(sessions|plans)\/[^/]+\/messages$/.test(req.path) ? imageJson(req, res, next) : smallJson(req, res, next)));

  // Only this machine may talk to the server. This also blocks DNS-rebinding from other websites.
  app.use((req, res, next) => {
    const host = (req.headers.host ?? '').replace(/:\d+$/, '');
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) {
      res.status(403).send('Launchpad only accepts requests from this computer.');
      return;
    }
    next();
  });

  // Claude Code calls Launchpad's tools here. Each run has its own secret address. Files can be large, so the limit is higher.
  app.post('/mcp/:run/:secret', express.json({ limit: '30mb' }), async (req, res) => {
    if (!deps.claude) {
      res.status(404).end();
      return;
    }
    const out = await deps.claude.hub.handle(String(req.params['run']), String(req.params['secret']), req.body);
    if (out.body === undefined) res.status(out.status).end();
    else res.status(out.status).json(out.body);
  });

  const api = express.Router();
  api.use((req, res, next) => {
    const sent = String(req.headers['x-launchpad-token'] ?? '');
    const a = Buffer.from(sent);
    const b = Buffer.from(token);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Missing or wrong Launchpad token. Reload the page.' });
      return;
    }
    next();
  });

  const parse = <T extends z.ZodType>(schema: T, body: unknown, res: Response): z.infer<T> | null => {
    const r = schema.safeParse(body);
    if (!r.success) {
      res.status(400).json({ error: 'That request was not valid.', details: z.prettifyError(r.error) });
      return null;
    }
    return r.data;
  };

  type Assistant = { ok: true; kind: 'claude-code' | 'api' } | { ok: false; message: string };

  /** Which way the assistant can be reached right now: Claude Code (the developer's own sign-in) first, then an API key. */
  async function resolveAssistant(force = false): Promise<Assistant> {
    const provider = deps.settings.getProvider();
    const info = deps.claude ? await deps.claude.status(force) : null;
    const codeOk = !!info && info.found && info.signedIn !== false;
    const keyOk = !!deps.settings.getApiKey();
    if (provider === 'api') return keyOk ? { ok: true, kind: 'api' } : { ok: false, message: 'Add your Claude API key in Settings, or switch to Claude Code.' };
    if (provider === 'claude-code') return codeOk ? { ok: true, kind: 'claude-code' } : { ok: false, message: info?.message ?? 'Claude Code is not set up. Open Settings.' };
    if (codeOk) return { ok: true, kind: 'claude-code' };
    if (keyOk) return { ok: true, kind: 'api' };
    return { ok: false, message: info?.message ?? 'Connect Claude Code in Settings to start.' };
  }

  async function settingsView(force: boolean) {
    const assistant = await resolveAssistant(force);
    const claude = deps.claude ? await deps.claude.status(force) : null;
    return { ...deps.settings.publicSettings(), models: MODELS, ccModels: CC_MODELS, claude, assistant: assistant.ok ? { ready: true, kind: assistant.kind, message: assistant.kind === 'claude-code' ? (claude?.message ? `The assistant uses Claude Code. ${claude.message}` : 'The assistant uses Claude Code.') : 'The assistant uses your API key.' } : { ready: false, kind: null, message: assistant.message } };
  }

  // Launchpad reports on itself, so the wizard can say plainly whether it is ready.
  api.get('/health', async (_req, res) => {
    const s = deps.settings.publicSettings();
    const assistant = await resolveAssistant();
    const skillMissing = deps.knowledge.check();
    res.json({
      version: VERSION,
      apiLevel: API_LEVEL,
      model: s.model,
      hasKey: s.hasKey,
      assistantReady: assistant.ok,
      skillMissing,
      ckVersion: skillMissing.length ? null : deps.knowledge.ckVersion(),
      controlPages: skillMissing.length ? 0 : deps.knowledge.controlNames().length,
      recommendedAngular: RECOMMENDED_ANGULAR,
    });
  });

  api.get('/settings', async (req, res) => {
    res.json(await settingsView(req.query['check'] === '1'));
  });

  api.put('/settings', async (req, res) => {
    const body = parse(SettingsBody, req.body, res);
    if (!body) return;
    deps.settings.save(body);
    res.json(await settingsView(true));
  });

  api.post('/projects/inspect', (req, res) => {
    const body = parse(PathBody, req.body, res);
    if (!body) return;
    try {
      const info = inspectProject(body.path, deps.skills.detectNames());
      const used = deps.skills.forProject(info.root);
      res.json({ ...info, files: info.files.slice(0, 60), checks: projectChecks(info, used), skills: used.map(skillSummary) });
    } catch (e) {
      sendProjectError(res, e);
    }
  });

  // Opens the computer's own folder window and waits for the developer to choose. Closing the tab closes the window.
  api.post('/fs/pick', async (req, res) => {
    const body = parse(PickBody, req.body ?? {}, res);
    if (!body) return;
    const ac = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) ac.abort();
    });
    try {
      const chosen = await (deps.pick ?? pickFolder)({ title: 'Choose your project folder', start: body.start }, { signal: ac.signal });
      if (!res.writableEnded) res.json({ path: chosen });
    } catch (e) {
      if (res.writableEnded || ac.signal.aborted) return;
      const status = e instanceof PickerBusy ? 409 : e instanceof PickerUnavailable ? 501 : 500;
      res.status(status).json({ error: e instanceof Error ? e.message : 'The folder window could not open.' });
    }
  });

  // Creates an Angular project in an empty folder (or a new folder inside a folder that has files), then adds the CK controls.
  // First-run sign-in to Claude Code. Runs Claude Code's own sign-in, and says whether it worked.
  api.post('/claude/login', async (_req, res) => {
    if (!deps.claude) {
      res.status(404).json({ error: 'Claude Code is not available in this copy of Launchpad.' });
      return;
    }
    await streamSetup(res, (emit, signal) => deps.claude!.login(emit, signal));
  });

  // The CoreKit modules a new project can include, for the checklist.
  api.get('/ck-modules', (_req, res) => {
    res.json({ modules: CK_MODULES });
  });

  api.post('/projects/create', async (req, res) => {
    const body = parse(CreateBody, req.body, res);
    if (!body) return;
    await streamSetup(res, (emit, signal) => createProject(body, { run: deps.runner }, emit, signal));
  });

  // Adds the CK controls to an Angular project that does not have them, or finishes a project that stopped part-way.
  api.post('/projects/setup-ck', async (req, res) => {
    const body = parse(PathBody, req.body, res);
    if (!body) return;
    let root: string;
    try {
      root = inspectProject(body.path).root;
    } catch (e) {
      sendProjectError(res, e);
      return;
    }
    await streamSetup(res, (emit, signal) => setupCk(root, { run: deps.runner }, emit, signal));
  });

  // Installs the packages of a project that was opened without node_modules.
  api.post('/projects/install', async (req, res) => {
    const body = parse(PathBody, req.body, res);
    if (!body) return;
    let root: string;
    try {
      root = inspectProject(body.path).root;
    } catch (e) {
      sendProjectError(res, e);
      return;
    }
    await streamSetup(res, (emit, signal) => installPackages(root, { run: deps.runner }, emit, signal));
  });

  // "Fix the project": puts back what Launchpad sets up (CK wiring, styles, size limits) and builds again.
  api.post('/projects/repair', async (req, res) => {
    const body = parse(PathBody, req.body, res);
    if (!body) return;
    let root: string;
    try {
      root = inspectProject(body.path).root;
    } catch (e) {
      sendProjectError(res, e);
      return;
    }
    await streamSetup(res, (emit, signal) => repairProject(root, { run: deps.runner }, emit, signal));
  });

  // Signs the developer in to the CoreKit feed with Microsoft's own tool, then checks it worked. The login stays in the
  // developer's user npm settings. It is never read by Launchpad and never written to the project.
  api.post('/projects/ck-login', async (req, res) => {
    const body = parse(PathBody, req.body, res);
    if (!body) return;
    let root: string;
    try {
      root = inspectProject(body.path).root;
    } catch (e) {
      sendProjectError(res, e);
      return;
    }
    await streamSetup(res, (emit, signal) => signInCoreKit(root, { run: deps.runner }, emit, signal));
  });

  api.get('/projects/history', (req, res) => {
    try {
      const info = inspectProject(String(req.query['path'] ?? ''));
      res.json({ history: listHistory(info.root) });
    } catch (e) {
      sendProjectError(res, e);
    }
  });

  // Undoes one change (the one named, or the latest).
  api.post('/projects/undo', (req, res) => {
    const body = parse(ChangeBody, req.body, res);
    if (!body) return;
    try {
      const info = inspectProject(body.path);
      const result = undoChange(info.root, body.id);
      if (!result) {
        res.status(404).json({ error: 'There is nothing to undo.' });
        return;
      }
      res.json(result);
    } catch (e) {
      if (e instanceof HistoryError) res.status(409).json({ error: e.message });
      else sendProjectError(res, e);
    }
  });

  // Puts back a change that was undone (the one named, or the one undone last).
  api.post('/projects/redo', (req, res) => {
    const body = parse(ChangeBody, req.body, res);
    if (!body) return;
    try {
      const info = inspectProject(body.path);
      const result = redoChange(info.root, body.id);
      if (!result) {
        res.status(404).json({ error: 'There is nothing to redo.' });
        return;
      }
      res.json(result);
    } catch (e) {
      if (e instanceof HistoryError) res.status(409).json({ error: e.message });
      else sendProjectError(res, e);
    }
  });

  /** What the assistant is told about the project's API settings. Values of keys are never included. */
  function apiNotes(root: string, name: string): string[] {
    const { config, saved } = readApiConfig(root, name);
    if (!saved) return ['API settings: none yet. If a page needs an API, use a project service and tell the developer to fill in the API screen in Launchpad (it writes src/environments). Never type an address or a key into a page.'];
    const env = config.envs.development;
    const aliases = env.aliases.map((x) => x.name);
    return [
      'API settings (written by the Launchpad API screen into src/environments: environment.ts for development, environment.uat.ts, environment.prod.ts, launchpad-api.json). Read environment.ts before calling an API. Never type an address, key or tenant id into a page or service.',
      `- Reads use environment.queryUrl, writes use environment.commandUrl, sign-in uses environment.apiAuthUrl${aliases.length ? `, other APIs by name: ${aliases.map((n) => `environment.aliases['${n}']`).join(', ')}` : ''}.`,
      `- The API key goes in the "${config.apiKeyHeader}" header and the tenant id in the "${config.tenantHeader}" header (the values are in the environment).`,
      `- Sign-in method: ${config.authMethod === 'ck-auth' ? 'CoreKit auth (ck-auth). Use its skill for login, forgot password and route guards.' : config.authMethod === 'bearer' ? 'a bearer token the app keeps itself.' : 'none.'} Login route: ${config.loginRoute}.`,
    ];
  }

  api.post('/sessions', async (req, res) => {
    const body = parse(PathBody, req.body, res);
    if (!body) return;
    try {
      const info = inspectProject(body.path, deps.skills.detectNames());
      // Learn how the project is written (code only, no Claude), so the assistant follows it from the first request.
      const house: AutoLearnResult = deps.settings.getAutoLearn() ? await autoLearnProject(info.root, deps.skills) : { status: 'skipped', skillId: null, pages: 0, files: 0, ai: false };
      const used = deps.skills.forProject(info.root);
      const session = sessions.create(info.root, projectBrief(info, libraryPacks(used).map((p) => ({ name: p.manifest.name, package: p.manifest.library?.package ?? null })), apiNotes(info.root, info.name)), used);
      res.json({ sessionId: session.id, project: { ...info, files: info.files.slice(0, 60) }, skills: used.map(skillSummary), house });
    } catch (e) {
      sendProjectError(res, e);
    }
  });

  // The conversation. The reply is a stream of events (Server-Sent Events) so the page can show progress.
  api.post('/sessions/:id/messages', async (req, res) => {
    const session = sessions.get(String(req.params['id']));
    if (!session) {
      res.status(404).json({ error: 'This session has ended. Open the project again.' });
      return;
    }
    const body = parse(MessageBody, req.body, res);
    if (!body) return;
    const pictures = checkImages(body.images);
    if (!pictures.ok) {
      res.status(400).json({ error: pictures.message });
      return;
    }
    if (session.busy) {
      res.status(409).json({ error: 'Launchpad is still working on the last message.' });
      return;
    }
    const assistant = await resolveAssistant();
    if (!assistant.ok) {
      res.status(400).json({ error: assistant.message });
      return;
    }
    if (pictures.images.length && assistant.kind !== 'claude-code') {
      res.status(400).json({ error: 'Pictures need the assistant to run through Claude Code. Remove the pictures, or open Settings.' });
      return;
    }

    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
    const stopPing = keepAlive(res);
    const ac = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) ac.abort(); // the browser went away
    });
    const emit = (e: AgentEvent) => {
      if (!res.writableEnded && !res.destroyed) res.write(`data: ${JSON.stringify(e)}\n\n`);
    };

    session.busy = true;
    try {
      if (assistant.kind === 'claude-code' && deps.claude) await deps.claude.agent.runTurn(session, withPictures(body, pictures.images), emit, ac.signal);
      else await deps.agent.runTurn(session, withPictures(body, pictures.images), emit, ac.signal);
    } finally {
      stopPing();
      session.busy = false;
      res.end();
    }
  });

  api.post('/sessions/:id/apply', (req, res) => {
    const session = sessions.get(String(req.params['id']));
    const body = parse(ApplyBody, req.body, res);
    if (!session || !body) {
      if (!session) res.status(404).json({ error: 'This session has ended. Open the project again.' });
      return;
    }
    const proposal = session.proposals.get(body.toolUseId);
    if (!proposal) {
      res.status(404).json({ error: 'That proposal is no longer available.' });
      return;
    }
    if (proposal.findings.some((f) => f.level === 'error') && !body.acknowledgeErrors) {
      res.status(409).json({ error: 'The checks found errors in this proposal. Confirm that you want to apply it anyway.' });
      return;
    }
    // Files come from the server's own copy, never from the browser.
    const chosen = new Set(body.paths);
    const files = proposal.files.filter((f) => chosen.has(f.path) && f.action !== 'unchanged');
    if (!files.length) {
      res.status(400).json({ error: 'No files were selected.' });
      return;
    }
    const result = applyFiles(session.root, files, { request: session.firstRequest, summary: proposal.summary });
    const notApplied = proposal.files.filter((f) => !result.written.includes(f.path)).map((f) => f.path);
    if (session.pending?.toolUseId === body.toolUseId) {
      session.resolution =
        `The developer applied ${result.written.length} file(s): ${result.written.join(', ') || 'none'}.` +
        (notApplied.length ? ` Not applied: ${notApplied.join(', ')}.` : '') +
        (result.skipped.length ? ` Skipped: ${result.skipped.map((s) => `${s.path} (${s.reason})`).join('; ')}.` : '');
    }
    res.json(result);
  });

  api.post('/sessions/:id/reject', (req, res) => {
    const session = sessions.get(String(req.params['id']));
    const body = parse(RejectBody, req.body, res);
    if (!session || !body) {
      if (!session) res.status(404).json({ error: 'This session has ended. Open the project again.' });
      return;
    }
    if (session.pending?.toolUseId === body.toolUseId) {
      session.resolution = `The developer did not apply this proposal.${body.reason ? ` Their reason: ${body.reason}` : ''}`;
    }
    res.json({ ok: true });
  });

  /* ------------------------------------------------------------------------------------------ */
  /* Skills: what Launchpad knows about each UI library, and teaching it a new one */

  const projectRootOf = (p: unknown): string | null => {
    if (typeof p !== 'string' || !p.trim()) return null;
    try {
      const abs = path.resolve(p.trim().replace(/^["']|["']$/g, ''));
      return fs.existsSync(abs) && fs.statSync(abs).isDirectory() ? fs.realpathSync(abs) : null;
    } catch {
      return null;
    }
  };

  api.get('/skills', (req, res) => {
    const root = projectRootOf(req.query['path']);
    const used = new Set(root ? deps.skills.forProject(root).map((p) => p.id) : []);
    res.json({ hasProject: !!root, skills: deps.skills.list().map((p) => ({ ...skillSummary(p), usedHere: used.has(p.id) })) });
  });

  // The libraries a project has installed, so the developer can pick one to teach Launchpad.
  api.get('/skills/candidates', (req, res) => {
    const root = projectRootOf(req.query['path']);
    if (!root) {
      res.status(400).json({ error: 'Open a project first, or teach Launchpad from a folder of docs.' });
      return;
    }
    const taught = new Set(deps.skills.detectNames());
    res.json({ candidates: listCandidates(root).map((c) => ({ ...c, taught: taught.has(c.name) })) });
  });

  api.post('/skills/scan', (req, res) => {
    const body = parse(SourceBody, req.body, res);
    if (!body) return;
    try {
      res.json(summariseSource(body.source));
    } catch (e) {
      sendLearnError(res, e);
    }
  });

  // Reads the library and writes a draft skill for the developer to review. Nothing is saved yet.
  api.post('/skills/draft', async (req, res) => {
    const body = parse(DraftBody, req.body, res);
    if (!body) return;
    const assistant = await resolveAssistant();
    await streamJob<LearnEvent>(
      res,
      async (emit, signal) => {
        const draft = await buildDraft(
          body.source,
          { name: body.name, strict: body.strict, useAi: body.useAi ?? true },
          { caller: deps.caller, hasKey: assistant.ok, codeGuide: assistant.ok && assistant.kind === 'claude-code' ? deps.claude?.guide : undefined },
          emit,
          signal,
        );
        drafts.set(draft.draftId, draft);
        while (drafts.size > 8) drafts.delete(drafts.keys().next().value as string);
        emit({ type: 'draft', draft: toView(draft) });
      },
      (e) => ({ type: 'failed', message: learnMessage(e) }),
    );
  });

  api.post('/skills/save', (req, res) => {
    const body = parse(SaveBody, req.body, res);
    if (!body) return;
    const draft = drafts.get(body.draftId);
    if (!draft) {
      res.status(404).json({ error: 'That draft has expired. Teach the library again.' });
      return;
    }
    try {
      const manifest = { ...draft.manifest, name: body.name?.trim() || draft.manifest.name, strict: body.strict ?? draft.manifest.strict };
      const pack = deps.skills.saveLearned({ manifest, guide: body.guide ?? draft.guide, inventory: draft.inventory, reference: draft.reference });
      drafts.delete(body.draftId);
      res.json(skillSummary(pack));
    } catch (e) {
      res.status(e instanceof SkillError ? 400 : 500).json({ error: e instanceof Error ? e.message : 'Could not save the skill.' });
    }
  });

  api.post('/skills/import', (req, res) => {
    const body = parse(FolderBody, req.body, res);
    if (!body) return;
    try {
      res.json(skillSummary(deps.skills.importSkill(path.resolve(body.folder))));
    } catch (e) {
      res.status(e instanceof SkillError ? 400 : 500).json({ error: e instanceof Error ? e.message : 'Could not import the skill.' });
    }
  });

  // Before "/skills/:id", or "updates" would be taken for a skill's name.
  api.get('/skills/updates', async (req, res) => {
    const root = projectRootOf(req.query['path']);
    if (!root) {
      res.status(400).json({ error: 'Open a project first.' });
      return;
    }
    const online = req.query['online'] === '1';
    res.json({ updates: await checkSkillUpdates(root, deps.skills.forProject(root), { online, run: deps.runner }), online });
  });

  api.get('/skills/:id', (req, res) => {
    const pack = deps.skills.get(String(req.params['id']));
    if (!pack) {
      res.status(404).json({ error: 'That skill was not found.' });
      return;
    }
    const entries = pack.catalogue();
    res.json({
      skill: skillSummary(pack),
      guide: pack.guide(),
      entries: entries.slice(0, 600),
      moreEntries: Math.max(0, entries.length - 600),
      docs: pack.docNames().slice(0, 300),
    });
  });

  api.delete('/skills/:id', (req, res) => {
    try {
      res.json({ removed: deps.skills.remove(String(req.params['id'])) });
    } catch (e) {
      res.status(e instanceof SkillError ? 400 : 500).json({ error: e instanceof Error ? e.message : 'Could not remove the skill.' });
    }
  });

  api.post('/skills/:id/export', (req, res) => {
    const body = parse(FolderBody, req.body, res);
    if (!body) return;
    try {
      res.json({ path: deps.skills.exportSkill(String(req.params['id']), path.resolve(body.folder)) });
    } catch (e) {
      res.status(e instanceof SkillError ? 400 : 500).json({ error: e instanceof Error ? e.message : 'Could not export the skill.' });
    }
  });

  // Turns a skill on or off for one project, whether or not its package switches it on by itself.
  api.post('/projects/skills', (req, res) => {
    const body = parse(ProjectSkillBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    if (!root || !deps.skills.get(body.id)) {
      res.status(400).json({ error: 'That project or skill was not found.' });
      return;
    }
    setProjectSkill(root, body.id, body.enabled);
    res.json({ skills: deps.skills.forProject(root).map(skillSummary) });
  });

  /* ------------------------------------------------------------------------------------------ */
  /* Planning a new project */

  api.post('/plans', (_req, res) => {
    res.json({ sessionId: sessions.createPlan().id });
  });

  api.post('/plans/:id/messages', async (req, res) => {
    const session = sessions.get(String(req.params['id']));
    if (!session || session.kind !== 'plan') {
      res.status(404).json({ error: 'This planning session has ended. Start again.' });
      return;
    }
    const body = parse(MessageBody, req.body, res);
    if (!body) return;
    const pictures = checkImages(body.images);
    if (!pictures.ok) {
      res.status(400).json({ error: pictures.message });
      return;
    }
    if (session.busy) {
      res.status(409).json({ error: 'Launchpad is still working on the last message.' });
      return;
    }
    const assistant = await resolveAssistant();
    if (!assistant.ok) {
      res.status(400).json({ error: `${assistant.message} Or use the quick start without AI.` });
      return;
    }
    if (pictures.images.length && assistant.kind !== 'claude-code') {
      res.status(400).json({ error: 'Pictures need the assistant to run through Claude Code. Remove the pictures, or open Settings.' });
      return;
    }
    session.busy = true;
    try {
      await streamJob<PlannerEvent>(
        res,
        (emit, signal) => (assistant.kind === 'claude-code' && deps.claude ? deps.claude.planner.runTurn(session, withPictures(body, pictures.images), emit, signal) : deps.planner.runTurn(session, withPictures(body, pictures.images), emit, signal)),
        (e) => ({ type: 'error', message: e instanceof Error ? e.message : 'Something went wrong.' }),
      );
    } finally {
      session.busy = false;
    }
  });

  // Creates the project from the plan (as edited by the developer), then saves the plan into it.
  api.post('/plans/create', async (req, res) => {
    const body = parse(PlanCreateBody, req.body, res);
    if (!body) return;
    const plan = tidyPlan(body.plan);
    const lib = libraryFor(plan.library);
    if (!lib) {
      res.status(400).json({ error: `Launchpad does not know a library called "${plan.library}".` });
      return;
    }
    await streamSetup(res, async (emit, signal) => {
      let saved = false;
      const withPlan = (e: SetupEvent) => {
        if (!saved && (e.type === 'done' || (e.type === 'failed' && e.root)) && e.root && fs.existsSync(path.join(e.root, 'package.json'))) {
          try {
            writePlan(e.root, plan, lib.name);
            saved = true;
            if (e.type === 'done') e.notes.push('Saved the project plan to docs/PROJECT-PLAN.md');
          } catch {
            if (e.type === 'done') e.warnings.push('The project plan could not be saved.');
          }
        }
        emit(e);
      };
      await createProject({ path: body.folder, name: plan.name, angularVersion: plan.angularVersion, subfolder: body.subfolder, library: lib.choice, modules: body.modules }, { run: deps.runner }, withPlan, signal);
    });
  });


  /* ------------------------------------------------------------------------------------------------ */
  /* Preview: the project's own dev server */

  const preview = deps.preview ?? new DevServers({ run: deps.runner });

  api.get('/preview', (req, res) => {
    const root = projectRootOf(req.query['path']);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    res.json(preview.status(root));
  });

  api.post('/preview/start', async (req, res) => {
    const body = parse(PreviewBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    try {
      res.json(await preview.start(root, { configuration: body.configuration }));
    } catch (e) {
      if (e instanceof PreviewError) res.status(409).json({ error: e.message, code: e.code });
      else res.status(500).json({ error: e instanceof Error ? e.message : 'The preview could not start.' });
    }
  });

  api.post('/preview/stop', (req, res) => {
    const body = parse(PathBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    res.json(root ? preview.stop(root) : { state: 'stopped', url: null, port: null, configuration: null, message: null, buildOk: null, log: [] });
  });

  /* ------------------------------------------------------------------------------------------------ */
  /* API settings (environments), pages, accessibility, skill updates */

  api.get('/projects/api-config', (req, res) => {
    const root = projectRootOf(req.query['path']);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    const info = inspectProject(root);
    const { config, saved } = readApiConfig(root, info.name);
    res.json({ config, saved, files: planApiFiles(root, config).map((f) => ({ path: f.path, action: f.action })) });
  });

  // What writing the settings would do, without doing it.
  api.post('/projects/api-config/plan', (req, res) => {
    const body = parse(ApiConfigBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    res.json({ files: planApiFiles(root, body.config) });
  });

  api.put('/projects/api-config', (req, res) => {
    const body = parse(ApiConfigBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    try {
      const done = writeApiConfig(root, body.config);
      res.json({ files: done.files.map((f) => ({ path: f.path, action: f.action })), wiring: done.wiring });
    } catch (e) {
      res.status(500).json({ error: e instanceof Error ? e.message : 'Could not write the settings.' });
    }
  });

  api.post('/projects/api-config/test', async (req, res) => {
    const body = parse(ApiTestBody, req.body, res);
    if (!body) return;
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body.apiKey) headers[body.apiKeyHeader] = body.apiKey;
    if (body.tenantId) headers[body.tenantHeader] = body.tenantId;
    res.json(await testEndpoint(body.url, headers));
  });

  /* ---- Theme: brand colours, shape, type and logos ---- */

  api.get('/projects/theme', (req, res) => {
    const root = projectRootOf(req.query['path']);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    res.json(readThemeState(root, inspectProject(root).name));
  });

  // What applying would write, file by file, without writing anything.
  api.post('/projects/theme/plan', (req, res) => {
    const body = parse(ThemeBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    const planned = planTheme(root, body.theme, body.logos ?? [], body.includeStyles ?? true);
    if (!planned.ok) {
      res.status(400).json({ error: planned.error });
      return;
    }
    // A picture is not echoed back: only its size, for the review list.
    const files = planned.plan.files.map((f) => (f.encoding === 'base64' ? { ...f, content: '' } : f));
    res.json({ theme: planned.theme, plan: { ...planned.plan, files } });
  });

  api.post('/projects/theme/apply', (req, res) => {
    const body = parse(ThemeBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    const done = applyTheme(root, body.theme, body.logos ?? [], body.includeStyles ?? true);
    if (!done.ok) {
      res.status(400).json({ error: done.error });
      return;
    }
    res.json({ result: done.result, theme: done.theme, problems: done.plan.problems, fonts: done.plan.fonts });
  });

  // Reads brand colours from the project's API (or an address the developer typed). Nothing is written.
  api.post('/projects/theme/brand', async (req, res) => {
    const body = parse(BrandBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    const info = inspectProject(root);
    const url = body.url?.trim() || readThemeState(root, info.name).brandUrl;
    if (!url) {
      res.status(400).json({ error: 'There is no API address to ask. Set one on the API screen, or type the address of the brand settings.' });
      return;
    }
    const out = await fetchBrandColours(root, info.name, url);
    if (!out.ok) {
      res.status(502).json({ error: out.error });
      return;
    }
    res.json({ colours: out.colours, url: out.url });
  });

  api.get('/projects/pages', (req, res) => {
    const root = projectRootOf(req.query['path']);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    res.json({ pages: scanPages(root) });
  });

  api.post('/projects/accessibility', (req, res) => {
    const body = parse(PathBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    res.json(scanProjectAccessibility(root));
  });


  api.get('/projects/plan', (req, res) => {
    const root = projectRootOf(req.query['path']);
    res.json({ plan: root ? readPlan(root) : null });
  });

  api.post('/projects/plan/page', (req, res) => {
    const body = parse(PageStatusBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    res.json({ plan: root ? setPageStatus(root, body.pageId, body.status) : null });
  });

  // Builds the project without changing anything, to see whether it is healthy.
  api.post('/projects/build-check', async (req, res) => {
    const body = parse(PathBody, req.body, res);
    if (!body) return;
    const root = projectRootOf(body.path);
    if (!root) {
      res.status(400).json({ error: 'That folder does not exist.' });
      return;
    }
    await streamSetup(res, (emit, signal) => checkBuild(root, { run: deps.runner }, emit, signal));
  });

  /** The library a plan names, as the project creator wants it. */
  function libraryFor(id: string): { choice: LibraryChoice; name: string } | null {
    if (id === 'none') return { choice: { kind: 'none' }, name: 'none (plain Angular)' };
    if (id === 'corekit') return { choice: { kind: 'corekit' }, name: 'CoreKit controls (@ck-core/ck-controls)' };
    const pack = deps.skills.get(id);
    if (!pack?.manifest.library) return null;
    return { choice: { kind: 'package', package: pack.manifest.library.package, version: pack.manifest.library.version }, name: `${pack.manifest.name} (${pack.manifest.library.package})` };
  }

  api.use((_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });
  app.use('/api', api);

  // The Angular UI. The token is put into the page when it is served, so only this page can call the API.
  const indexFile = path.join(deps.uiDist, 'index.html');
  const serveIndex = (_req: Request, res: Response) => {
    if (!fs.existsSync(indexFile)) {
      res
        .status(503)
        .type('html')
        .send('<h1>Launchpad</h1><p>The UI has not been built yet. Run <code>npm run build</code> in the Launchpad folder, then reload.</p>');
      return;
    }
    res.type('html').send(fs.readFileSync(indexFile, 'utf8').replace('__LAUNCHPAD_TOKEN__', token));
  };
  app.get('/', serveIndex);
  app.use(express.static(deps.uiDist, { index: false }));
  app.get(/^\/(?!api\/).*/, serveIndex);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Something went wrong.';
    res.status(500).json({ error: message });
  });

  return { app, token };
}

/**
 * Sends a comment line every few seconds on an event stream. A step (the assistant thinking about a long spec, a big install)
 * can be silent for minutes, and a connection that carries nothing can be closed by the browser, a proxy or a script.
 * The page ignores comment lines. Returns a function that stops the timer.
 */
export function keepAlive(res: Response, everyMs = 15_000): () => void {
  const timer = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) res.write(': still working\n\n');
  }, everyMs);
  timer.unref();
  const stop = () => clearInterval(timer);
  res.on('close', stop);
  return stop;
}

/** Streams the progress of a long job as Server-Sent Events. Closing the browser tab stops the job. */
async function streamSetup(res: Response, job: (emit: (e: SetupEvent) => void, signal: AbortSignal) => Promise<void>): Promise<void> {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
  const stopPing = keepAlive(res);
  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) ac.abort();
  });
  const emit = (e: SetupEvent) => {
    if (!res.writableEnded && !res.destroyed) res.write(`data: ${JSON.stringify(e)}\n\n`);
  };
  try {
    await job(emit, ac.signal);
  } catch (e) {
    emit({
      type: 'failed',
      step: 'create',
      title: 'Something went wrong',
      message: e instanceof SetupError || e instanceof Error ? e.message : 'Unknown error.',
      fix: 'Try again.',
      canRetry: false,
      root: null,
      log: '',
    });
  } finally {
    stopPing();
    res.end();
  }
}

/** Streams the events of a long job as Server-Sent Events. Closing the browser tab stops the job. */
async function streamJob<T>(
  res: Response,
  job: (emit: (e: T) => void, signal: AbortSignal) => Promise<void>,
  onError: (e: unknown) => T,
): Promise<void> {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' });
  const stopPing = keepAlive(res);
  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) ac.abort();
  });
  const emit = (e: T) => {
    if (!res.writableEnded && !res.destroyed) res.write(`data: ${JSON.stringify(e)}

`);
  };
  try {
    await job(emit, ac.signal);
  } catch (e) {
    if (!ac.signal.aborted) emit(onError(e));
  } finally {
    stopPing();
    res.end();
  }
}

/** What the screens need to know about a skill. */
export function skillSummary(p: SkillPack) {
  return { ...p.manifest, guideChars: p.guide().length };
}

function learnMessage(e: unknown): string {
  if (e instanceof ScanError || e instanceof SkillError) return e.message;
  return e instanceof Error ? e.message : 'Something went wrong while reading the library.';
}

function sendLearnError(res: Response, e: unknown): void {
  res.status(e instanceof ScanError || e instanceof SkillError ? 400 : 500).json({ error: learnMessage(e) });
}

function sendProjectError(res: Response, e: unknown): void {
  if (e instanceof ProjectError) res.status(400).json({ error: e.message });
  else res.status(500).json({ error: e instanceof Error ? e.message : 'Something went wrong.' });
}
