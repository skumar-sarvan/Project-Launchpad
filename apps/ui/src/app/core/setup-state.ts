import type { SetupEvent, StepId } from './models';

export type StepState = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

export interface StepView {
  id: StepId;
  label: string;
  state: StepState;
}

export type Failed = Extract<SetupEvent, { type: 'failed' }>;
export type Done = Extract<SetupEvent, { type: 'done' }>;

export interface SetupState {
  steps: StepView[];
  /** The most recent lines of the tools' own output, for the "Show details" part. */
  log: string[];
  failure: Failed | null;
  done: Done | null;
}

const LABELS: Record<StepId, string> = {
  access: 'Checking CoreKit access',
  create: 'Creating the Angular project',
  install: 'Installing Angular and the CK controls (a few minutes)',
  ck: 'Adding the CK controls',
  wire: 'Setting up the CK controls',
  verify: 'Checking the project builds',
  login: 'Signing in to CoreKit',
  check: 'Checking the sign-in worked',
};

const MAX_LOG = 300;

export type Job = 'create' | 'ck' | 'login' | 'repair' | 'build' | 'install';

const PLANS: Record<Job, StepId[]> = {
  create: ['access', 'create', 'install', 'wire', 'verify'],
  ck: ['ck', 'wire', 'verify'],
  login: ['login', 'check'],
  repair: ['wire', 'verify'],
  build: ['verify'],
  install: ['install'],
};

/** A new project that does not use CoreKit has no sign-in check and nothing to wire in. */
const PLAIN_CREATE: StepId[] = ['create', 'install', 'verify'];

/** The steps a job will go through, all waiting, so the developer sees the whole plan before it starts. */
export function plannedSteps(job: Job, usesCoreKit = true): StepView[] {
  const labelFor = (id: StepId): string => {
    if (id === 'install' && job === 'install') return 'Installing the packages (a few minutes)';
    if (id === 'install' && job === 'create' && !usesCoreKit) return 'Installing Angular (a few minutes)';
    return LABELS[id];
  };
  return (job === 'create' && !usesCoreKit ? PLAIN_CREATE : PLANS[job]).map((id) => ({ id, label: labelFor(id), state: 'pending' as StepState }));
}

export function startSetup(job: Job, usesCoreKit = true): SetupState {
  return { steps: plannedSteps(job, usesCoreKit), log: [], failure: null, done: null };
}

/** Folds one event from the server into what the screen shows. Pure, so it can be tested. */
export function applySetupEvent(state: SetupState, event: SetupEvent): SetupState {
  switch (event.type) {
    case 'step':
      return { ...state, steps: state.steps.map((s) => (s.id === event.id ? { ...s, state: event.state } : s)) };
    case 'log':
      return { ...state, log: [...state.log, event.text].slice(-MAX_LOG) };
    case 'failed':
      return { ...state, failure: event };
    case 'done':
      return { ...state, done: event };
  }
}

/** Starts a failed job again from the step that failed: earlier steps stay done, the failure is cleared. */
export function retryState(state: SetupState): SetupState {
  return { ...state, failure: null, steps: state.steps.map((s) => (s.state === 'failed' ? { ...s, state: 'pending' } : s)) };
}

/** The same rule the server applies to a project name. */
export function projectNameProblem(name: string): string | null {
  const n = name.trim();
  if (!n) return 'Give the project a name.';
  if (!/^[a-z][a-z0-9-]{0,58}[a-z0-9]$|^[a-z]$/.test(n)) {
    return 'Use lower case letters, numbers and dashes, starting with a letter (for example my-app).';
  }
  return null;
}

/** The versions offered. The first is the one Launchpad and the CK controls are made for. */
export const ANGULAR_CHOICES: { value: string; label: string }[] = [
  { value: '22.3', label: 'Angular 22.3 (recommended)' },
  { value: '22', label: 'Angular 22, newest' },
  { value: '21', label: 'Angular 21' },
  { value: '20', label: 'Angular 20' },
  { value: '19', label: 'Angular 19' },
];

/** The version typed in the "Other" box, or the one picked from the list. */
export function versionProblem(version: string): string | null {
  return /^\d{1,2}(\.\d{1,2}){0,2}$/.test(version.trim()) ? null : 'Type a version like 21 or 20.1.0.';
}
