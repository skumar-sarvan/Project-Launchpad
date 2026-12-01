# Resume notes (read this first when picking the work up again)

Last updated: 2026-12-01. Launchpad 0.7.0, server API level 10. Repository: https://github.com/skumar-sarvan/Project-Launchpad (branch `main`).

## What Launchpad is

A local tool (Node 24 server in `apps/server`, Angular 22.3 screens in `apps/ui`) that lets a developer open or create an Angular project and build or change pages by prompting an assistant. The assistant runs through the developer's own Claude Code sign-in (no API key). Every change is a diff the developer approves, backed up and undoable. Read `README.md` (what it does), `docs/SETUP.md` (new computer), `AGENTS.md` (the rules) and `CHANGELOG.md` (what changed, and what was and was not verified).

Run it: `npm run setup`, `npm run build`, `npm start` (or `npm run dev`). Tests: `npm test` (server 327, UI 41). Types: `npm run typecheck`. After a server change, restart Launchpad. After a UI change, run `npm run build`.

## What exists

- **Screens (all in `apps/ui/src/app`):** Projects, Start a new project (describe, questions, plan, folder, create, with a CoreKit module checklist), Pages, Assistant (chat left; Changes, Preview, History right), Project overview and health, API and sign-in, Theme wizard, Skills, Settings, first-run Welcome (Claude Code install and sign-in), quick find (Ctrl K).
- **Server:** `claudecode.ts` (find and run `claude`, `signInClaude`), `mcp.ts`, `claude-turn.ts`, `claude-agent.ts` (quick mode is `QUICK_NOTE`), `theme.ts` with `apps/shared/theme-core.ts`, `scaffold.ts` (`CK_MODULES`), `apply.ts` (backup, history, undo; byte-safe for logos), `devserver.ts`, `envconfig.ts`, `pages.ts`, `a11y.ts`, `check.ts`, skills (`skills.ts`, `libscan.ts`, `learn.ts`).
- **Skills:** built-in `skill/ck-page-builder` (CoreKit controls), `skill/ck-auth`, `skill/ck-grid`. `skill/visual-composer` is reference notes only.
- **Design record:** `docs/mockups/launchpad-v2.html` (the approved layout) and `theme-wizard.html`.

## Decisions made with the owner (2026-12-01)

- Flow: Projects, then Pages, then the Assistant. Chat on the left, updates on the right. Clean and minimal look. Core loop first.
- Quick mode on by default (no questions or spec). The developer still approves every file.
- The old Bootstrap screens were deleted. They are in git history (commit `9fd5368` and earlier).
- Settings no longer has an API key field. Claude Code is the only route in the screens (the server can still use a key).

## Not done, in order

1. **Look at everything running in a browser.** The Theme wizard, the module checklist, the Welcome screen and the Project and API screens have compiled and been tested in pieces, but nobody has clicked through them.
2. **Run the real flows once:** create a project with the module checklist (CK Grid's version range follows the Angular version and was never tried against the feed), sign in with a signed-out Claude Code, apply a theme to a real project and undo it.
3. **Time quick mode** on a real run and show where the minutes go (the owner reported 3+ minutes for a simple page before quick mode).
4. **Per-page model choice** (Sonnet for simple pages, Opus for harder).
5. **Skills screen:** the old one could browse a skill's components, export a skill to a folder and import one. The new one lists, turns on or off, removes and teaches only.
6. **Git checkpoints and version bumps** (commit before applying, a history to roll back to, bump the app version with a changelog line and a tag).
7. UI tests for the screens (only the logic is tested today).

## Working rules that matter

- Commit and push after a checkpoint, ending commit messages with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. The owner has to allow the push if the tool asks.
- **Keep the repository free of client project names and details.** Use neutral examples such as `acme`. The test `builtin-skills.test.ts` checks the grid skill for client names.
- The safety rules in `AGENTS.md` apply: never write outside the project, never write `package.json`, `angular.json` (except Launchpad's own fixed wiring), `tsconfig*`, `*.generated.*`, `.env*` or `environment.local.*` from the assistant, never read secret files, never call Claude from tests. Never read `~/.launchpad` (it holds secrets).
- Tooling gotcha: inside bash commands, doubled backslashes get halved, which silently breaks regexes and Windows paths. Write patch scripts with the file tool, run them with `node`, then delete them. Use forward slashes in paths.
- Windows may refuse to rename a folder something has open (EPERM). Copy instead.
