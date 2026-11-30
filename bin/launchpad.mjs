#!/usr/bin/env node
// Launchpad entry point: `node bin/launchpad.mjs [--port 4700] [--no-open]`
import { start } from '../apps/server/src/main.ts';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (flag('--help') || flag('-h')) {
  console.log('Launchpad: build Angular pages with the CK controls, with an AI assistant.\n\nUsage: launchpad [--port 4700] [--no-open]');
  process.exit(0);
}

try {
  await start({ port: value('--port') ? Number(value('--port')) : undefined, open: !flag('--no-open') });
} catch (err) {
  console.error(`\nLaunchpad could not start: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
}
