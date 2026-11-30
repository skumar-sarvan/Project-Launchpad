# Launchpad: Plan

| | |
| --- | --- |
| Owner | Designpluz (Kumar) |
| Version | 0.3 (draft for review) |
| Date | 26 Nov 2026 |
| Status | **Planning. No code.** Development was started and then stopped on 26 Nov 2026. The owner wants the documentation finished, with more options explored, before any development |
| Workspace | `D:\Projects\AI Project Manager` (not a git repo yet) |
| Builds on | An existing setup wizard, an existing storefront project, an existing mobile web project, `@ck-core/ck-controls` 22.3.3 |

Changes between plan versions are listed in [CHANGELOG.md](../CHANGELOG.md).

## 0. Start here

This section is for anyone, person or AI agent, picking up the work.

- **What Launchpad is:** a tool that sets up a new Angular project, configures it, applies the client's theme and brand, and has a built-in AI assistant that writes pages using only the `@ck-core/ck-controls` UI library. It runs next to a project and is never shipped with it.
- **Where we are:** phase 0, documentation. Nothing is built. The workspace holds only this plan and `CHANGELOG.md`.
- **What to do next:** the documents in section 16, in that order, then the open questions in section 15. Ask the owner before deciding anything marked "To decide".
- **What not to do:** do not scaffold, install packages or write code until the owner says development can start. An earlier attempt was removed for this reason.
- **What is settled:** section 1. Do not reopen those decisions without the owner.
- **Facts already checked:** section 3 (existing projects) and section 13 (`ck-controls` 22.3.3).

## 1. Decisions so far

All decided by the owner on 26 Nov 2026.

| # | Topic | Decision |
| --- | --- | --- |
| D1 | Name | **Launchpad** |
| D2 | What it is | A high-level project setup wizard, built with **Angular**, with a built-in AI assistant |
| D3 | How it runs | A **local web wizard** on the developer's machine (Angular UI plus a small local Node server) |
| D4 | Projects it creates | **Any kind of Angular project.** Launchpad sets up a generic skeleton. The project-specific screens are built afterwards |
| D5 | UI library | **Always `@ck-core/ck-controls`**, latest version (22.3.3 on 26 Nov 2026). If a request needs an element that `ck-controls` does not have, the AI must tell the developer |
| D6 | When CK has no element | The AI stops and offers choices: the closest CK element, a combination of CK elements, or a custom component marked as non-CK |
| D7 | AI provider | **Anthropic Claude** |
| D8 | How AI changes are applied | A **diff for each file, approved by the developer**, with backups and undo |
| D9 | Claude key | **One shared key for now** (see the risk in section 14) |
| D10 | Shipping | Launchpad **never ships with a project**, can be removed at any time, and can be upgraded |
| D11 | Install | Published to the **CoreKit Azure feed** and run with `npx`. Nothing is installed in the project |
| D12 | Package name | **`@ck-core/launchpad`** (needs the CoreKit team's agreement) |
| D13 | Footprint in a project | Generated theme and config files, plus a **git-ignored `.launchpad/` folder**. Deleting that folder removes every trace |
| D14 | Skeleton location | **Inside the Launchpad repo**, versioned together with Launchpad |
| D15 | Versioning | **Semantic versioning with a changelog** (`CHANGELOG.md`, Keep a Changelog format) |
| D16 | `ck-controls` documentation | The owner will **share the docs as a zip**. Not received yet |
| D17 | Way of working | **Documentation first**, with more options explored, then development |

## 2. Summary

Launchpad is a setup wizard with a built-in AI assistant, made with Angular, that runs on the developer's machine. It is a tool next to the project, never part of it. In one place you can:

1. **Set up** a new Angular project from the Launchpad skeleton, with `ck-controls` ready to use.
2. **Configure** it: client name, environments, API addresses, tenant, features.
3. **Theme and brand** it: colours, fonts, corners, logos, favicon, app icons.
4. **Build pages with AI**: describe a page, and the assistant writes the code. It always uses `ck-controls` and tells you when a request needs an element that `ck-controls` does not have.

Launchpad is installed from the CoreKit feed and run with one command. It leaves only the project's own files behind, and the project builds and runs without it. It has its own version number and changelog and can be upgraded at any time.

## 3. What we have today

| Piece | Where | What we take from it |
| --- | --- | --- |
| An existing setup wizard | Internal tool, plain JavaScript | The logic worth keeping: brand fetch, derived light and dark palette with contrast checks, token categories, image checks, diff, backups, undo, config migration, tests. Its UI would be rebuilt in Angular |
| Its config file | Internal, schema 4 | The starting point for Launchpad's project config. Existing values can be imported |
| An existing storefront project | Angular 22.3, `ck-controls` 22.3.x | Patterns for the skeleton: theme load order, API service layer, interceptors, guards, per-environment config, version bump script, module registry. Post-install patch scripts for `ck-controls` and `ck-grid` |
| An existing mobile web project | Angular 21, `ck-controls` 19.x | Generated tokens, brand fallback and override, loading, empty and error states, dev tools |
| `@ck-core/ck-controls` | CoreKit feed, latest **22.3.3** (24 Nov 2026) | The only UI element library. Facts in section 13 |
| An existing AI assistant project | Internal | The pattern for calling Claude from a server with the key kept off the browser |

Things to know about the existing projects:

- Some existing projects keep credentials and keys in git (feed password, API key, AES key and iv, map key). Launchpad and its skeleton must not copy this.
- The two Angular projects use different versions (Angular 21 and 22, `ck-controls` 19 and 22). The skeleton uses one: Angular 22.3 with `ck-controls` 22.3.3.

## 4. Goals and non-goals

### Goals

1. A new project, branded and pointing at the client's dev API, in minutes.
2. An AI assistant that writes pages, components and services into the project, using only `ck-controls` for UI elements, and says so clearly when it cannot.
3. Every change the AI makes is shown as a diff, approved by the developer, backed up, and can be undone.
4. Launchpad never ships with a project. Removing it takes one step and breaks nothing.
5. Launchpad has its own semantic version and changelog, and is upgraded with one command.
6. Keep what works in the existing wizard: preview, diff before save, backups, undo, tests.
7. Developers of every skill level can use it (section 14 and the personas document in section 16).

### Non-goals for the first version

- A hosted, multi-user app. Launchpad runs on the developer's machine.
- Non-Angular projects. The Expo shell keeps its own wizard for now (section 15).
- Backend or API setup. Launchpad points projects at an API that already exists.
- Replacing Cursor. How the two work together is still open (section 15, question Q1).

## 5. How it works

```
Developer's machine
 └─ npx @ck-core/launchpad            (never installed inside the project)
     ├─ Launchpad server (Node)        reads and writes project files, runs ng commands,
     │                                 calls Claude, keeps the API key
     └─ Launchpad UI (Angular + ck-controls), opened in the browser at localhost
          │
          └─ works on ──> Project folder (any Angular project made from the skeleton)
                           ├─ src/...                      the project's own code
                           ├─ *.generated.*                theme and config written by Launchpad
                           └─ .launchpad/  (git-ignored)    settings, history, backups
```

- The browser never sees the Claude key or touches the disk. Everything goes through the local server, which listens on `localhost` only and checks a session token on each call.
- Launchpad writes only inside the project folder you opened, and refuses paths outside it.
- The Launchpad UI is built with `ck-controls` itself, so the team sees the library in use every day.

## 6. The skeleton

Launchpad creates new projects from one skeleton: a clean, client-free Angular project. Each kind of app (storefront, mobile web, admin, portal) is then built on top of it with the assistant. Presets for those kinds can come later.

| Area | What is in it |
| --- | --- |
| Versions | Angular 22.3, `ck-controls` 22.3.3, `ck-auth` 22, ng-bootstrap 21, Bootstrap 5.3, TypeScript and Vitest at the versions Angular 22.3 expects |
| `ck-controls` set-up | `CkControlsModule.forRoot(...)` and providers wired, styles imported, `ck-toasts` in the app shell, any post-install patch needed for 22.3.3 |
| App shell | Header, navigation (`ck-side-nav`), footer, router outlet, page title strategy, not-found page |
| Auth | Login, forgot and reset password, auth guard, token interceptor, using `ck-auth` |
| API layer | Base API service, headers and response interceptors, error mapping, one example service with a mapper and test |
| Theme | Generated tokens, theme load order (tokens, then theme, then global, then layout), light and dark |
| Environments | `environment.ts` for local, dev, UAT and prod, with secrets kept out of git (section 8) |
| Patterns | One example page each for list, detail and form, with loading (skeleton), empty and error states |
| AI context | `AGENTS.md` and `.cursor/rules/`, so Cursor follows the same rules as the Launchpad assistant |
| Build | Scripts for dev, UAT and prod builds, version bump, `web.config` per environment |

The skeleton lives in the Launchpad repo (D14) and is versioned with it. Each Launchpad release names the skeleton version it creates projects from.

## 7. Project config

Launchpad keeps a project's settings in `.launchpad/config.json` inside the project (git-ignored). The format grows from the existing wizard's brand config (schema 4), so existing configs can be imported.

| Section | Holds |
| --- | --- |
| `schemaVersion` | The config format version. Launchpad migrates older files when it opens them |
| `project` | Client name, short code, display name |
| `company` | Legal name, support email, phone |
| `environments` | For local, dev, UAT and prod: site address, API addresses, tenant ID, portal type |
| `brand` | Primary, secondary and accent colours, logo files, favicon, app icon |
| `webTheme` | All design tokens (colours light and dark, spacing, radius, font sizes, fonts, shadows, layout) |
| `features` | Switches such as social sign-in and card payments |
| `ai` | Model, extra project rules, approved non-CK elements (section 9) |

**To decide:** whether a team needs to share these settings (Q5). If so, a committed copy can be exported with secrets removed.

## 8. Secrets

- The Claude key is stored in the user profile (`%USERPROFILE%\.launchpad\secrets.json`), never in a project. For now it is one shared key (D9).
- Project secrets (API key, AES key and iv, Maps key) go into `.launchpad/secrets.json` in the project, which is git-ignored. Launchpad writes them only into git-ignored files such as `src/environments/environment.local.ts`, or prints the pipeline variables to set for UAT and prod.
- Public values (OAuth client IDs, payment public keys) can stay in the normal environment files.
- Launchpad never sends secrets to the AI. Environment files are masked before any file is added to a prompt.
- The CoreKit feed password is never committed. The repo's `.npmrc` holds only the registry line; each developer keeps the credentials in their user `.npmrc`.

## 9. The AI assistant

### What it can do

- Build a page from a description: route, component, template, styles, service calls, mapper, test.
- Add a component, a service, a form or a dialog.
- Change an existing page ("add a status filter to the orders list").
- Explain which `ck-controls` element fits a need, with an example.

It uses Claude through the local server. The model is a setting with a sensible default.

### What it knows

For each request, the server builds the context from:

| Source | Contents |
| --- | --- |
| `ck-controls` knowledge pack | Every element and directive in the installed version: selector, inputs, outputs, form binding, content slots, a minimal example, when to use it and when not to. Built from the owner's docs (D16), the package typings and README, and checked against real usage in existing projects |
| Project rules | The skeleton rules (below) plus any project rules in `.launchpad/config.json` |
| Project map | Routes, pages, shared components, services and models, read from the project each time |
| Design tokens | The project's token names, so styles use `var(--...)` and never raw values |
| Related files | The files the request touches, plus one example page of the same kind |

The knowledge pack has its own version that matches a `ck-controls` version (for example pack `22.3.3`). If the project uses a `ck-controls` version that Launchpad has no pack for, it warns before writing code.

### Rules it follows

1. Every UI element comes from `ck-controls`. Plain HTML form controls (`<input>`, `<select>`, `<textarea>`, `<button>` for actions), other UI libraries and hand-made replacements for a CK element are not allowed.
2. Layout and text (`div`, sections, headings, lists, tables for display) use plain HTML and Bootstrap layout classes, styled with tokens.
3. Colours, spacing, radius, fonts and shadows come from tokens only.
4. Standalone components, signals and `inject()`, following the skeleton's folder layout. `ck-controls` elements are imported through `CkControlsModule` (they are not standalone).
5. API calls go through a service in `core/`. Components never call `HttpClient` directly.
6. Every data screen has loading (skeleton), empty and error states.
7. Accessibility: labels, roles, focus order and contrast.
8. Generated files (`*.generated.*`) are never edited.

### When a request needs an element CK does not have

The assistant checks its plan against the knowledge pack before it writes code. If something is not covered (for example a colour picker, a rating star, a signature pad, a rich chart), it stops and tells the developer:

> The request needs a **signature pad**. `ck-controls` 22.3.3 does not have one.
> 1. **Use the closest CK element:** `ck-upload` to upload a signed image.
> 2. **Compose from CK elements:** not possible for this one.
> 3. **Build a custom component:** a new `app-signature-pad` in `src/app/shared/non-ck/`, marked as non-CK.

The developer picks one. If they pick a custom component:

- It goes in `src/app/shared/non-ck/<name>/`, with a header comment naming it as a non-CK element.
- It is added to `docs/non-ck-elements.md` with the reason, the date and the request, so the CK team can see what to add to the library.
- It is added to the approved list in `.launchpad/config.json`, so the assistant can reuse it later without asking again.

### Check after writing

The assistant's rules are not trusted on their own. Before the diff is shown, Launchpad checks the generated code:

- Any HTML form control, unknown `ck-` selector, or import from a UI library that is not CK. Each one fails the check and is shown to the developer.
- Raw colour values, pixel spacing or fonts in component styles.
- Edits to generated files or to files outside the project.
- TypeScript and template errors (`ng build` for the changed files, or the Angular compiler on its own).

If the check fails, the assistant gets one try to fix it. If it still fails, the developer sees the problems next to the diff and decides.

### Applying the change

1. The developer writes the request, optionally with a screenshot or a design file.
2. The assistant replies with a short plan: files to add or change, CK elements to use, anything not covered by CK.
3. The developer confirms the plan (or answers the non-CK question).
4. The assistant writes the code. Launchpad runs the check.
5. The developer sees a diff for each file, and approves all of it, some of it, or none.
6. Launchpad backs up the files it is about to change into `.launchpad/backups/`, writes the approved files, and records the request, plan and files in `.launchpad/history/`.
7. **Undo** restores the last change. History shows every past request.

## 10. Theming and brand

There is one palette per project, built by the existing wizard's palette engine, moved into the Launchpad server:

1. Fetch the brand from `GET {api}brand-settings`, or type it in.
2. Launchpad works out the other light and dark colours and checks the contrast.
3. You can edit any colour. Edited colours are kept when the brand changes.
4. Launchpad writes `src/styles/_tokens.generated.scss`, `src/app/core/theme.generated.ts` and `public/brand/*`.
5. It also sets the CSS variables that `ck-controls` reads (`--color-primary`, the `--ck-control-*` family and the per-element hooks, see section 13), so the CK elements take the brand without extra work.

Logos and icons are uploaded once and Launchpad makes every size: favicon set, `apple-touch-icon`, web manifest icons. Files are checked by their bytes, and SVGs with scripts are refused, as in the wizard today.

## 11. What Launchpad leaves in a project, and removing it

| Stays in the project (normal project code, committed) | Launchpad's own folder (git-ignored) |
| --- | --- |
| Everything the skeleton created | `.launchpad/config.json` (settings) |
| `*.generated.*` theme and config files | `.launchpad/secrets.json` |
| Brand images in `public/brand/` | `.launchpad/history/` (requests and changes) |
| Code the assistant wrote and you approved | `.launchpad/backups/` |
| `AGENTS.md`, `.cursor/rules/`, `docs/non-ck-elements.md` | `.launchpad/knowledge/` (cached knowledge pack) |

To remove Launchpad from a project, delete `.launchpad/`. Nothing in the project imports from Launchpad, has it in `package.json`, or calls it at build time. The generated files are plain project files. Without Launchpad, change them by hand or keep them as they are.

To remove Launchpad from a machine, delete `%USERPROFILE%\.launchpad\` and clear the npx cache. There is nothing else to uninstall.

## 12. Versioning and releases

Launchpad follows [Semantic Versioning](https://semver.org/). Its changes are recorded in [CHANGELOG.md](../CHANGELOG.md), in the [Keep a Changelog](https://keepachangelog.com/) format. While Launchpad is in planning, the changelog records plan versions.

| Change | Version step | Examples |
| --- | --- | --- |
| Major | `1.x` to `2.0` | Config format that cannot be migrated, new Angular or `ck-controls` major in the skeleton, a removed feature |
| Minor | `1.2` to `1.3` | A new wizard step, a new knowledge pack, new checks, skeleton additions |
| Patch | `1.2.3` to `1.2.4` | Fixes, better prompts, wording |

Before `1.0`, minor versions may also break things. Each release will say so.

Each release states what it supports. The first target is:

| Launchpad | Skeleton | Angular | `ck-controls` knowledge packs | Config schema |
| --- | --- | --- | --- | --- |
| first release | same version as Launchpad | 22.3 | 22.3.3 | 5 |

Rules:

- **Upgrade** with `npx @ck-core/launchpad@latest`. On start, Launchpad shows its version and offers a newer one if the feed has it.
- **Config migration.** When Launchpad opens a project whose `.launchpad/config.json` is older, it backs the file up and migrates it, as the wizard's `migrate.js` does today. It refuses a config from a newer Launchpad and asks you to upgrade.
- **Knowledge packs** are released with Launchpad. A new `ck-controls` version means a new pack and a minor Launchpad release.
- **Skeleton changes** do not change existing projects. Launchpad can show what changed in the skeleton since the project was created, as a guide, not as an automatic merge.
- **Release steps:** update `CHANGELOG.md`, bump the version, run the tests, tag `v<version>`, publish to the CoreKit feed from the pipeline.

### Planned repo layout

```
AI Project Manager/                 the Launchpad repo
 ├─ apps/
 │   ├─ ui/                         Angular 22.3 + ck-controls: the wizard and the assistant
 │   └─ server/                     Node: project files, ng commands, Claude calls, checks
 ├─ libs/
 │   ├─ theme-engine/               from the wizard: color, brandderive, webtheme, defaults, validate, diff
 │   ├─ ck-knowledge/               knowledge packs per ck-controls version, and the script that builds them
 │   ├─ ck-guard/                   the checks in section 9
 │   └─ shared/                     types shared by UI and server
 ├─ skeleton/                       the Angular project template (D14)
 ├─ bin/launchpad.js                the npx entry point
 ├─ docs/
 ├─ CHANGELOG.md
 └─ package.json                    published as @ck-core/launchpad
```

### Wizard steps

| Group | Step | What it covers |
| --- | --- | --- |
| Start | 1. Project | Open a project folder or create one from the skeleton |
| Setup | 2. Client | Name, code, company, support details |
| Setup | 3. Environments | Site and API addresses per environment, tenant, secrets |
| Setup | 4. Features | Feature switches |
| Brand | 5. Brand | Fetch or enter, logos and icons |
| Brand | 6. Look and feel | Simple and advanced token editors, live preview using CK elements |
| Build | 7. AI assistant | Requests, plans, diffs, non-CK decisions, history and undo |
| Build | 8. CK catalogue | Browse every CK element with its inputs, outputs and a live example |
| Finish | 9. Save and build | Checks, diff, write, commands to run |

## 13. `ck-controls` 22.3.3 facts

Checked against the published package on 26 Nov 2026. The owner's docs (D16) will add usage detail.

### Package

- Name `@ck-core/ck-controls`, from the CoreKit feed: `https://pkgs.dev.azure.com/microknot/CoreKit/_packaging/CoreKit/npm/registry/`. The feed needs credentials.
- Recent versions: 22.3.0, 22.3.1, 22.3.2, 22.3.3. Updates are frequent, so the knowledge pack must be easy to rebuild.
- Peer dependencies: Angular 22.3 (including animations and platform-browser-dynamic), `@ck-core/ck-auth` `^22.0.1 || ^22.0.2-beta.17` (feed `latest` is `22.0.2-beta.17`), `@ng-bootstrap/ng-bootstrap` 21, `@popperjs/core`, Bootstrap 5.3, `bootstrap-icons`, `crypto-js`, `dayjs`, `guid-typescript`, `moment`, `moment-timezone`, `ngx-daterangepicker-material` 22.6, `rxjs`, `zone.js`, plus the older `angular-font-awesome`, `angular-moment` and `font-awesome`. Installing needs `legacy-peer-deps=true`, as in existing projects.
- Contents: one typings file (`types/ck-core-ck-controls.d.ts`, about 6,500 lines), a README that documents validation, `ck-password`, `ck-date-range`, `ck-slug-input`, `ck-upload`, `ck-locked-field`, styling and the side nav, SCSS style files under `src/lib/styles/`, and Angular schematics (`ck-details-component`, `ck-grid-component`, `ck-interface`, `ck-module`, `ck-service`).
- An existing project runs a post-install patch for 22.x. Check whether 22.3.3 still needs it.

### Modules and setup

- Elements are **not standalone**. Import `CkControlsModule` (and `SideNavModule` for navigation).
- `CkControlsModule.forRoot(config)` takes `{ apiUrl, defaultImage: { profile, default }, projectName, apiAuthentication: { header, key } }`.
- App-level providers: `provideCkValidationConfig(...)` (for example `CK_RECOMMENDED_FIELD_CONSTRAINTS`) and `provideCkDateTimeConfig({ timezone })`.
- Services include `ToastService` (`show`, `info`, `success`, `warn`, `error`, `delete` with undo, `toasts()` signal).
- Fields bind with reactive forms (`formControlName` inside a `formGroup`).

### Elements (selectors in 22.3.3)

| Group | Elements |
| --- | --- |
| Text and numbers | `ck-input` (types include text, number, email, tel, postcode, abn, url), `ck-textarea`, `ck-password`, `ck-otp`, `ck-multi-input` (`tag-input`), `ck-slug-input`, `ck-search` (`toggle-search`), `ck-locked-field` (display only) |
| Choice | `ck-checkbox`, `app-ck-radio`, `ck-toggle`, `ck-multi-select-2`, `ck-typehead`, `ck-tree-select`, `ck-tree-view` |
| Date and time | `ck-date`, `ck-date-range`, `ck-custom-datepicker`, `ck-dayPicker`, `ck-time`, `ck-select-time-picker` |
| Files | `ck-upload` (drop zone, tile, local file and gallery modes) |
| Actions | `ck-button` (`type`: submit, upload, cancel, button, default; `btnSize`: small, medium, large, fullWidth; `btnOutline`; `loading`), `ck-add-button` (`add-button`) |
| Dialogs and feedback | `ck-dialog`, `ck-dialog-frame`, `ck-confirm-dialog`, `ck-delete-dialog`, `ck-before-unload-dialog`, `ck-toasts`, `ck-error`, `ck-hint`, `ck-info-tooltip` |
| Navigation | `ck-side-nav` (signal inputs `items`, `collapsed`, `layout`; items use the `NavItem` model), `app-side-nav-item` |
| Other | `cy-history` |
| Directives | `appInputMask`, `animateNumber`, `ck-clickOutside`, `appConvertToSvg`, `ckInlineSvg` |
| Pipes | Safe HTML, initials, truncate, UTC to local time |

Element names changed between 19.x and 22.x (for example `app-confirm-dialog` became `ck-confirm-dialog`; `ck-multi-select-2`, `ck-textarea`, `ck-date-range`, `ck-search`, `ck-slug-input`, `ck-locked-field` and `ck-side-nav` are new or renamed). Code from older projects (19.x) cannot be copied across without checking.

### Theming

- Runtime theming uses CSS custom properties, defined in `src/lib/styles/ck-theme.scss`: the `--ck-control-*` family (border, radius, font, height, padding, focus, disabled, label, placeholder, error, dropdown, tag, calendar, field icon), with older aliases such as `--input-*`, `--SubMenu*` and `--ckLabel-*`.
- The primary colour comes from `--color-primary` (falling back to `--primaryColor`).
- Elements have their own hooks, for example `--ck-upload-*`, `--ck-slug-*`, `--ck-locked-*`, `--ck-nav-*`, `--ck-toast-offset-*`, `--ck-button-height`.
- On phones and touch screens the library raises field text to 16 px and buttons to 44 px.
- SCSS tokens and mixins can be used with `@use '@ck-core/ck-controls/src/lib/styles/ck-variables'` and `ck-mixins`.

## 14. Is it solid? Assessment and risks

Asked by the owner: "Is Launchpad solid, does it work in real time, and can developers of every skill level adopt it easily?" The honest answer today: **not proven yet.** Some parts are proven in real use, and the riskiest part is not.

### Already proven

- **Theming and branding in real time.** The existing wizard already does live preview, a derived palette, contrast checks, diff, backups and undo, and a project can use its output.
- **Setup and configuration.** Copying a skeleton and filling in values is predictable work: the same input always gives the same result.

### Risks

| # | Risk | Why | How we could reduce it |
| --- | --- | --- | --- |
| R1 | The AI writes wrong `ck-controls` code | 41 elements, NgModule-based, own quirks (some projects need patches), thin README, names changed between versions | A thorough knowledge pack from the owner's docs, the check after writing, a test set of sample requests run on every release |
| R2 | The knowledge pack falls behind | `ck-controls` released 22.3.0 to 22.3.3 within weeks | Build the pack from the typings automatically, with hand-written usage notes on top; warn when a project's version has no pack |
| R3 | The AI is not real time | A page takes tens of seconds to minutes, and the check and fix pass adds more | Show progress and the plan first; keep theme preview instant; set expectations in the docs |
| R4 | Overlap with Cursor | Developers already have an AI in their editor. Seniors may ignore Launchpad's assistant and juniors may depend on it | Decide where the AI lives (Q1). One option is to give Cursor the same knowledge and checks |
| R5 | Juniors approve code they do not understand | A diff is only useful if the reader can judge it | Plain-language explanation with each change, a review checklist, an option to require a senior review |
| R6 | Seniors find a wizard slow | They want speed, scripting and ways to skip steps | Command-line access and shortcuts alongside the wizard (Q2) |
| R7 | One shared Claude key (D9) | No tracking of who spent what, no per-person limits, a leak affects everyone | Usage log per developer, a spending limit, moving to per-person keys later |
| R8 | No owner | A tool like this needs releases, knowledge pack updates and fixes | Name an owner and a release rhythm (Q8) |
| R9 | Publishing under `@ck-core` | The scope belongs to the CoreKit team | Agree with them before the first release (D12) |

### What "solid" should mean

Draft success measures, to be agreed in the vision document:

- A new branded project runs against the dev API in under 30 minutes.
- At least 8 of 10 AI-built pages pass the CK checks with no manual fixes.
- Three developers at different levels (junior, mid, senior) each build a real page, and all three would use Launchpad again.
- A new `ck-controls` version gets its knowledge pack within one working day.

## 15. Open questions

| # | Question | Options or notes | Why it matters |
| --- | --- | --- | --- |
| Q1 | Where should the AI assistant live? | Inside Launchpad (current plan); inside Cursor, with Launchpad providing the knowledge and checks through an MCP server; or both (guided in Launchpad, same rules in Cursor) | R4, cost, adoption |
| Q2 | Wizard only, or also a command line? | Wizard for guided use; commands for seniors and scripts; or both | R6 |
| Q3 | Who are the users? | Junior, mid-level and senior developers, and possibly non-developers (PM, designer) for setup and branding | Shapes the steps, help text and guardrails |
| Q4 | Which Claude model, and what monthly spend limit? | | Default model, cost control (R7) |
| Q5 | Does a team need to share project settings, or is each developer's `.launchpad/` enough? | | Section 7 |
| Q6 | Is the `brand-settings` API available for every client's backend? | | Brand fetch in step 5 |
| Q7 | Which secrets go to pipeline variables for UAT and prod? | | Section 8 |
| Q8 | Who owns Launchpad, and how often is it released? | | R8 |
| Q9 | Will the CoreKit team agree to `@ck-core/launchpad`? | Fallback: `@designpluz/launchpad` | D12, R9 |
| Q10 | Should the Expo shell stay with the existing wizard, or move into Launchpad later? | | Non-goals |
| Q11 | Should Launchpad use the `ck-controls` schematics (`ck-module`, `ck-service`, `ck-details-component`, `ck-grid-component`) when it creates files? | | Consistency with how CoreKit expects code to look |
| Q12 | Should `ck-grid` (data grids) be part of the skeleton and the knowledge pack? | An existing storefront uses `@ck-core/ck-grid` 22.3.x | Lists and tables are common pages |

## 16. Documentation roadmap

The owner chose to write the documentation first and explore more options before development (D17). Planned documents, in order:

| # | Document | Contents | Status |
| --- | --- | --- | --- |
| 1 | This plan | Scope, decisions, facts, risks, open questions | Draft 0.3 |
| 2 | Vision and success measures | Problems Launchpad solves, for whom, what success looks like (section 14) | Not started |
| 3 | Users and journeys | Personas by skill level (Q3), and a step-by-step journey for each: new project, rebrand, build a page, upgrade | Not started |
| 4 | Options analysis | Q1 and Q2 in depth, plus key handling and cost, with pros, cons and a recommendation for each | Not started |
| 5 | Risks and mitigations | Section 14 expanded, with owners | Not started |
| 6 | `ck-controls` knowledge pack design | How the pack is built from the docs zip and typings, its format, how it is tested | Waiting for the docs zip (D16) |
| 7 | Architecture | Only after documents 2 to 5 are agreed | Not started |

Development phases, once the documents are agreed:

| Phase | What we build | Done when |
| --- | --- | --- |
| 1. Base | Angular UI and Node server, npx entry, versioning and release pipeline, `.launchpad/` folder handling | `npx @ck-core/launchpad` opens a project and shows its version |
| 2. Knowledge pack | The `ck-controls` 22.3.3 pack and the CK catalogue step | Every element has selector, inputs, outputs, an example and usage notes, checked by a test against the package |
| 3. Skeleton | The skeleton on Angular 22.3 and `ck-controls` 22.3.3, the Project step | A new project is created, builds and runs with the example pages |
| 4. Setup and theme | Client, environments, features, brand and look-and-feel steps, using the wizard's theme engine | A project gets its brand and environments from Launchpad, and CK elements show the brand |
| 5. AI assistant | Plan, write, check, diff, approve, backup, undo, history, the non-CK flow | The success measures in section 14 are met in a pilot |

### Notes for whoever starts development

- npm 12 is installed and blocks package install scripts unless they are approved (`npm install-scripts approve <pkg>`). esbuild, lmdb, msgpackr-extract and @parcel/watcher were blocked in a test install.
- `npx @angular/cli@22.3.0 new <name> --create-application=false --new-project-root apps` followed by `ng generate application ui` gives the layout in section 12.
- The CoreKit feed needs credentials. Keep them in the user `.npmrc`, never in the repo.
