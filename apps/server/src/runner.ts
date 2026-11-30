import { spawn, spawnSync } from 'node:child_process';

export interface RunOptions {
  cwd: string;
  onLog: (text: string) => void;
  signal?: AbortSignal;
  env?: Record<string, string>;
}

export interface RunResult {
  code: number;
  /** The last part of the output, for explaining a failure. */
  output: string;
}

/** Runs a command. A fake of this stands in for it in tests, so tests never install anything. */
export type Runner = (command: string, args: string[], options: RunOptions) => Promise<RunResult>;

const KEEP = 8000;
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

/**
 * Runs a command on this computer and streams its output.
 * Only commands and arguments written in Launchpad's own code are run, never text from the browser.
 */
export const realRunner: Runner = (command, args, { cwd, onLog, signal, env }) =>
  new Promise((resolve) => {
    const windows = process.platform === 'win32';
    // npm and npx are .cmd files on Windows, which need a shell. The arguments are fixed and validated.
    const child = spawn(command, args, {
      cwd,
      shell: windows,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env, NO_COLOR: '1', FORCE_COLOR: '0', NG_CLI_ANALYTICS: 'false', npm_config_update_notifier: 'false' },
    });

    let output = '';
    const take = (chunk: Buffer) => {
      const text = chunk.toString('utf8').replace(ANSI, '');
      output = (output + text).slice(-KEEP);
      for (const line of text.split(/\r?\n/)) if (line.trim()) onLog(line);
    };
    child.stdout?.on('data', take);
    child.stderr?.on('data', take);

    const stop = () => killTree(child.pid);
    signal?.addEventListener('abort', stop, { once: true });

    child.on('error', (e) => {
      signal?.removeEventListener('abort', stop);
      resolve({ code: 1, output: `${output}\n${e.message}` });
    });
    child.on('close', (code) => {
      signal?.removeEventListener('abort', stop);
      resolve({ code: code ?? 1, output });
    });
  });

export function killTree(pid: number | undefined): void {
  if (!pid) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true });
    else process.kill(pid, 'SIGTERM');
  } catch {
    /* already finished */
  }
}
