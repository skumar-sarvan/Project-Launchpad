import fs from 'node:fs';
import path from 'node:path';

/**
 * Finds the pages a project already has, so a developer can pick one and ask the assistant to change it.
 * It reads the source only. A "page" is a component that a route points at. Other components are listed after them.
 */

export interface PageInfo {
  /** Stable name for the page: its class name. */
  id: string;
  /** A readable name made from the class name (CustomerListComponent becomes Customer list). */
  name: string;
  className: string;
  /** The address as written in the routes file, or null when no route points at the component. */
  route: string | null;
  selector: string | null;
  /** Project-relative files that make up the page (component, template, styles). */
  files: string[];
  hasForm: boolean;
  hasTable: boolean;
  /** Lines in the template, a rough sense of size. */
  lines: number;
}

const SKIP_DIRS = new Set(['node_modules', 'dist', '.angular', '.git', '.launchpad']);
const MAX_FILES = 1200;

function walk(dir: string, found: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink() || SKIP_DIRS.has(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, found);
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') && !entry.name.endsWith('.d.ts') && found.length < MAX_FILES) found.push(abs);
  }
}

export function humanise(className: string): string {
  const base = className.replace(/(Component|Page)$/, '') || className;
  const words = base.replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase().replace(/\b(api|id|ui)\b/g, (m) => m.toUpperCase());
}

/** Routes as written: each `path:` and the component or lazy import named next to it. */
export function routesOf(source: string): { path: string; className: string }[] {
  const out: { path: string; className: string }[] = [];
  const paths = [...source.matchAll(/\bpath\s*:\s*(['"`])([^'"`]*)\1/g)];
  paths.forEach((m, i) => {
    const from = m.index! + m[0].length;
    const to = i + 1 < paths.length ? paths[i + 1].index! : Math.min(source.length, from + 600);
    const chunk = source.slice(from, to);
    const direct = /\bcomponent\s*:\s*([A-Z]\w*)/.exec(chunk);
    const lazy = /\.then\(\s*\(?\s*\w+\s*\)?\s*=>\s*\w+\.([A-Z]\w*)\s*\)/.exec(chunk) ?? /loadComponent\s*:[\s\S]*?\.then\([\s\S]*?\.([A-Z]\w*)\b/.exec(chunk);
    const className = direct?.[1] ?? lazy?.[1];
    if (className && m[2] !== '**') out.push({ path: m[2], className });
  });
  return out;
}

export function scanPages(root: string): PageInfo[] {
  const src = path.join(root, 'src', 'app');
  if (!fs.existsSync(src)) return [];
  const tsFiles: string[] = [];
  walk(src, tsFiles);

  const routes = new Map<string, string>();
  const components: PageInfo[] = [];
  for (const abs of tsFiles) {
    let text: string;
    try {
      if (fs.statSync(abs).size > 300_000) continue;
      text = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    if (/\.routes?\.ts$|app\.config\.ts$|routing/.test(abs)) for (const r of routesOf(text)) if (!routes.has(r.className)) routes.set(r.className, r.path);

    const decorator = /@Component\s*\(\s*\{([\s\S]*?)\}\s*\)\s*(?:export\s+)?(?:default\s+)?class\s+([A-Z]\w*)/.exec(text);
    if (!decorator) continue;
    const meta = decorator[1];
    const className = decorator[2];
    const selector = /selector\s*:\s*['"`]([^'"`]+)['"`]/.exec(meta)?.[1] ?? null;
    if (selector === 'app-root') continue;
    const dir = path.dirname(abs);
    const rel = (p: string) => path.relative(root, p).split(path.sep).join('/');
    const files = [rel(abs)];
    let template = /template\s*:\s*`([\s\S]*?)`/.exec(meta)?.[1] ?? '';
    const tUrl = /templateUrl\s*:\s*['"`]([^'"`]+)['"`]/.exec(meta)?.[1];
    if (tUrl) {
      const t = path.resolve(dir, tUrl);
      if (fs.existsSync(t)) {
        files.push(rel(t));
        template = fs.readFileSync(t, 'utf8');
      }
    }
    const styleUrls = [...meta.matchAll(/styleUrls?\s*:\s*(?:\[\s*)?((?:['"`][^'"`]+['"`]\s*,?\s*)+)/g)].flatMap((m) => [...m[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map((x) => x[1]));
    for (const s of styleUrls) {
      const abs2 = path.resolve(dir, s);
      if (fs.existsSync(abs2)) files.push(rel(abs2));
    }
    components.push({
      id: className,
      name: humanise(className),
      className,
      route: null,
      selector,
      files,
      hasForm: /<form[\s>]|formGroup|formControlName|<ck-(input|select)/i.test(template),
      hasTable: /<table[\s>]|<ck-grid|<ck-table/i.test(template),
      lines: template ? template.split('\n').length : 0,
    });
  }
  for (const c of components) c.route = routes.has(c.className) ? `/${routes.get(c.className)!.replace(/^\//, '')}` : null;
  // Routed pages first (by address), then the other components (by name)
  return components.sort((a, b) => (a.route && !b.route ? -1 : !a.route && b.route ? 1 : (a.route ?? a.name).localeCompare(b.route ?? b.name)));
}
