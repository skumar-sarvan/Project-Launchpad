/** Shapes shared with the Launchpad server (apps/server). */

export interface Finding {
  level: 'error' | 'warn';
  file: string;
  message: string;
}

export interface ProposalFile {
  path: string;
  content: string;
  existing: string | null;
  action: 'create' | 'update' | 'unchanged';
  note?: string;
}

export interface Question {
  id: string;
  question: string;
  options?: string[];
  multiple?: boolean;
  default?: string;
  helpText?: string;
}

export type AgentEvent =
  | { type: 'status'; message: string }
  | { type: 'text'; delta: string }
  | { type: 'ask'; toolUseId: string; intro?: string; questions: Question[] }
  | { type: 'spec'; toolUseId: string; title: string; markdown: string }
  | { type: 'proposal'; toolUseId: string; summary: string; files: ProposalFile[]; findings: Finding[]; assumptions: string[]; nextSteps: string[]; previewRoute?: string }
  | { type: 'error'; message: string }
  | { type: 'usage'; input: number; output: number; cacheRead: number }
  | { type: 'done'; waiting: boolean };

export type FolderKind = 'ready' | 'needs-library' | 'empty' | 'not-angular';

export interface ProjectInfo {
  kind: FolderKind;
  matchedDeps: string[];
  /** Present when the project was looked at (not when it was only opened). */
  checks?: CheckItem[];
  skills?: SkillSummary[];
  isEmpty: boolean;
  suggestedName: string;
  root: string;
  name: string;
  isAngular: boolean;
  angularVersion: string | null;
  ckControlsDeclared: string | null;
  ckControlsInstalled: string | null;
  ckConfigured: boolean;
  hasToasts: boolean;
  hasPageStyles: boolean;
  hasUnsavedGuard: boolean;
  hasSrcApp: boolean;
  fileCount: number;
  files: string[];
  warnings: string[];
}

export interface Settings {
  hasKey: boolean;
  keySource: 'file' | 'env' | 'none';
  keyHint: string | null;
  provider: 'auto' | 'claude-code' | 'api';
  ccModel: string;
  /** Learn how a project is written whenever it is opened. */
  autoLearn: boolean;
  ccModels: { id: string; label: string }[];
  /** What is installed and whether it is signed in. Null when the server does not know. */
  claude: { found: boolean; path: string | null; version: string | null; signedIn: boolean | null; method: string | null; message: string } | null;
  /** Whether the assistant can be reached right now, and how. */
  assistant: { ready: boolean; kind: 'claude-code' | 'api' | null; message: string };
  model: string;
  models: { id: string; label: string }[];
}

/** What Launchpad did when a project was opened to learn how it is written. */
export interface AutoLearnInfo {
  status: 'created' | 'updated' | 'current' | 'stale' | 'off' | 'skipped';
  skillId: string | null;
  pages: number;
  files: number;
  ai: boolean;
}

export interface HistoryEntry {
  id: string;
  time: string;
  request: string;
  summary: string;
  files: { path: string; action: 'create' | 'update' }[];
  undoneAt?: string;
}

export interface ApplyResult {
  id: string;
  written: string[];
  skipped: { path: string; reason: string }[];
}

export interface RedoResult {
  id: string;
  summary: string;
  written: string[];
  skipped: { path: string; reason: string }[];
}

export interface UndoResult {
  id: string;
  summary?: string;
  restored: string[];
  deleted: string[];
  skipped: { path: string; reason: string }[];
}


/** What the server reports about itself. */
export interface Health {
  version: string;
  /** Missing on a server that is older than the page. */
  apiLevel?: number;
  model: string;
  hasKey: boolean;
  skillMissing: string[];
  ckVersion: string | null;
  controlPages: number;
  recommendedAngular: string;
}

export type StepId = 'access' | 'create' | 'install' | 'ck' | 'wire' | 'verify' | 'login' | 'check';

export type SetupEvent =
  | { type: 'step'; id: StepId; label: string; state: 'running' | 'done' | 'failed' | 'skipped'; detail?: string }
  | { type: 'log'; text: string }
  | { type: 'done'; root: string; notes: string[]; warnings: string[] }
  | { type: 'failed'; step: StepId; title: string; message: string; fix: string; canRetry: boolean; root: string | null; log: string; needsLogin?: boolean };

/* ---- Skills: what Launchpad knows about each UI library ---- */

export interface SkillSummary {
  id: string;
  name: string;
  description: string;
  bundled: boolean;
  library: { package: string; version: string | null } | null;
  detect: string[];
  strict: boolean;
  source: { type: 'bundled' | 'package' | 'docs'; label: string };
  stats: { components: number; directives: number; pipes: number; services: number; docs: number };
  selectorPrefixes: string[];
  aiGuide: boolean;
  learnedAt?: string;
  guideChars: number;
  /** Set in the list when a project is open. */
  usedHere?: boolean;
  /** How one project is written, learned from its own code. Not a library. */
  house?: boolean;
}

export interface CatalogueEntry {
  selector: string;
  className: string;
  kind: 'component' | 'directive' | 'pipe';
  standalone: boolean;
  module: string | null;
  cva: boolean;
  description: string | null;
  inputs: { name: string; type: string | null; required: boolean; description: string | null; alias?: string | null }[];
  outputs: { name: string; payload: string | null; description: string | null }[];
  contentSlots: string[];
}

export interface SkillDetail {
  skill: SkillSummary;
  guide: string;
  entries: CatalogueEntry[];
  moreEntries: number;
  docs: string[];
}

export interface Candidate {
  name: string;
  version: string | null;
  isAngularLibrary: boolean;
  hasTypings: boolean;
  taught: boolean;
}

export interface SourceSummary {
  kind: 'package' | 'docs' | 'project';
  name: string;
  version: string | null;
  description: string | null;
  components: number;
  directives: number;
  pipes: number;
  services: number;
  docs: number;
  typingsFiles: number;
  hasReadme: boolean;
  sample: string[];
  notes: string[];
}

export interface DraftView {
  draftId: string;
  manifest: SkillSummary;
  guide: string;
  aiUsed: boolean;
  notes: string[];
  sample: { selector: string; kind: string }[];
}

export type LearnEvent =
  | { type: 'step'; id: 'scan' | 'write' | 'finish'; label: string; state: 'running' | 'done' | 'failed' | 'skipped' }
  | { type: 'draft'; draft: DraftView }
  | { type: 'failed'; message: string };

export type LearnSourceBody =
  | { type: 'package'; projectPath: string; package: string }
  | { type: 'docs'; path: string; package?: string }
  | { type: 'project'; path: string };

/* ---- The health check and the project plan ---- */

export interface CheckItem {
  id: string;
  label: string;
  status: 'ok' | 'warn' | 'todo' | 'fail' | 'info';
  detail: string;
  action: 'repair' | 'setup-ck' | 'teach' | 'install' | null;
}

export type PageKind = 'list' | 'form' | 'detail' | 'wizard' | 'dashboard' | 'auth' | 'settings' | 'other';

export interface Plan {
  name: string;
  title: string;
  summary: string;
  angularVersion: string;
  library: string;
  features: string[];
  pages: { id: string; name: string; route: string; kind: PageKind; description: string }[];
  notes: string[];
}

export interface StoredPlan extends Plan {
  pages: (Plan['pages'][number] & { status: 'todo' | 'built' })[];
  createdAt: string;
}

export type PlannerEvent =
  | { type: 'status'; message: string }
  | { type: 'text'; delta: string }
  | { type: 'ask'; toolUseId: string; intro?: string; questions: Question[] }
  | { type: 'plan'; toolUseId: string; plan: Plan }
  | { type: 'error'; message: string }
  | { type: 'usage'; input: number; output: number; cacheRead: number }
  | { type: 'done'; waiting: boolean };

/* ---- Preview (the project's own dev server) ---- */

export type PreviewState = 'stopped' | 'starting' | 'running' | 'failed';

export interface PreviewStatus {
  state: PreviewState;
  url: string | null;
  port: number | null;
  configuration: string | null;
  message: string | null;
  /** Whether the latest build worked. Null until the first build has finished. */
  buildOk: boolean | null;
  log: string[];
}

/* ---- API settings (environments) ---- */

export type EnvName = 'development' | 'uat' | 'production';

export interface ApiAlias {
  name: string;
  url: string;
}

export interface EnvSettings {
  authUrl: string;
  commandUrl: string;
  queryUrl: string;
  aliases: ApiAlias[];
  apiKey: string;
  tenantId: string;
  applicationUrl: string;
  microsoftClientId: string;
}

export interface ApiConfig {
  version: 1;
  projectName: string;
  apiKeyHeader: string;
  tenantHeader: string;
  portalTypeId: number;
  authMethod: 'ck-auth' | 'bearer' | 'none';
  loginRoute: string;
  homeRoute: string;
  envs: Record<EnvName, EnvSettings>;
}

export interface PlannedFile {
  path: string;
  action: 'create' | 'update' | 'unchanged';
}

export interface EndpointResult {
  url: string;
  ok: boolean;
  status: number | null;
  ms: number | null;
  message: string;
}

/* ---- Pages, accessibility, skill updates ---- */

export interface PageInfo {
  id: string;
  name: string;
  className: string;
  route: string | null;
  selector: string | null;
  files: string[];
  hasForm: boolean;
  hasTable: boolean;
  lines: number;
}

export interface A11yFinding {
  line: number;
  rule: string;
  message: string;
}

export interface A11yReport {
  scanned: number;
  files: { file: string; findings: A11yFinding[] }[];
  total: number;
  byRule: Record<string, number>;
  truncated: boolean;
}

export interface SkillUpdate {
  id: string;
  name: string;
  package: string;
  bundled: boolean;
  knownVersion: string | null;
  installedVersion: string | null;
  latestVersion: string | null;
  status: 'current' | 'project-newer' | 'project-older' | 'update-available' | 'not-installed' | 'unknown';
  message: string;
  action: 'relearn' | 'upgrade-package' | 'update-launchpad' | 'none';
}
