# Resume notes (read this first when picking the work up again)

Last updated: 2026-11-30. Launchpad version 0.7.0, server API level 8. Repository: https://github.com/skumar-sarvan/Project-Launchpad (branch `main`).

## What Launchpad is

A local tool (Node 24 server in `apps/server`, Angular 22.3 UI in `apps/ui`) that lets a developer open or create an Angular project and build or change pages by prompting an assistant. The assistant runs through the developer's own Claude Code sign-in (no API key). Every change is a diff the developer approves, backed up and undoable. See `README.md`, `AGENTS.md` (the rules), `CHANGELOG.md` (what changed and what was or was not verified) and `docs/LAUNCHPAD-PLAN.md` (the original plan).

Run it: `npm run setup`, `npm run build`, `npm start` (or `npm run dev`). Tests: `npm test` (server 301, UI 42 at the time of writing). Types: `npm run typecheck`. After any server change, restart Launchpad (a running copy is old code).

## What exists and works (all committed and pushed)

- Open a project (checks it, learns how it is written automatically, opens the Build screen) or plan and create a new one (describe, questions, editable plan, folder, create).
- The assistant through Claude Code: `claudecode.ts` (find and run `claude`), `mcp.ts` (local tool endpoint, per-run secret), `claude-turn.ts`, `claude-agent.ts`. Claude Code is run with no tools of its own, in a private folder, API key removed from its environment. One run per developer turn, continued with `--resume`. Tested with a stand-in (`apps/server/test/fixtures/fake-claude.mjs`) and once for real with a one-tool test. **A full real conversation has not been run** (to spare the Claude plan).
- Skills: built-in CoreKit and ck-auth (`skill/ck-page-builder`, `skill/ck-auth`), taught libraries, project style ("house") skills learned on open (`autolearn.ts`).
- Preview (`devserver.ts`): runs `ng serve`, counts as running only when the build worked and the page loads (`probePage`).
- API and environments screen (`envconfig.ts`), pages list (`pages.ts`), accessibility checks (`a11y.ts`), skill update checks (`skillupdates.ts`), project health (`check.ts`), undo and redo (`apply.ts`), history.
- A clickable mockup of the new design: `docs/mockups/workspace.html`.

## The redesign in progress (decided with the owner)

The owner finds the navigation confusing and wants a quick-start tool where prompting is the centre, with full control of the project (logging, error handling, versioning). Decisions:

- **Layout:** a top bar instead of the sidebar (project switcher, Open in VS Code, Preview, Project, quick find, colours, settings). Below it a **left and right view**: the conversation and prompt on the left, a **workbench with tabs on the right**: Pages, Review (the diff of what the assistant proposes, switches in when a result arrives), Preview (the running app in a frame), Activity (changes, undo and redo, the log).
- **Project** (one button) opens a page with tabs: Overview and health, API and sign-in, Theme, Knowledge (skills and teach). "Skills" is renamed "Knowledge", "project style" is "this project's conventions".
- **Prompting:** `@` picks a page, `/` picks an action, chips under the box do the same. Small changes go straight to a diff, larger ones ask at most three questions with suggested answers.
- **Open in VS Code:** a `vscode://file/<folder>` link (set `window.location`, Angular's sanitiser would block it as a link). No command is run.
- **Versioning:** git checkpoints plus version bumps: show branch and uncommitted changes, offer a checkpoint commit before applying, a history to roll back to, and a button to bump the app version with a changelog line and a git tag.
- **Theme wizard** (after the layout): modelled on an existing internal setup wizard (do not name client projects in this repository). Brand colours (primary, secondary, accent) with a derived light and dark palette and contrast checks, corner style, font pair, logos, optional fetch of brand colours from the project's API (`GET {baseUrl}brand-settings`, using the API screen's settings). It writes a settings file (`src/brand/theme.json`), CSS variables (`src/styles/_tokens.scss`) and a small `theme.ts`, through Launchpad's fixed writer with diff, backup and undo. A live preview sits on the right, outlining where a setting is used.
- **Understanding an existing project:** read the project's own `src/environments/*.ts` (and sign-in setup, library versions, routes) to prefill the API screen and a "what I found" strip, each value showing where it came from. Today the API screen only reads the file Launchpad itself writes, so it starts blank. This is a known gap to fix first.
- **Smaller improvements:** reopen the last project and conversation, up-arrow for the last prompt, warn about uncommitted git changes before applying, show plan usage (Claude Code reports rate limit events), a Stop button with elapsed time, a readiness checklist (Claude Code, Node, CoreKit feed sign-in), saved prompts, copy buttons for routes, plain wording.

### Staged plan and where it stopped

1. **Shell and workspace** (in progress). Done so far: nothing of this stage is committed except the mockup. **Uncommitted scratch files in `apps/ui`**: `_top.html` (the new top bar markup, to be spliced into `src/app/app.html` replacing the `<nav class="lp-side">` block up to `<main id="main"`) and `_shell.scss` (to replace `src/app/app.scss`). They are not wired in yet. Still to do for this step: `app.ts` needs `recentProjects()`, `openRecent(path)`, `openInVsCode()`, `hubOpen()` (true when `ws.view()` is `project`, `api`, `skills`, `learn` or `theme`), `hubTabs` (Overview=`project`, API and sign-in=`api`, Theme=`theme`, Knowledge=`skills`) and the main area class `lp-main`. Then rebuild `build-step` into the left and right view (a `workbench` component with the four tabs, reusing `pages-panel`, `proposal-card`, `history-panel`, and an iframe for Preview using DomSanitizer's resource URL bypass).
2. Understanding: environment-file detection and the "what I found" strip.
3. Theme wizard.
4. Control: project log (server log file under the user's `.launchpad` folder plus an Activity tab), friendlier error handling with "copy diagnostics", git checkpoints, version bumps.
5. Real end-to-end proof: a full conversation through the real Claude Code, a CoreKit project created with a CoreKit sign-in, then a developer trying it.

## Stage 1 progress (2026-12-01)

- **Rebuilt 2026-12-01 to the owner's flow (not committed).** Home = project picker and creator only. Gear menu = Settings and Skills (the skills page and the Teach wizard). An open project shows a **Pages** list with Edit with AI and New page (`build-step.*`, `screen()` is 'pages' or 'assist'). The assistant is chat on the left and Changes, Preview, History tabs on the right. `@`, `/` and up-arrow in the request box. An earlier four-step wizard was dropped. `ng build` and 42 UI tests pass. **Not looked at in a browser yet, no unit tests for the new logic.** Next: look at it and fix what is rough, tests for `screen()` and the picker, git checkpoints, reopen last project, environment-file detection (old stage 2), theme wizard, project log.
- Earlier, an attempt was **reverted at the owner's request.** A first attempt spliced `_top.html` into `app.html`, replaced `app.scss` with `_shell.scss` and added `hubTabs`, `hubOpen`, `recentProjects`, `openRecent` and `openInVsCode` to `app.ts`. It built fine with `ng build`, but it was undone with `git checkout` of those three files. They are back to the committed version. The scratch files `apps/ui/_top.html` and `_shell.scss` are still there, untouched, so stage 1 starts again from the "still to do" list above.
- Reminder for the redo: the `openInVsCode` regex needs care (see the gotcha below), and with no project open there is no menu route to Skills, Theme or Learn in the new layout. Decide where those live.
- Known gap: with no project open there is no menu route to Skills, Theme or Learn (only the quick find palette). Decide where those live.
- Gotcha hit again: a patch script via shell halved a regex backslash. Avoid regex literals with backslashes in shell patches.

- **2026-12-01, later:** the owner approved the mockup `docs/mockups/launchpad-v2.html` and asked for easy-to-read Q&A and faster page creation (3+ minutes for a simple page). Done: Q&A stepper (`ask-card.ts`), collapsible spec (`spec-card.ts`), Pages prompt box, progress steps, quick mode (API level 9, `QUICK_NOTE`). **Still to do: time a real run to confirm the saving (add timing in the server log), per-page model choice (Sonnet or Opus), and look at everything in a browser. (The top bar is now simplified: Project menu, Search, Settings menu; the pages list is clean rows.)**

- **2026-12-01, latest: the interface was rebuilt from scratch** in `apps/ui/projects/web` (new design system from the mockup, no Bootstrap, old app untouched and available with `LAUNCHPAD_UI=classic`). See the CHANGELOG entry "New interface, built from scratch". **Next:** the owner looks at it and says what is off (new-project wizard added; untested against a real create); then port what is missing (Project overview and health, API and sign-in, theme), add tests, find out why the preview of the test project did not start (the Preview tab now shows the log), time quick mode on a real run, git checkpoints. Nothing is committed.

## Side work: Visual Composer reference skill (started 2026-12-01, not committed)

Update: all four `rendering/` contract files now exist and the key warnings are in `SKILL.md` section 7b.

A reference skill about the Visual Composer (page builder) of an Angular CMS admin app and its storefront, in `skill/visual-composer/` (neutral wording, no client names). It is documentation only and is not registered as a Launchpad skill.

- Done: `SKILL.md` (how it works), `INDEX.md`, `ADDING-A-MODULE.md`, `reference/` (one file per palette group: content, media, design, commerce, components), `rendering/page-and-layout.md`, `rendering/commerce-feeds.md`, `rendering/content-media.md`.
- Pending: `rendering/components.md` (written by a background agent; check it exists and is complete), then a cross-check of the three rendering files against each other, and folding the admin-versus-storefront mismatches into `SKILL.md` as warnings.
- Corrected: a Page is content type 2 (older docs say 0). **Open:** admin status enum has Published = 4 but the storefront filters `Status = 1`. Check the real API enum before saving pages outside the admin form.
- Idea proposed, not started: a local MCP server with `list_modules`, `get_module`, `validate_page`, `build_page` (and optionally `save_page`, draft-only). Waiting on the owner's choice of standalone tool or part of Launchpad.
- Other skills in the source repo not yet captured: its own `ck-controls-form` and `ck-grid-list` skills, forms builder, email builder, SEO and slug modules.

## Known issues and unverified things

- A full real conversation through Claude Code with Launchpad's full instructions has not been run. The CoreKit project creation path has not been run end to end by the assistant (it needs a CoreKit feed sign-in). The owner's own run showed: a peer-dependency conflict (`ck-auth` 22.0.1 asks for `zone.js ~0.15`, Angular 22 uses 0.16), handled by the automatic `--legacy-peer-deps` retry, then blocked install scripts that Launchpad approves and rebuilds. The owner reported a problem after that point but only the install log was seen: the failure card text is still needed.
- The ck-auth skill was learned from version 19.0.12 typings. Angular 22 projects use a newer package.
- The wizard UI is plain Bootstrap, not `ck-controls` (needs feed access).

## Working rules that matter

- Commit and push after every checkpoint (the owner's Claude plan is nearly used up and the session can end suddenly): `git add -A`, `git commit`, `git push origin main`. End commit messages with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- **Keep the repository free of client project names and details.** Use neutral examples such as `acme`. Reference material lives outside the repository (the owner keeps private samples in `d:\Projects\Launchpad-private-samples`).
- Safety rules in `AGENTS.md` still apply: never write outside the project, never write `package.json`, `angular.json` (except Launchpad's own fixed wiring code), `tsconfig*`, `*.generated.*`, `.env*` or `environment.local.*` from the assistant, never read secret files, never call Claude from tests.
- Tooling gotcha for whoever edits with shell commands: inside bash commands, doubled backslashes get halved, which silently breaks regexes. Write patch scripts with the file-writing tool (not shell heredocs), run them with `node`, then delete them. Scratch scripts start with `_` and must not be committed.
- UI tests: `npx ng test --watch=false` in `apps/ui`. Server tests: `npm test` in `apps/server`. Keep both green before each checkpoint.
