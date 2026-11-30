# Launchpad

Launchpad helps a developer plan and build Angular projects with an AI assistant. Pages use the CoreKit controls (`@ck-core/ck-controls`), or any other component library Launchpad has been taught. You describe a page in plain words. Launchpad asks a few questions, shows a short spec for you to approve, then writes the page. You review a diff for every file before anything is saved, and every change can be undone.

It runs on your own computer. It is a tool next to a project, never part of it.

> Picking the work up again? Read [docs/RESUME.md](docs/RESUME.md) first.

## First run

You need Node 22.18 or newer (Node 24 is fine).

```
npm run setup      # installs the server and the UI (once)
npm run build      # builds the UI (once, and after UI changes)
npm start          # starts Launchpad and opens it in the browser
```

Then:

1. Make sure **Claude Code** is installed and signed in on this computer. If you use the Claude Code extension in VS Code, it already is. Launchpad finds it by itself (open **Settings** to see where, and to press **Check again**). No API key is needed. What the assistant uses counts against your Claude plan. An API key is still possible under Settings, Advanced.
2. On **Home**, pick where to start:

| Choice | What happens |
| --- | --- |
| **Open a project** | Your computer's own folder window opens. Launchpad looks inside the folder and acts on it (see the table below) |
| **Start a new project** | You describe it, answer a few questions, review a plan, choose a folder, and Launchpad creates the project |
| **Teach a library** | Launchpad learns another component library, so it can build with it too |

When you open a folder:

| What is in the folder | What Launchpad does |
| --- | --- |
| An Angular project with a library Launchpad knows (CoreKit, or one it was taught) | Opens it, and you start describing pages straight away |
| An Angular project with no known library | Offers three choices: add CoreKit, teach the library the project already uses, or carry on with plain Angular |
| Nothing at all, or files that are not Angular | Takes you to the new-project wizard with that folder chosen (in a new sub-folder if it has files) |

3. **Build:** describe the page.

Creating a project and adding the CK controls need you to be signed in to the CoreKit package feed on your computer. If you are not, Launchpad says so and shows a **Sign in to CoreKit** button. It runs Microsoft's own sign-in tool (`vsts-npm-auth` on Windows, `ado-npm-auth` on macOS and Linux), a Microsoft sign-in opens, and when it works Launchpad carries on adding the CK controls by itself. The login is saved in your own user `.npmrc`, as Azure's "Connect to feed" page does. Launchpad never sees it, copies it, or puts it in a project. On Windows it asks for a read-only token, which is all downloading needs. If the sign-in tool cannot run, Launchpad shows the by-hand steps instead.

If a new project's first build fails, the card offers **Fix the project**. It puts back everything Launchpad sets up (the CK wiring, the styles, and the size limits the CK controls need, since Angular's default 1 MB limit is smaller than the CK controls with Bootstrap) and builds again. It never touches your own pages. If the build still fails, **Ask the assistant to fix it** opens the build screen and sends the build output for the assistant to read and fix.

If you change Launchpad's code, use `npm run dev` instead of `npm start`. It restarts by itself whenever a file changes. If the page is newer than the running Launchpad, the page says "Launchpad needs a restart".

Use `--no-open` to stop it opening the browser, and `--port 4800` to change the port.

## The Build screen and the menu

The menu has the open project at the top: its name, its libraries and a **Preview** control. Below it, "This project" holds Build pages, Overview and health, and API and sign-in. "Launchpad" holds Home, Skills and Theme.

Build pages starts with one choice. **Create a new page** takes a description, asks a few questions, shows a plan and writes the files. **Change an existing page** lists the project's pages, then offers one-click changes or your own request. Pages from the project plan that are not built yet are listed on the same screen.

## Starting a new project

The wizard has four steps: **Describe**, **Answer questions**, **Review the plan**, **Create**.

- Describe what you are building in your own words, or start from an example. The planner asks a few questions, each with a suggested answer.
- The plan lists the project name, Angular version, the UI library, the features, and the pages (name, address, kind). Everything can be edited. You can also ask the planner for changes in words.
- Choose the folder. If it has files, the project is made in a new folder inside it.
- Creating checks you can reach CoreKit first (when the plan uses it), makes the project, installs, sets up, and checks that it builds. The plan is saved in the project as `docs/PROJECT-PLAN.md` (for the team) and the build screen lists the pages still to build, each with a **Build this page** button.
- Without a Claude key, the **quick start** makes a CoreKit project from a name and a version only.

## Skills: teaching Launchpad a library

A skill is what Launchpad knows about one component library: a short guide, a catalogue of its components with inputs and outputs, and reference pages. CoreKit is built in. The **Skills** screen lists them, lets you switch each on or off for the open project, browse the components, export a skill to a folder to share, or import one from a teammate.

To teach a new library, choose **Teach a library**:

1. Pick the library: one installed in the open project (Launchpad reads its typings), or a folder of Markdown or text documents.
2. Check what it found (components, directives, pipes, docs).
3. Claude writes a short guide for the assistant (or Launchpad writes a plain one without a key).
4. Read and edit the guide, then save. Nothing is saved before this step.

Taught skills are kept in your user folder (`%USERPROFILE%.launchpadskills`), not in a project. Once a library is taught, the assistant builds with it and the automatic checks follow its components. CoreKit rules only apply to projects that use CoreKit.

## Preview

Once a project is open there is a **Preview** button in the menu (and a Preview card on the Project screen). It starts the project's own dev server (`ng serve`, on a port Launchpad picks) and opens the app in a new tab. After the assistant creates a page, the card has **Preview this page**: if the dev server is not running, Launchpad starts it, waits until the project has compiled, and opens that page's address. The page list has a Preview button for every page that has an address. You can run the preview with the development, UAT or production settings. It stops when you press Stop or when Launchpad closes. If packages are not installed there is an **Install packages** button, and if the dev server fails you can send its output to the assistant.

## API and sign-in

The **API and sign-in** screen holds the project's API settings for development, UAT and production: the sign-in, command (writes) and query (reads) addresses, any other APIs by name (aliases), the API key and tenant id, the header names, and how the app signs in (CoreKit auth, a bearer token written by the assistant, or none). Each address has a **Test** button that calls it from your computer with the key and tenant a real call would send.

Saving writes `src/environments/environment.model.ts`, `environment.ts` (development), `environment.uat.ts`, `environment.prod.ts` and `launchpad-api.json`, and adds "uat" and "production" builds to `angular.json` that swap the matching file in (nothing is removed). The files use the keys the CoreKit auth package expects, so they can be handed straight to it. The assistant is told these settings exist, reads `environment.ts` instead of asking, and never types an address or key into a page. These values are sent by the browser, so they are not secrets. Never put a server secret in them.

## Sign-in pages (ck-auth)

`@ck-core/ck-auth` is built in as a skill. A CoreKit project that has the package gets it automatically (new CoreKit projects install it). Login, forgot password, reset password and account verification pages are always built with it: the ready-made `ck-login` and password components, `AuthService` and `CKAuthService`, and the `CKGuestGuard` and `CKAuthGuard` route guards. The API screen's "Build the sign-in pages" button asks the assistant to do this, and the assistant also provides ck-auth in the app if it is not provided yet. The skill was learned from the package's typings (19.0.12) and from how a project that uses it is set up.

## Changing a page that already exists

The Build screen lists the pages the project already has (found from its routes and components), with search. **Change with the assistant** picks one. The assistant is given its name and files and told to read them first and change only what is needed. One-click changes cover the common requests: use the library controls, make it accessible, add loading, empty and error states, add validation, add search and filters, connect to the API, tidy the layout, add tests. You can also type your own request. Every change is a proposal with a diff, and can be undone and redone like any other.

## Learning your project automatically

Whenever a project is opened, Launchpad reads how it is written (its folders, the controls it uses most, habits such as signals, OnPush, `inject()` and where API calls live, and a few sample pages) and keeps that as a **project style** skill, switched on for that project. The assistant then follows it from the first request. This uses the code only: no Claude, no usage, and files that can hold secrets are never read. It takes a fraction of a second, and happens again only when the project has changed enough (for example a new page). A guide written with AI is never replaced by a plainer one: you are told it is out of date and can refresh it. It can be switched off in Settings, or for one project on the Skills screen.

A project style is not a library: a project with no UI library stays plain Angular, and a CoreKit project keeps every CoreKit rule.

## Improving it with AI

On the Teach screen (or the Project screen), **This project's own pages** reads how the project is written (folders, the controls used most, habits such as signals, OnPush, inject() and where API calls live) and a few sample pages, with files that can hold secrets left out and key-like values masked. Claude writes a short "house style" guide you review before it is saved. Switch it on for the project and the assistant follows it for every new page.

## Skill updates

The Project screen and the Skills screen compare what each skill knows with what the project has installed (and, on the Project screen, with the newest version on the registry, which for CoreKit uses your own sign-in). It says when the project is newer than the skill, and offers to learn a taught library again. The built-in CoreKit and ck-auth skills are updated with Launchpad itself, so for those it says so.

## Accessibility

Every proposal is checked for accessibility mistakes that show in the code: images with no alt text, buttons and links with no name, fields with no label, clicks a keyboard cannot use, skipped headings, tables with no headers, a removed focus outline. They are shown as things to look at and never block a page. The Project screen can scan the whole project and send one file's problems to the assistant to fix. Launchpad's own screens have a skip link, move the keyboard to the new screen when you change screen, and respect reduced motion. The checks read the code only, so testing with a screen reader and the keyboard is still worth doing.

## Project health

The **Project** screen shows checks for the open project (Angular, packages, library, CoreKit set-up, build size limit, git) with a button for anything Launchpad can fix, a **Run a build** check that changes nothing, the plan and its progress, and what Launchpad has changed.

## Quick find and colours

Press `Ctrl K` to move around without the mouse. The menu's last button switches between automatic, dark and light colours. A **Theme** entry is reserved for the theme wizard that is coming; it changes nothing yet.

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
| `apps/ui` | The wizard (Angular 22.3) |
| `skill/ck-page-builder` | What the assistant knows: the playbooks, the UX standards, and the CK wiki. Edit these to change how it behaves |
| `bin/launchpad.mjs` | The command that starts everything |
| `docs` | The plan |
| `trials` | Sample pages made while testing the skill, and a prototype checker |

## Tests

```
npm test          # server and UI tests
npm run typecheck # server types
```

The server tests use a scripted stand-in for Claude, so they run without an API key or any cost.

## Known limits (version 0.6.0)

- The folder window is your computer's own. On Windows it is the classic folder window from Windows PowerShell, with a "Make New Folder" button. If PowerShell 7 (`pwsh`) is installed, the newer Explorer-style window is used instead. On macOS and Linux it uses `osascript`, `zenity` or `kdialog`. If none works, Launchpad asks for a pasted path.
- The CK controls are set up from the wiki's instructions, and checked by building the new project. The set-up has been tested up to the CoreKit login, but not against the real package, because that needs a CoreKit login this work did not have.
- The planner, the assistant and the guide writer were tried with a real key on a small test project (see the changelog for what was found). The CoreKit path (creating a project with the CK controls and ck-auth) still needs a CoreKit sign-in, so it has not been run end to end.
- The ck-auth skill was learned from version 19.0.12. Angular 22 projects use a newer package, so details may differ until the skill is learned again from it.
- The wizard itself uses Bootstrap, not `ck-controls` yet. The pages it writes use `ck-controls` 22.3.x.
- Pages it writes have not been compiled by Launchpad. Run the project's build after applying files.
- No usage log or spending limit yet. Claude usage is billed to the API key in Settings.
