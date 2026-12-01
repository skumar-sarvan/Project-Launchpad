#!/usr/bin/env node
// The simple way to run Launchpad: `node bin/run.mjs` (or double-click launchpad.cmd on Windows, launchpad.sh on Mac and Linux).
// It installs the packages if they are missing, builds the screens if they are missing or out of date, then starts Launchpad.
// Anything after the script name goes to Launchpad, for example `--port 4800` or `--no-open`.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const win = process.platform === 'win32';

function fail(message) {
  console.error(`\n${message}\n`);
  if (win && process.stdin.isTTY) console.error('Press Ctrl+C to close this window.');
  process.exit(1);
}

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) fail(`Launchpad needs Node.js 22.18 or newer. This computer has ${process.versions.node}. Install a newer Node.js from https://nodejs.org and try again.`);

function run(label, args, cwd = root) {
  console.log(`\n> ${label}`);
  const result = spawnSync(win ? 'npm.cmd' : 'npm', args, { cwd, stdio: 'inherit', shell: win });
  if (result.status !== 0) fail(`"${label}" did not finish. Read the messages above, fix the problem, then run this again.`);
}

/** The newest change time under a folder, ignoring packages and build output. */
function newest(dir) {
  let latest = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.angular') continue;
    const full = path.join(dir, entry.name);
    latest = Math.max(latest, entry.isDirectory() ? newest(full) : fs.statSync(full).mtimeMs);
  }
  return latest;
}

for (const app of ['server', 'ui']) {
  if (!fs.existsSync(path.join(root, 'apps', app, 'node_modules'))) run(`Installing the ${app} packages (first time only)`, ['install', '--prefix', `apps/${app}`]);
}

const built = path.join(root, 'apps', 'ui', 'dist', 'ui', 'browser', 'index.html');
const uiDir = path.join(root, 'apps', 'ui');
const stale = !fs.existsSync(built) || newest(path.join(uiDir, 'src')) > fs.statSync(built).mtimeMs;
if (stale) run('Building the screens', ['run', 'build', '--prefix', 'apps/ui']);

console.log('\n> Starting Launchpad');
const started = spawnSync(process.execPath, [path.join(root, 'bin', 'launchpad.mjs'), ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
process.exit(started.status ?? 0);
