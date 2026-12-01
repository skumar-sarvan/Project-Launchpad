import { diffLines } from 'diff';

export interface DiffRow {
  type: 'add' | 'del' | 'ctx' | 'gap';
  text: string;
  oldNo?: number;
  newNo?: number;
}

export interface DiffResult {
  rows: DiffRow[];
  added: number;
  removed: number;
}

const CONTEXT = 3;

/** A line diff with 3 lines of context, and a "gap" row where unchanged lines are folded away. */
export function buildDiff(oldText: string | null, newText: string): DiffResult {
  const parts = diffLines(oldText ?? '', newText);
  const flat: DiffRow[] = [];
  let oldNo = 1;
  let newNo = 1;
  let added = 0;
  let removed = 0;

  for (const part of parts) {
    const lines = part.value.split('\n');
    if (lines.at(-1) === '') lines.pop();
    for (const text of lines) {
      if (part.added) {
        flat.push({ type: 'add', text, newNo: newNo++ });
        added++;
      } else if (part.removed) {
        flat.push({ type: 'del', text, oldNo: oldNo++ });
        removed++;
      } else {
        flat.push({ type: 'ctx', text, oldNo: oldNo++, newNo: newNo++ });
      }
    }
  }

  // Keep changed lines and the lines next to them. Fold the rest.
  const keep = new Array<boolean>(flat.length).fill(false);
  flat.forEach((row, i) => {
    if (row.type === 'ctx') return;
    for (let j = Math.max(0, i - CONTEXT); j <= Math.min(flat.length - 1, i + CONTEXT); j++) keep[j] = true;
  });

  const rows: DiffRow[] = [];
  let skipped = 0;
  flat.forEach((row, i) => {
    if (keep[i]) {
      if (skipped) rows.push({ type: 'gap', text: `${skipped} unchanged line${skipped === 1 ? '' : 's'}` });
      skipped = 0;
      rows.push(row);
    } else {
      skipped++;
    }
  });
  if (skipped) rows.push({ type: 'gap', text: `${skipped} unchanged line${skipped === 1 ? '' : 's'}` });

  return { rows, added, removed };
}
