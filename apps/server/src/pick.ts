import { spawn, type ChildProcess } from 'node:child_process';

/** Thrown when this computer has no way to show a folder window. The wizard then asks for a pasted path. */
export class PickerUnavailable extends Error {}
export class PickerBusy extends Error {}

export interface PickOptions {
  title: string;
  /** The folder the window opens at, if it exists. */
  start?: string;
}

export interface PickCommand {
  command: string;
  args: string[];
  env: Record<string, string>;
}

/**
 * The Windows script. It shows the real Windows folder window, on top of everything, with a "Make New Folder" button.
 * The title and start folder come in through the environment, so no text from the browser is ever put into the script.
 */
const WINDOWS_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class LpFront {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
}
"@
[System.Windows.Forms.Application]::EnableVisualStyles()
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.FormBorderStyle = 'None'
$owner.Opacity = 0
$owner.StartPosition = 'CenterScreen'
$owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Show()
# Windows will not let a background program take the front. A tap of the Alt key gives it the right to, so the window
# opens in front of the browser instead of hiding behind it.
[LpFront]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
[LpFront]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
[void][LpFront]::SetForegroundWindow($owner.Handle)
$owner.Activate()
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = $env:LP_TITLE
$dialog.ShowNewFolderButton = $true
if ($env:LP_START -and (Test-Path -LiteralPath $env:LP_START)) { $dialog.SelectedPath = $env:LP_START }
$result = $dialog.ShowDialog($owner)
$owner.Close()
if ($result -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($dialog.SelectedPath) }
`;

/** The programs to try, in order, for each kind of computer. */
export function pickCommands(platform: NodeJS.Platform, options: PickOptions): PickCommand[] {
  const env = { LP_TITLE: options.title, LP_START: options.start ?? '' };
  if (platform === 'win32') {
    const encoded = Buffer.from(WINDOWS_SCRIPT, 'utf16le').toString('base64');
    const args = ['-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded];
    // PowerShell 7 shows the newer Explorer-style window. Windows PowerShell 5.1 (always there) shows the classic one.
    return [
      { command: 'pwsh', args, env },
      { command: 'powershell', args, env },
    ];
  }
  if (platform === 'darwin') {
    return [
      {
        command: 'osascript',
        args: ['-e', 'on run argv', '-e', 'POSIX path of (choose folder with prompt (item 1 of argv))', '-e', 'end run', '--', options.title],
        env,
      },
    ];
  }
  return [
    { command: 'zenity', args: ['--file-selection', '--directory', `--title=${options.title}`, ...(options.start ? [`--filename=${options.start}/`] : [])], env },
    { command: 'kdialog', args: ['--getexistingdirectory', options.start || '.', '--title', options.title], env },
  ];
}

type SpawnFn = (command: string, args: string[], options: { env: NodeJS.ProcessEnv; windowsHide: boolean }) => ChildProcess;

let open = false;

/**
 * Opens the computer's own folder window and returns the folder the developer chose, or null if they cancelled.
 * Closing the browser tab (the signal) closes the window too.
 */
export async function pickFolder(
  options: PickOptions,
  extra: { platform?: NodeJS.Platform; spawnFn?: SpawnFn; signal?: AbortSignal } = {},
): Promise<string | null> {
  const platform = extra.platform ?? process.platform;
  const spawnFn: SpawnFn = extra.spawnFn ?? ((c, a, o) => spawn(c, a, o));
  if (open) throw new PickerBusy('A folder window is already open. Look for it on your screen, or close it first.');
  open = true;
  try {
    for (const cmd of pickCommands(platform, options)) {
      const result = await run(cmd, spawnFn, extra.signal);
      if (result !== 'missing') return result;
    }
    throw new PickerUnavailable('This computer cannot show a folder window from here. Paste the folder path instead.');
  } finally {
    open = false;
  }
}

/**
 * Windows PowerShell writes its errors to stderr as XML ("#< CLIXML ..."). This pulls out the readable text,
 * and returns an empty string when there is nothing but that wrapper.
 */
export function readableError(stderr: string): string {
  const xml = [...stderr.matchAll(/<S S="Error">([\s\S]*?)<\/S>/g)].map((m) => m[1]);
  const text = (xml.length ? xml.join('') : stderr.replace(/^#< CLIXML\s*/, '').replace(/<[^>]+>/g, ''))
    .replace(/_x000D__x000A_/g, '\n')
    .replace(/_x000D_|_x000A_/g, '\n')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
  return text.split('\n').find((l) => l.trim())?.trim() ?? '';
}

/** 'missing' means the program is not installed, so the next one is tried. */
function run(cmd: PickCommand, spawnFn: SpawnFn, signal?: AbortSignal): Promise<string | null | 'missing'> {
  return new Promise((resolve, reject) => {
    let child: ChildProcess;
    try {
      child = spawnFn(cmd.command, cmd.args, { env: { ...process.env, ...cmd.env }, windowsHide: false });
    } catch {
      resolve('missing');
      return;
    }
    let out = '';
    let err = '';
    child.stdout?.setEncoding('utf8').on('data', (d: string) => (out += d));
    child.stderr?.setEncoding('utf8').on('data', (d: string) => (err += d));
    const stop = () => child.kill();
    signal?.addEventListener('abort', stop, { once: true });

    child.on('error', (e: NodeJS.ErrnoException) => {
      signal?.removeEventListener('abort', stop);
      if (e.code === 'ENOENT') resolve('missing');
      else reject(new PickerUnavailable(`The folder window could not start: ${e.message}`));
    });
    child.on('close', (code) => {
      signal?.removeEventListener('abort', stop);
      const chosen = out.trim();
      if (signal?.aborted) {
        resolve(null); // the window was closed on purpose, because the page went away
      } else if (chosen) {
        // macOS ends a folder with a slash. Keep a drive root such as C:\\ as it is.
        resolve(chosen.length > 1 && /[\\/]$/.test(chosen) && !/^[a-zA-Z]:[\\/]$/.test(chosen) ? chosen.replace(/[\\/]+$/, '') : chosen);
      } else {
        const detail = readableError(err);
        // Closing the window without choosing is a cancel: exit 0, or exit 1 with nothing to say (zenity) or "canceled" (macOS).
        // Anything else that says something is a real error, and must be shown, not hidden as a cancel.
        if (code === 0 || (code === 1 && (!detail || /cancel/i.test(detail)))) resolve(null);
        else reject(new PickerUnavailable(`The folder window closed with an error${detail ? `: ${detail}` : '.'}`));
      }
    });
  });
}
