import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { lpDir } from './apply.ts';
import { slugify } from './libscan.ts';

/** The plan for a new project: what it is, the stack, and the pages to build. It stays in the project afterwards. */

export const PAGE_KINDS = ['list', 'form', 'detail', 'wizard', 'dashboard', 'auth', 'settings', 'other'] as const;

export const PlanSchema = z.object({
  /** The project name: lower case letters, numbers and dashes. */
  name: z.string().min(1).max(60),
  /** A human title, for example "Clinic bookings". */
  title: z.string().min(1).max(80),
  summary: z.string().max(800),
  angularVersion: z.string().min(1).max(20),
  /** A skill id (for example "corekit") or "none". */
  library: z.string().min(1).max(60),
  features: z.array(z.string().max(160)).max(20),
  pages: z
    .array(
      z.object({
        id: z.string().max(40),
        name: z.string().min(1).max(80),
        route: z.string().min(1).max(80),
        kind: z.enum(PAGE_KINDS),
        description: z.string().max(500),
      }),
    )
    .min(1)
    .max(20),
  notes: z.array(z.string().max(400)).max(10).default([]),
});
export type Plan = z.infer<typeof PlanSchema>;

export type PageStatus = 'todo' | 'built';
export interface StoredPlan extends Plan {
  pages: (Plan['pages'][number] & { status: PageStatus })[];
  createdAt: string;
}

/** Makes a plan safe and tidy: unique page ids, routes that start with a slash. */
export function tidyPlan(plan: Plan): Plan {
  const used = new Set<string>();
  const pages = plan.pages.map((p, i) => {
    let id = slugify(p.id || p.name) || `page-${i + 1}`;
    while (used.has(id)) id += '-2';
    used.add(id);
    const route = '/' + p.route.trim().replace(/^\/+/, '').replace(/[^a-zA-Z0-9\-_/:]/g, '-');
    return { ...p, id, route, name: p.name.trim(), description: p.description.trim() };
  });
  return { ...plan, name: plan.name.trim(), title: plan.title.trim(), pages };
}

export function renderPlanMarkdown(plan: Plan, libraryName: string): string {
  const lines = [
    `# ${plan.title}`,
    '',
    '_This plan was made with Launchpad when the project was created. The assistant reads it to understand what the project is for. Edit it freely._',
    '',
    plan.summary,
    '',
    '## Stack',
    '',
    `- Angular ${plan.angularVersion}`,
    `- UI library: ${libraryName}`,
    '',
  ];
  if (plan.features.length) lines.push('## Features', '', ...plan.features.map((f) => `- ${f}`), '');
  lines.push('## Pages', '', '| Page | Route | Kind | What it does |', '| --- | --- | --- | --- |');
  for (const p of plan.pages) lines.push(`| ${p.name} | \`${p.route}\` | ${p.kind} | ${p.description.replace(/\|/g, '\\|')} |`);
  lines.push('');
  if (plan.notes.length) lines.push('## Notes', '', ...plan.notes.map((n) => `- ${n}`), '');
  lines.push('## Continuing', '', 'Open this folder in Launchpad and pick a page from the plan to build it.', '');
  return lines.join('\n');
}

/** Writes the plan into the new project: a readable copy for the team, and the page list Launchpad tracks. */
export function writePlan(root: string, plan: Plan, libraryName: string): void {
  const docs = path.join(root, 'docs');
  fs.mkdirSync(docs, { recursive: true });
  fs.writeFileSync(path.join(docs, 'PROJECT-PLAN.md'), renderPlanMarkdown(plan, libraryName), 'utf8');
  const stored: StoredPlan = { ...plan, pages: plan.pages.map((p) => ({ ...p, status: 'todo' as const })), createdAt: new Date().toISOString() };
  fs.writeFileSync(path.join(lpDir(root), 'plan.json'), JSON.stringify(stored, null, 2));
}

export function readPlan(root: string): StoredPlan | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, '.launchpad', 'plan.json'), 'utf8')) as StoredPlan;
  } catch {
    return null;
  }
}

/** Marks a page of the plan as built (or not yet). */
export function setPageStatus(root: string, pageId: string, status: PageStatus): StoredPlan | null {
  const plan = readPlan(root);
  if (!plan) return null;
  const page = plan.pages.find((p) => p.id === pageId);
  if (!page) return null;
  page.status = status;
  fs.writeFileSync(path.join(lpDir(root), 'plan.json'), JSON.stringify(plan, null, 2));
  return plan;
}
