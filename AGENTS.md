# Launchpad workspace

This folder is the home of **Launchpad**: a local Angular wizard with a built-in AI assistant that writes pages using only `@ck-core/ck-controls`. It runs on the developer's computer and is never part of a project.

## Current phase: working version 0.7.0 (first built 2026-11-30)

The owner asked for a working project on 2026-11-30, so development has started. Read [README.md](README.md) first, then [docs/LAUNCHPAD-PLAN.md](docs/LAUNCHPAD-PLAN.md). Version 0.5.0 made Launchpad multi-library (skills, taught from a package or docs), added the new-project planner and the project health screen, and reworked the UI into a menu-based shell. See [CHANGELOG.md](CHANGELOG.md).

| Folder | What it is |
| --- | --- |
| `apps/server` | Local server (Node 24, TypeScript run directly, Express). Reads and writes project files, calls Claude, runs the checks. Tests: `npm test` |
| `apps/ui` | The screens (Angular 22.3, plain-CSS design system in `src/styles.css`, no CSS framework). Tests: `npm test` inside `apps/ui` |
| `apps/shared` | Pure code used by both the server and the UI (`theme-core.ts`: palette maths, contrast, theme validation, the files a theme writes). No imports, so Node and Angular both run it |
| `apps/server/src/skills.ts`, `libscan.ts`, `learn.ts` | Skills: the manifest, the store (built-in plus `~/.launchpad/skills`), reading a package's typings, and writing a draft guide |
| `apps/server/src/planner.ts`, `plan.ts` | The new-project planner (questions, then a plan) and saving the plan into the project |
| `apps/server/src/check.ts` | The project health checks shown on the Project screen |
| `apps/server/src/devserver.ts` | The preview: starts and stops a project's own `ng serve` |
| `apps/server/src/envconfig.ts` | The API settings screen: writes the environment files and the "uat" and "production" builds in angular.json, and tests an address |
| `apps/server/src/a11y.ts` | Accessibility checks for templates and styles, and the whole-project scan |
| `apps/server/src/pages.ts`, `projectstyle.ts`, `skillupdates.ts` | Finding a project's pages, learning how a project is written, and comparing skills with installed versions |
| `skill/ck-grid` | The built-in ck-grid skill (list pages with `ck-responsive-grid`). Reference pages made from the package typings, guide written by hand |
| `skill/visual-composer` | Reference notes about a page-builder CMS (not registered as a skill) |
| `skill/ck-auth` | The built-in ck-auth skill (login, forgot password, guards). Learned from the package typings, then the guide was written by hand |
| `skill/ck-page-builder` | What the assistant knows. The server turns it into the system prompt, so editing the playbooks changes behaviour. Keep it tool-neutral |
| `trials` | Sample pages from running the skill as different developers, and a prototype checker. Test material, not the product |

Run it with `npm run setup`, `npm run build`, `npm start`. Run all tests with `npm test` and types with `npm run typecheck`.

## Rules for working here

- **Safety first.** The server must never write outside the opened project, never write `package.json`, `angular.json`, `tsconfig*`, `*.generated.*`, `.env*` or `environment.local.*`, and never read files that can hold secrets. These rules live in `apps/server/src/paths.ts` and have tests. Do not loosen them without asking the owner.
- Commands run on the developer's computer (`npx`, `npm`) are written in Launchpad's own code only (`apps/server/src/scaffold.ts`). Anything from the browser (project name, Angular version) is checked against a strict pattern first. Never build a command from free text.
- Never put a CoreKit login in a project. `scaffold.ts` writes only the registry address. Each developer signs in on their own computer.
- Claude is called only from the server. The API key lives in the user's profile (`~/.launchpad/secrets.json`) and never goes to the browser or into a project.
- Every change the assistant makes is shown as a diff, approved by the developer, backed up, and undoable. Keep that.
- The assistant's behaviour changes through `skill/ck-page-builder`, not through code, wherever possible.
- Default model is `claude-opus-5-5`. It is a setting.
- **CoreKit feed credentials:** the CoreKit feed needs credentials in the user's own `.npmrc`. Never copy credentials into this repo, and do not use credentials from another project's `.npmrc` without the owner saying so.
- **Taught libraries are data, never code.** `libscan.ts` only reads a package's typings and README as text. It never runs, imports or installs anything from the library. An imported skill may contain only `.md`, `.json` and `.txt` files, no links, within the size limit, and may not replace the built-in skill. Keep those limits.
- **API level.** When a server route or its response changes in a way the page depends on, raise `API_LEVEL` in `apps/server/src/config.ts` and `EXPECTED_API_LEVEL` in `apps/ui/src/app/store.ts` together. The page then tells a developer with an old server to restart.
- **CoreKit rules apply only to projects that use CoreKit.** The guard, the instructions and the tools take the project's skills as input. Do not bring CoreKit wording into a taught library's behaviour.
- **The theme wizard writes only fixed files** (agreed with the owner on 2026-12-01, mockup in `docs/mockups/theme-wizard.html`): `src/brand/theme.json`, the tokens file (`src/styles/_tokens.scss` or `tokens.css`), `src/app/brand/theme.ts`, logo files in `src/assets/brand`, and one import line at the top of the app's styles file. It goes through `applyFiles`, so every theme change is backed up, listed in History and undoable. Every value is checked by `validateTheme` (`apps/shared/theme-core.ts`) before it reaches a file, file names are chosen by Launchpad and never taken from the browser, and logos are checked by type and size (SVG with scripts is refused). Colours fetched from a project's API are only read and shown. They are never written until the developer applies. The API key is sent only to the project's own API address.
- **Preview runs only fixed commands.** `devserver.ts` runs `npx ng serve` with a port Launchpad picks and a configuration name from a short list that is also checked against the project's angular.json. Nothing from the browser goes into a command. Every preview server is stopped when Launchpad closes.
- **The API screen writes only fixed files** (`src/environments/environment*.ts`, `environment.model.ts`, `launchpad-api.json`) and may add missing "uat", "production" and "development" setups to angular.json, never removing or lowering anything. It is Launchpad's own code, like the CoreKit wiring in `scaffold.ts`. The assistant still must not write angular.json or any environment file through `paths.ts`. Values are written as JSON string literals and addresses must be http or https. The address test refuses other schemes and link-local addresses. The values are public by design (a browser app sends them), and the screen says so.
- **A project with no known library is plain Angular.** The assistant gets `plainPrompt()` and the guard runs with no CoreKit rules (`plain = true`). An empty skill list must never fall back to CoreKit behaviour. Only the no-argument calls kept for tests and old callers do that.
- **ck-auth is a built-in skill, not part of the CoreKit base text.** Every skill except `corekit` gets its own section in the instructions and its own catalogue in the guard.
- **Accessibility findings are warnings, never errors.** They must not block a proposal.
- **The first-run sign-in is Claude Code's own.** `signInClaude` runs the fixed command `claude auth login` (nothing from the browser goes into it) and then asks Claude Code whether it worked. Launchpad never reads, copies or stores the sign-in.
- **The CoreKit module list is one place.** `CK_MODULES` in `scaffold.ts` drives the new-project checklist and the install. Module ids from the browser are checked against it, and CK Controls is always included.
- **Built-in skills:** `skill/ck-page-builder` (CoreKit controls), `skill/ck-auth` and `skill/ck-grid`. Each is registered in `main.ts`. `skill/visual-composer` is reference material only and is not registered.
- **Claude Code is run with no tools of its own.** `claudecode.ts` always passes `--tools ""`, `--strict-mcp-config`, a private empty working folder, `--setting-sources local` and `--disable-slash-commands`, and removes `ANTHROPIC_API_KEY` and similar from its environment. Its only tools are Launchpad's, through `mcp.ts`, where each run has its own secret address that stops working when the run ends. Do not give it Write, Edit or Bash, and do not point it at the project folder: every change must still be a diff the developer approves. Launchpad never reads, copies or stores the developer's Claude sign-in. The tests use the stand-in in `test/fixtures/fake-claude.mjs`.
- **A project's own style ("house" skill) is not a library.** Use `libraryPacks()` wherever the question is "does this project use a UI library": the choice between CoreKit and plain Angular instructions (`Knowledge.promptFor`), the guard's `plain` flag, the health check, the planner's list and "Building with". Learning it on open (`autolearn.ts`) must never call Claude and must never write outside the project's git-ignored `.launchpad` folder and Launchpad's own user folder.
- **Pictures in the chat are memory only.** `images.ts` checks the type from the picture's own bytes (PNG, JPEG, GIF, WebP; never SVG), the size (4 MB) and the count (4). They go to Claude Code inside one structured message and are never written to disk, the project or history. Do not add a folder, `--add-dir` or a file tool to make pictures work: that would give Claude Code access it must not have.
- **Keep the repository free of client project names and details.** Use neutral examples (for example `acme`) in code, tests, docs and skill text.
- Tests must not call Claude. Use the scripted fake in `apps/server/test/helpers.ts`.

## Decisions still open

See section 15 of the plan. Most relevant now: building the wizard UI with `ck-controls` (needs feed access), the published package name (D12), and creating a new project from a skeleton.

## Writing style for the docs

- Plain English, short sentences, tables for facts. Australian spelling.
- Mark anything not yet decided as **To decide** and add it to the open questions.
- Name the source of each fact (a file path, a package version, or "decided by the owner on <date>").
- Record each change in [CHANGELOG.md](CHANGELOG.md).
