import { describe, expect, it } from 'vitest';
import { parseSse, readToken } from './api.service';
import { defaultAnswers, formatAnswers } from './chat';
import { buildDiff } from './diff';
import { matches } from './palette';
import { tidyDescription } from './skills-page';
import { addRecent, folderName, parentOf } from './recent';

describe('reading the server stream', () => {
  const event = (e: object) => `data: ${JSON.stringify(e)}\n\n`;

  it('splits complete events and keeps the unfinished rest', () => {
    const { events, rest } = parseSse(event({ type: 'text', delta: 'Hi' }) + event({ type: 'done', waiting: false }) + 'data: {"type":"te');
    expect(events.map((e) => e.type)).toEqual(['text', 'done']);
    expect(rest).toBe('data: {"type":"te');
  });

  it('carries on after a broken event', () => {
    const { events } = parseSse('data: {not json}\n\n' + event({ type: 'done', waiting: true }));
    expect(events).toEqual([{ type: 'done', waiting: true }]);
  });

  it('puts a split event back together', () => {
    const whole = event({ type: 'status', message: 'Thinking' });
    const first = parseSse(whole.slice(0, 10));
    expect(first.events).toEqual([]);
    expect(parseSse(first.rest + whole.slice(10)).events).toHaveLength(1);
  });
});

describe('the page token', () => {
  const page = (content: string) => new DOMParser().parseFromString(`<meta name="launchpad-token" content="${content}">`, 'text/html');

  it('reads the token the server wrote', () => {
    expect(readToken(page('abc123'))).toBe('abc123');
  });

  it('says there is none when the page was not served by Launchpad', () => {
    expect(readToken(page('__LAUNCHPAD_TOKEN__'))).toBeNull();
    expect(readToken(new DOMParser().parseFromString('<p></p>', 'text/html'))).toBeNull();
  });
});

describe('answers to the assistant\'s questions', () => {
  const questions = [
    { id: 'F2', question: 'Create, edit or both?', options: ['Create', 'Edit', 'Both'], default: 'Both' },
    { id: 'F1', question: 'What is it for?' },
    { id: 'X', question: 'Which fields?', options: ['a', 'b', 'c'], multiple: true, default: 'a, c' },
  ];

  it('starts every question with its suggested answer', () => {
    expect(defaultAnswers(questions)).toEqual({ F2: 'Both', F1: '', X: ['a', 'c'] });
  });

  it('writes the answers as plain lines, and says when a question was left blank', () => {
    const text = formatAnswers(questions, { F2: 'Edit', F1: '  ', X: ['a', 'b'] });
    expect(text).toContain('- F2 (Create, edit or both?): Edit');
    expect(text).toContain('- F1 (What is it for?): (no answer, use the default)');
    expect(text).toContain('- X (Which fields?): a, b');
  });
});

describe('file diffs', () => {
  it('shows a new file as all additions', () => {
    const d = buildDiff(null, 'a\nb\n');
    expect(d.added).toBe(2);
    expect(d.removed).toBe(0);
    expect(d.rows.every((r) => r.type === 'add')).toBe(true);
  });

  it('shows changed lines with numbers, and nothing for an identical file', () => {
    const d = buildDiff('one\ntwo\nthree\n', 'one\n2\nthree\n');
    expect(d.rows.map((r) => r.type)).toEqual(['ctx', 'del', 'add', 'ctx']);
    expect(d.rows[1]).toMatchObject({ text: 'two', oldNo: 2 });
    expect(d.rows[2]).toMatchObject({ text: '2', newNo: 2 });
    expect(buildDiff('same\n', 'same\n')).toMatchObject({ added: 0, removed: 0 });
  });

  it('folds long unchanged stretches', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `line ${i}`);
    const changed = [...lines];
    changed[20] = 'CHANGED';
    const d = buildDiff(lines.join('\n') + '\n', changed.join('\n') + '\n');
    expect(d.rows.filter((r) => r.type === 'gap')).toHaveLength(2);
    expect(d.rows.length).toBeLessThan(15);
  });
});

// Windows paths are built from the backslash character code, so no escaping can go wrong in this file.
const BS = String.fromCharCode(92);
const win = (...parts: string[]) => parts.join(BS);

describe('recent projects', () => {
  it('puts the newest first and does not repeat a folder (Windows ignores case and a trailing slash)', () => {
    const list = addRecent([win('D:', 'Projects', 'A'), win('D:', 'Projects', 'B')], win('d:', 'projects', 'a', ''));
    expect(list).toEqual([win('d:', 'projects', 'a', ''), win('D:', 'Projects', 'B')]);
  });

  it('keeps only the latest six', () => {
    let list: string[] = [];
    for (let i = 1; i <= 9; i++) list = addRecent(list, '/p/' + i);
    expect(list).toHaveLength(6);
    expect(list[0]).toBe('/p/9');
  });
});

describe('folder paths', () => {
  it('finds the parent of a Windows or Unix path, and keeps a drive root valid', () => {
    expect(parentOf(win('D:', 'Projects', 'Acme.Web'))).toBe(win('D:', 'Projects'));
    expect(parentOf(win('D:', 'Projects'))).toBe(win('D:', ''));
    expect(parentOf('/home/dev/app/')).toBe('/home/dev');
    expect(parentOf('/app')).toBe('/');
  });

  it('gives the short name', () => {
    expect(folderName(win('D:', 'Projects', 'Acme.Web', ''))).toBe('Acme.Web');
    expect(folderName('/home/dev/app')).toBe('app');
  });
});

// ---- Setting up a project ------------------------------------------------------------------------------

import { applySetupEvent, plannedSteps, projectNameProblem, retryState, startSetup, versionProblem, ANGULAR_CHOICES } from './setup-state';
import type { SetupEvent, StepId } from './models';

describe('the steps of setting up a project', () => {
  it('shows the whole plan up front, all waiting', () => {
    expect(plannedSteps('create').map((s) => s.id)).toEqual(['access', 'create', 'install', 'wire', 'verify']);
    expect(plannedSteps('ck').map((s) => s.id)).toEqual(['ck', 'wire', 'verify']);
    expect(plannedSteps('create').every((s) => s.state === 'pending')).toBe(true);
  });

  it('follows the server step by step', () => {
    let s = startSetup('create');
    const step = (id: StepId, state: 'running' | 'done' | 'failed'): SetupEvent => ({ type: 'step', id, label: '', state });
    s = applySetupEvent(s, step('access', 'running'));
    expect(s.steps[0].state).toBe('running');
    s = applySetupEvent(s, step('access', 'done'));
    s = applySetupEvent(s, step('create', 'running'));
    expect(s.steps.map((x) => x.state)).toEqual(['done', 'running', 'pending', 'pending', 'pending']);
  });

  it('keeps only the latest lines of output', () => {
    let s = startSetup('ck');
    for (let i = 0; i < 400; i++) s = applySetupEvent(s, { type: 'log', text: `line ${i}` });
    expect(s.log).toHaveLength(300);
    expect(s.log.at(-1)).toBe('line 399');
  });

  it('records a failure and a finish', () => {
    const failed: SetupEvent = { type: 'failed', step: 'ck', title: 'Needs login', message: 'm', fix: 'f', canRetry: true, root: 'D:/x', log: '' };
    expect(applySetupEvent(startSetup('ck'), failed).failure?.title).toBe('Needs login');
    const done: SetupEvent = { type: 'done', root: 'D:/x', notes: ['a'], warnings: [] };
    expect(applySetupEvent(startSetup('ck'), done).done?.root).toBe('D:/x');
  });

  it('starts again from the step that failed, keeping what already worked', () => {
    let s = startSetup('create');
    s = applySetupEvent(s, { type: 'step', id: 'access', label: '', state: 'done' });
    s = applySetupEvent(s, { type: 'step', id: 'create', label: '', state: 'done' });
    s = applySetupEvent(s, { type: 'step', id: 'install', label: '', state: 'failed' });
    s = applySetupEvent(s, { type: 'failed', step: 'install', title: 't', message: 'm', fix: 'f', canRetry: true, root: 'D:/x', log: '' });
    const again = retryState(s);
    expect(again.failure).toBeNull();
    expect(again.steps.map((x) => x.state)).toEqual(['done', 'done', 'pending', 'pending', 'pending']);
  });
});

describe('checking what the developer typed', () => {
  it('accepts a normal project name and explains the rest', () => {
    expect(projectNameProblem('client-web')).toBeNull();
    expect(projectNameProblem('a')).toBeNull();
    expect(projectNameProblem('')).toMatch(/Give the project a name/);
    for (const bad of ['My App', '1app', 'app-', 'a_b', '../x']) expect(projectNameProblem(bad), bad).toMatch(/lower case/);
  });

  it('accepts Angular versions like 21 or 20.1.0', () => {
    for (const ok of ['22', '22.3', '20.1.0']) expect(versionProblem(ok), ok).toBeNull();
    for (const bad of ['', 'next', '22; rm', '^22']) expect(versionProblem(bad), bad).not.toBeNull();
  });

  it('offers Angular 22.3 first, as the recommended one', () => {
    expect(ANGULAR_CHOICES[0]).toEqual({ value: '22.3', label: 'Angular 22.3 (recommended)' });
  });
});

import { needsRestart, EXPECTED_API_LEVEL } from './workspace';

describe('noticing an out-of-date server', () => {
  it('asks for a restart when the server is older than the page, or does not say', () => {
    expect(needsRestart({ apiLevel: EXPECTED_API_LEVEL })).toBe(false);
    expect(needsRestart({ apiLevel: EXPECTED_API_LEVEL - 1 })).toBe(true);
    expect(needsRestart({})).toBe(true); // a server from before the check existed
  });
});

describe('signing in to CoreKit', () => {
  it('has its own two steps: sign in, then check it worked', () => {
    expect(plannedSteps('login').map((s) => s.id)).toEqual(['login', 'check']);
    expect(plannedSteps('login').map((s) => s.label)).toEqual(['Signing in to CoreKit', 'Checking the sign-in worked']);
  });

  it('shows a sign-in that finished as done, ready to carry on', () => {
    let s = startSetup('login');
    s = applySetupEvent(s, { type: 'step', id: 'login', label: '', state: 'done' });
    s = applySetupEvent(s, { type: 'step', id: 'check', label: '', state: 'done' });
    s = applySetupEvent(s, { type: 'done', root: 'D:/x', notes: ['Signed in'], warnings: [] });
    expect(s.steps.map((x) => x.state)).toEqual(['done', 'done']);
    expect(s.done?.root).toBe('D:/x');
  });
});

describe('creating a project, CoreKit first', () => {
  it('checks CoreKit access before anything is made, and installs Angular and the CK controls as one step', () => {
    const plan = plannedSteps('create');
    expect(plan[0]).toMatchObject({ id: 'access', label: 'Checking CoreKit access' });
    expect(plan.map((s) => s.id)).not.toContain('ck');
    expect(plan.find((s) => s.id === 'install')?.label).toBe('Installing Angular and the CK controls (a few minutes)');
  });

  it('has a short plan for "Fix the project": set up again, then build', () => {
    expect(plannedSteps('repair').map((s) => s.id)).toEqual(['wire', 'verify']);
  });

  it('stops at a missing login in the first step, with nothing else started', () => {
    let s = startSetup('create');
    s = applySetupEvent(s, { type: 'step', id: 'access', label: '', state: 'running' });
    s = applySetupEvent(s, { type: 'step', id: 'access', label: '', state: 'failed' });
    s = applySetupEvent(s, { type: 'failed', step: 'access', title: 'Needs login', message: 'm', fix: 'f', canRetry: true, root: 'D:/x', log: '', needsLogin: true });
    expect(s.steps.map((x) => x.state)).toEqual(['failed', 'pending', 'pending', 'pending', 'pending']);
    expect(s.failure?.needsLogin).toBe(true);
  });
});

describe('steps for each kind of new project', () => {
  it('leaves out the CoreKit steps for a project that does not use CoreKit', () => {
    expect(plannedSteps('create', false).map((x) => x.id)).toEqual(['create', 'install', 'verify']);
    expect(plannedSteps('create', true).map((x) => x.id)).toEqual(['access', 'create', 'install', 'wire', 'verify']);
  });

  it('has one step for a build check', () => {
    expect(plannedSteps('build').map((x) => x.id)).toEqual(['verify']);
  });
});

describe('the quick find box', () => {
  it('matches when every word typed is somewhere in the text, in any order and case', () => {
    expect(matches('Teach Launchpad a library', 'teach lib')).toBe(true);
    expect(matches('Teach Launchpad a library', 'LIBRARY teach')).toBe(true);
    expect(matches('Go to Home', 'skills')).toBe(false);
    expect(matches('anything', '')).toBe(true);
  });
});

describe('one-line descriptions', () => {
  it('stops where a code comment ends and keeps it short', () => {
    expect(tidyDescription('Text shown when empty. */ export const X = 1;')).toBe('Text shown when empty.');
    expect(tidyDescription('a   b\n c')).toBe('a b c');
    expect(tidyDescription('x'.repeat(300))).toHaveLength(158);
    expect(tidyDescription(null)).toBe('');
  });
});
