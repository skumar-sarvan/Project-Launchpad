# Launchpad

Launchpad helps a developer plan and build Angular projects with an AI assistant. Pages use the CoreKit controls (`@ck-core/ck-controls`), or any other component library Launchpad has been taught. You describe a page in plain words. Launchpad asks a few questions, shows a short spec for you to approve, then writes the page. You review a diff for every file before anything is saved, and every change can be undone.

It runs on your own computer. It is a tool next to a project, never part of it.

> Picking the work up again? Read [docs/RESUME.md](docs/RESUME.md) first.

## First run

You need Node 22.18 or newer (Node 24 is fine), npm and git. Full steps for a new computer, including Claude Code and the CoreKit feed, are in [docs/SETUP.md](docs/SETUP.md).

The simple way: double-click `launchpad.cmd` (Windows), run `./launchpad.sh` (Mac and Linux), or run `npm run launch`. It installs and builds only when needed, then starts Launchpad. Or step by step:

```
npm run setup      # installs the server and the UI (once)
npm run build      # builds the UI (once, and after UI changes)
npm start          # starts Launchpad and opens it in the browser
```

Open Launchpad from the address it prints. If Claude Code is not installed or not signed in, a **Welcome** screen walks you through it (see below). No API key is needed: the assistant uses your own Claude account.

## The screens

| Screen | What it is for |
| --- | --- |
| **Projects** | The first screen. Open a project folder, pick a recent one, or **Start a new project** |
| **Pages** | Everything in the open project that can be changed with AI (search, **Edit with AI**, a Preview button), a box to describe a new page, and the pages from the plan still to build |
| **Assistant** | Chat on the left. On the right: **Changes** (a diff to apply or discard), **Preview** (the running app) and **History** (undo and redo, for this page or the whole project) |
| **Project menu** | Overview and health, API and sign-in, Theme, Open in VS Code, Switch or close the project |
| **Settings menu** | Claude Code and model, Skills, colours |
| **Quick find** | `Ctrl K`: type a few letters to go anywhere, edit or preview any page |

The assistant starts straight away with sensible defaults (**quick mode**, which skips the questions and the spec). Tick **Ask me questions first** under the box for a slower, more careful run. Either way you review a diff before anything is written.

**Pictures:** paste a screenshot into the box, drag one onto it, or press **Attach picture** (up to 4 pictures, PNG, JPEG, GIF or WebP, 4 MB each). The assistant looks at them with your next message, for example "make it look like this" or "why does this look wrong". Pictures are sent to Claude Code only and are never saved into your project.

### First-run welcome

When Launchpad opens and Claude Code is not ready, the Welcome screen checks whether it is installed (and shows the install command if not), then runs Claude Code's own sign-in (`claude auth login`), which opens the normal sign-in in the browser. Launchpad never sees or stores the sign-in. **Not now** skips it.

### Theme

**Project → Theme** sets the project's brand: three colours (with light and dark palettes made from them), corners, spacing, a font pair, heading weight and logos, with a live sample page and a WCAG contrast check. It can read what the project already has and fetch colours from the project's API. **Review and apply** shows every file as a diff first. It writes only `src/brand/theme.json`, a tokens file (`src/styles/_tokens.scss` or `tokens.css`), `src/app/brand/theme.ts`, logos in `src/assets/brand`, and one import line in the app's styles. Each change is backed up and can be undone. The tokens also set Bootstrap 5.3's variables, so a Bootstrap project changes with no other edit. Fonts are listed as packages to install; Launchpad does not install them.

When you open a folder:

| What is in the folder | What Launchpad does |
| --- | --- |
| An Angular project | Opens it and lists its pages. A library it knows (CoreKit, or one it was taught) is used. With none, the assistant writes plain Angular. **Project → Overview and health** can add the CK controls |
| Nothing at all, or files that are not Angular | Says it is not an Angular project. Use **Start a new project** to create one in that folder |

Creating a project and adding the CK controls need you to be signed in to the CoreKit package feed on your computer. If you are not, Launchpad says so and shows a **Sign in to CoreKit** button. It runs Microsoft's own sign-in tool (`vsts-npm-auth` on Windows, `ado-npm-auth` on macOS and Linux), a Microsoft sign-in opens, and when it works Launchpad carries on by itself. The login is saved in your own user `.npmrc`. Launchpad never sees it, copies it, or puts it in a project.

If a new project's first build fails, the card offers **Try again**, and **Ask the assistant to fix it**, which opens the project and sends the build output for the assistant to read and fix.

If you change Launchpad's code, use `npm run dev` instead of `npm start`. It restarts by itself whenever a server file changes. If the page is newer than the running Launchpad, the page says "Launchpad needs a restart". Use `--no-open` to stop it opening the browser, and `--port 4800` to change the port.

## Starting a new project

The wizard has four steps: **Describe**, **Answer questions**, **Review the plan**, **Create**.

- Describe what you are building in your own words, or start from an example. The planner asks a few questions, each with a suggested answer.
- The plan lists the project name, Angular version, the UI library, the features, and the pages (name, address, kind). Everything can be edited. You can also ask the planner for changes in words.
- Choose the folder. If it has files, the project is made in a new folder inside it.
- For a CoreKit project, tick the **CoreKit modules** to install: **CK Controls** (always included), **CK Auth** and **CK Grid**. Only the ticked ones are installed, and the planner plans pages that use them.
- Creating checks you can reach CoreKit first (when the plan uses it), makes the project, installs, sets up, and checks that it builds. The plan is saved in the project as `docs/PROJECT-PLAN.md` (for the team) and the build screen lists the pages still to build, each with a **Build this page** button.
- Without a Claude key, the **quick start** makes a CoreKit project from a name and a version only.

## Skills: teaching Launchpad a library

A skill is what Launchpad knows about one component library (CoreKit controls, ck-auth and ck-grid are built in): a short guide, a catalogue of its components with inputs and outputs, and reference pages. CoreKit is built in. The **Skills** screen (Settings menu) lists them, lets you switch a taught one on or off for the open project, remove a taught one, and teach a new one.

To teach a new library, type its package name (it must be installed in the open project), a docs folder, or choose **learn how this project is written**:

1. Pick the library: one installed in the open project (Launchpad reads its typings), or a folder of Markdown or text documents.
2. Check what it found (components, directives, pipes, docs).
3. Claude writes a short guide for the assistant (or Launchpad writes a plain one without a key).
4. Read and edit the guide, then save. Nothing is saved before this step.

Taught skills are kept in your user folder (`~/.launchpad/skills`), not in a project. Once a library is taught, the assistant builds with it and the automatic checks follow its components. CoreKit rules only apply to projects that use CoreKit.

## Preview

Start the preview from **Project → Open the preview**, or press the eye button on a page in the Pages list. It runs the project's own dev server (`ng serve`, on a port Launchpad picks) and shows the app in the **Preview** tab of the assistant, or in its own browser tab with **Open**. The frame never reloads by itself: after you apply or undo a change it says "Changes detected. Refresh to view them", and you press **Refresh**. If the page is behind the project's own sign-in you will see the sign-in page: sign in once in the frame. If the dev server does not start, the tab shows what it said. It stops when you press Stop or when Launchpad closes.

## API and sign-in

The **API and sign-in** screen holds the project's API settings for development, UAT and production: the sign-in, command (writes) and query (reads) addresses, any other APIs by name (aliases), the API key and tenant id, the header names, and how the app signs in (CoreKit auth, a bearer token written by the assistant, or none). Each address has a **Test** button that calls it from your computer with the key and tenant a real call would send.

Saving writes `src/environments/environment.model.ts`, `environment.ts` (development), `environment.uat.ts`, `environment.prod.ts` and `launchpad-api.json`, and adds "uat" and "production" builds to `angular.json` that swap the matching file in (nothing is removed). The files use the keys the CoreKit auth package expects, so they can be handed straight to it. The assistant is told these settings exist, reads `environment.ts` instead of asking, and never types an address or key into a page. These values are sent by the browser, so they are not secrets. Never put a server secret in them.

## Sign-in pages (ck-auth)

`@ck-core/ck-auth` is built in as a skill. A CoreKit project that has the package gets it automatically (new CoreKit projects install it). Login, forgot password, reset password and account verification pages are always built with it: the ready-made `ck-login` and password components, `AuthService` and `CKAuthService`, and the `CKGuestGuard` and `CKAuthGuard` route guards. The API screen's "Build the sign-in pages" button asks the assistant to do this, and the assistant also provides ck-auth in the app if it is not provided yet. The skill was learned from the package's typings (19.0.12) and from how a project that uses it is set up.

## Changing a page that already exists

The Pages list shows the pages the project already has (found from its routes and components), with search. **Edit with AI** opens the assistant on that page: it is given the page's name and files and told to read them first and change only what is needed. One-click changes cover the common requests (use the library controls, make it accessible, add loading, empty and error states, validation, search and filters, connect to the API, tidy the layout, add tests), and you can type your own. In the box, `@` switches page and `/` picks a ready-made change. Every change is a proposal with a diff, and can be undone and redone like any other. History shows the changes to the page you are on, with a switch for the whole project.

## Learning your project automatically

Whenever a project is opened, Launchpad reads how it is written (its folders, the controls it uses most, habits such as signals, OnPush, `inject()` and where API calls live, and a few sample pages) and keeps that as a **project style** skill, switched on for that project. The assistant then follows it from the first request. This uses the code only: no Claude, no usage, and files that can hold secrets are never read. It takes a fraction of a second, and happens again only when the project has changed enough (for example a new page). A guide written with AI is never replaced by a plainer one: you are told it is out of date and can refresh it. It can be switched off in Settings, or for one project on the Skills screen.

A project style is not a library: a project with no UI library stays plain Angular, and a CoreKit project keeps every CoreKit rule.

## Improving it with AI

On the Skills screen, **Learn how this project is written** reads how the project is written (folders, the controls used most, habits such as signals, OnPush, inject() and where API calls live) and a few sample pages, with files that can hold secrets left out and key-like values masked. Claude writes a short "house style" guide you review before it is saved. Switch it on for the project and the assistant follows it for every new page.

## Skill updates

The Overview and health screen and the Skills screen compare what each skill knows with what the project has installed (and, on the Project screen, with the newest version on the registry, which for CoreKit uses your own sign-in). It says when the project is newer than the skill, and offers to learn a taught library again. The built-in CoreKit and ck-auth skills are updated with Launchpad itself, so for those it says so.

## Accessibility

Every proposal is checked for accessibility mistakes that show in the code: images with no alt text, buttons and links with no name, fields with no label, clicks a keyboard cannot use, skipped headings, tables with no headers, a removed focus outline. They are shown as things to look at and never block a page. The Project screen can scan the whole project and send one file's problems to the assistant to fix. Launchpad's own screens have a skip link, move the keyboard to the new screen when you change screen, and respect reduced motion. The checks read the code only, so testing with a screen reader and the keyboard is still worth doing.

## Project health

**Project → Overview and health** shows checks for the open project (Angular, packages, library, CoreKit set-up, build size limit, git) with a button for anything Launchpad can fix, a **Run a build** check that changes nothing, skill updates, an accessibility scan, and the plan and its progress.

## Quick find and colours

Press `Ctrl K` to move around without the mouse: go to a screen, open a recent project, edit or preview any page. **Settings → Colours** switches between automatic, dark and light.

## How the assistant is reached

Launchpad runs the Claude Code on your computer, with your own sign-in, once for each step of a conversation. Claude Code is started with none of its own tools, so it cannot write files or run commands, and with only Launchpad's tools (read a project file, look up a library page, ask you questions, show the spec, propose files) offered through a small local endpoint that only that run can use. When it asks you questions, shows the spec or proposes files, that step ends and your answer starts the next one, continuing the same Claude Code conversation. Everything else is as before: you review a diff, nothing is written without your approval, and every change can be undone. The planner and the guide writer for skills use the same route. Launchpad never reads or stores your sign-in, and it removes any API key from the environment before starting Claude Code, so the plan is used and not an API balance.

## How a request flows

1. You describe a page.
2. Launchpad reads your project (and the CK wiki) and asks a short form of questions, each with a suggested answer.
3. It shows a spec. Nothing is built until you approve it.
4. It proposes the files. The automatic checks run first: CK controls only, no raw form controls, no raw colours, every import present, nothing outside the project.
5. You tick the files you want and apply them. Old files are backed up to the project's git-ignored `.launchpad` folder.
6. **Undo** puts a change back as it was, and **Redo** applies it again. Each change has its own button in the history, and the latest is under the message box. If a newer change touched the same files, undo that one first. Files you have edited yourself since are never overwritten.

## What it will never do

- Write outside the project folder.
- Change `package.json`, `angular.json`, `tsconfig` files, `*.generated.*` files, environment or secret files.
- Read files that can hold secrets, or send them to Claude. Other files have secret-looking values masked first.
- Accept requests from any other computer or website. The server listens on `localhost` only and checks a token on every call.

## What is in this folder

| Folder | What it is |
| --- | --- |
| `apps/server` | The local server (Node, TypeScript): reads and writes project files, calls Claude, runs the checks |
| `apps/ui` | The screens (Angular 22.3, plain CSS) |
| `apps/shared` | Pure code both the server and the screens use (the theme maths) |
| `skill/ck-page-builder`, `ck-auth`, `ck-grid` | What the assistant knows (CoreKit controls, sign-in, grids): the playbooks, the UX standards, and the CK wiki. Edit these to change how it behaves |
| `bin/launchpad.mjs` | The command that starts everything |
| `docs` | Setting up on a new computer, the plan, design mockups and resume notes |
| `trials` | Sample pages made while testing the skill, and a prototype checker |

## Tests

```
npm test          # server and UI tests
npm run typecheck # server types
```

The server tests use a scripted stand-in for Claude, so they run without an API key or any cost.

## Known limits

- The folder window is your computer's own. On Windows it is the classic folder window from Windows PowerShell, with a "Make New Folder" button. If PowerShell 7 (`pwsh`) is installed, the newer Explorer-style window is used instead. On macOS and Linux it uses `osascript`, `zenity` or `kdialog`. If none works, Launchpad asks for a pasted path.
- The CK controls are set up from the wiki's instructions, and checked by building the new project. The set-up has been tested up to the CoreKit login, but not against the real package, because that needs a CoreKit login this work did not have.
- The planner, the assistant and the guide writer were tried with a real key on a small test project (see the changelog for what was found). The CoreKit path (creating a project with the CK controls and ck-auth) still needs a CoreKit sign-in, so it has not been run end to end.
- The ck-auth skill was first learned from 19.0.12 and checked against 22.0.1 on 2026-12-01 (same ten components; three newer inputs added to the guide: `overrides`, `showRules`, `showMeter`).
- The screens use their own plain CSS, not `ck-controls` yet. The pages Launchpad writes use `ck-controls` 22.3.x.
- Pages it writes have not been compiled by Launchpad. Run the project's build after applying files.
- No usage log or spending limit yet. Claude usage counts against your Claude plan.
