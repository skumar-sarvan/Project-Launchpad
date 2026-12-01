# Setting Launchpad up on a new computer

Launchpad runs on the developer's own computer. Nothing is installed on a server. This is everything a developer needs, in the order to do it.

## What you need first

| Need | Why | How to check |
| --- | --- | --- |
| **Node.js 22.18 or newer** (24 is fine) | Launchpad's server runs TypeScript directly, so it needs a recent Node | `node -v` |
| **npm** (comes with Node) | Installs the packages | `npm -v` |
| **Git** | To get the code, and so projects can be checked in | `git --version` |
| **Claude Code, signed in** | The assistant runs through your own Claude account. No API key is needed | Launchpad checks this for you on first run |
| **Access to the CoreKit package feed** | Only to create a CoreKit project or add the CK controls. Not needed to open an existing project that is already installed | Launchpad checks this when it first needs it |
| A modern browser (Chrome, Edge, Firefox) | Launchpad's screens | |

VS Code is optional. If you use it, the Claude Code extension already includes Claude Code, and Launchpad finds it there.

## Get it running

The simple way: **double-click `launchpad.cmd`** (Windows), or run `./launchpad.sh` (Mac and Linux), or `npm run launch`. The first time it installs the packages and builds the screens, and after that it only rebuilds when the screens have changed. It then starts Launchpad and opens it in the browser. You can add `--port 4800` or `--no-open` to any of them.

The step-by-step way, if you want to see each stage:

```
git clone https://github.com/skumar-sarvan/Project-Launchpad.git
cd Project-Launchpad
npm run setup      # installs the server and the UI packages (once)
npm run build      # builds the UI (once, and after any UI change)
npm start          # starts Launchpad and opens it in the browser
```

Launchpad prints an address (`http://localhost:4700/`) and opens it. **Open it from that address.** The page carries a one-time token, so a bookmark or a different address will say "Open Launchpad from the address shown in the terminal".

Use `npm start -- --no-open` to stop it opening the browser, and `npm start -- --port 4800` to use another port.

## The first time it opens

If Claude Code is not ready, a **Welcome** screen walks you through it:

1. **Is Claude Code installed?** If not, it shows the install command to copy (`npm install -g @anthropic-ai/claude-code`), or you can install the Claude Code extension in VS Code. Then press **Check again**.
2. **Are you signed in?** Press **Sign in to Claude**. A browser window opens, you sign in with your Claude account, and you come back. Launchpad only runs Claude Code's own sign-in and asks whether it worked. It never sees or stores your sign-in.

**Not now** skips it. You can still open projects and create one with the quick start, but everything that uses the assistant needs Claude. **Settings → Claude Code and model** shows the state any time.

## The CoreKit feed (only for CoreKit projects)

Creating a CoreKit project, or adding the CK controls to one, downloads `@ck-core/*` packages from the CoreKit feed on Azure Artifacts. If this computer is not signed in to it, Launchpad says so and shows **Sign in to CoreKit**. That runs Microsoft's own sign-in tool (`vsts-npm-auth` on Windows, `ado-npm-auth` on macOS and Linux). A Microsoft sign-in opens, and the login is saved in your own user `.npmrc`. Launchpad never puts it in a project or in this repository. You need an account that has been given access to the CoreKit feed (ask whoever manages the Azure DevOps organisation).

## Where things are kept

| What | Where |
| --- | --- |
| Launchpad's settings, taught skills, Claude Code's private working folder | `~/.launchpad` (on Windows `C:\Users\<you>\.launchpad`) |
| Backups and history of what Launchpad changed in a project | `.launchpad` inside that project (git-ignored, safe to delete) |
| Which project you were last in | The browser (so a refresh puts you back) |

Nothing from `~/.launchpad` belongs in git, and none of it should be copied to another person's computer. Each developer signs in on their own computer.

## Developing Launchpad itself

```
npm run dev        # restarts the server by itself whenever a server file changes
cd apps/ui && npm start   # the UI with live reload, if you are changing screens
npm test           # all tests (server and UI)
npm run typecheck  # types for the server
```

After a UI change run `npm run build` again, or the server keeps serving the old screens. If the page is newer than the running server it says "Launchpad needs a restart". Stop it with Ctrl+C and start it again.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `Port 4700 is already in use` | Launchpad is already running somewhere. Close it, or use `--port 4800` |
| "Open Launchpad from the address shown in the terminal" | Use the address Launchpad printed, not an old tab or bookmark |
| "The UI has not been built yet" | Run `npm run build`, then reload |
| "Launchpad needs a restart" | Stop it (Ctrl+C), run `npm start` again, reload the page |
| Claude Code "was not found" | Install it (see above). If it is somewhere unusual, set the environment variable `LAUNCHPAD_CLAUDE` to its full path, then press **Check again** |
| Claude Code is installed but "not signed in" | Press **Sign in to Claude** on the Welcome screen, or run `claude` once in a terminal |
| A new project's install fails with `ERESOLVE` | Launchpad retries by itself allowing the version disagreement. If it still fails, the card shows the details |
| The preview "did not start" | Open **Preview** in the assistant: it shows what the project's dev server said |
| `npm run setup` fails on a work network | Check the proxy settings for npm (`npm config get proxy`) and that the public registry is reachable |

## Handing Launchpad to another developer

1. Give them the repository (the git address above), not a zip of your folder. A zip would carry `node_modules` and your build output.
2. Tell them to follow **Get it running** above. That is all.
3. They sign in to Claude on the Welcome screen the first time. Nothing of yours is shared.
4. If they will create CoreKit projects, they need access to the CoreKit feed (see above).

Checked: a copy of the repository with no `node_modules` or build output installs, builds, passes its tests and serves the screens using only the steps above.
