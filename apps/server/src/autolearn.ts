import { buildDraft, houseSkillId } from './learn.ts';
import { scanProjectStyle, styleFingerprint } from './projectstyle.ts';
import { type SkillStore, readOverrides, setProjectSkill } from './skills.ts';

/**
 * Learns how a project is written, on its own, whenever the project is opened, and keeps that knowledge as a "house style" skill
 * for the project. It reads the code only (no Claude, so no usage is spent) and changes nothing in the project except Launchpad's
 * own git-ignored folder. The assistant then follows the project's folders, habits and example pages from the first request.
 *
 * - created: the project was read for the first time and a skill was made
 * - updated: the project had changed enough to learn again, and the skill was rewritten
 * - current: nothing has changed since the skill was made
 * - stale: the project has changed, but the skill's guide was written with AI, so it was kept (it is not thrown away for a plainer one)
 * - off: the developer switched this skill off for the project
 * - skipped: the folder has nothing to learn from (no src/app), or learning failed
 */
export type AutoLearnStatus = 'created' | 'updated' | 'current' | 'stale' | 'off' | 'skipped';

export interface AutoLearnResult {
  status: AutoLearnStatus;
  skillId: string | null;
  pages: number;
  files: number;
  /** Whether the guide was written with AI (so it is worth refreshing, not replacing). */
  ai: boolean;
}

const NOTHING: AutoLearnResult = { status: 'skipped', skillId: null, pages: 0, files: 0, ai: false };

export async function autoLearnProject(root: string, skills: SkillStore): Promise<AutoLearnResult> {
  let style;
  try {
    style = scanProjectStyle(root);
  } catch {
    return NOTHING; // no src/app: there are no pages to learn from yet
  }
  const id = houseSkillId(style.dir, style.name);
  const fingerprint = styleFingerprint(style);
  const existing = skills.get(id);
  const off = readOverrides(root).disable.includes(id);
  const base = { skillId: id, pages: style.pageCount, files: style.fileCount };

  if (existing && existing.manifest.fingerprint === fingerprint) {
    if (!off) ensureOn(root, id);
    return { ...base, status: off ? 'off' : 'current', ai: existing.manifest.aiGuide };
  }
  if (existing?.manifest.aiGuide) {
    if (!off) ensureOn(root, id);
    return { ...base, status: off ? 'off' : 'stale', ai: true };
  }

  try {
    const draft = await buildDraft({ type: 'project', path: root }, { useAi: false }, { caller: null as never, hasKey: false }, () => undefined);
    skills.saveLearned({ manifest: draft.manifest, guide: draft.guide, inventory: draft.inventory, reference: draft.reference });
    if (!off) ensureOn(root, id);
    return { ...base, status: existing ? 'updated' : 'created', ai: false };
  } catch {
    return { ...base, status: 'skipped', ai: false };
  }
}

function ensureOn(root: string, id: string): void {
  if (!readOverrides(root).enable.includes(id)) setProjectSkill(root, id, true);
}
