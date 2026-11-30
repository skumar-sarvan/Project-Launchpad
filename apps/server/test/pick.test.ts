import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, it } from 'node:test';
import { PickerBusy, PickerUnavailable, pickCommands, pickFolder, readableError } from '../src/pick.ts';

/** A pretend program that prints something and exits, or is not installed. */
function fakeSpawn(behaviour: Record<string, { out?: string; err?: string; code?: number } | 'missing'>, seen: string[] = []) {
  return ((command: string) => {
    seen.push(command);
    const child: any = new EventEmitter();
    child.stdout = Object.assign(new EventEmitter(), { setEncoding() { return this; } });
    child.stderr = Object.assign(new EventEmitter(), { setEncoding() { return this; } });
    child.kill = () => child.emit('close', 1);
    const b = behaviour[command];
    setImmediate(() => {
      if (b === 'missing' || b === undefined) {
        child.emit('error', Object.assign(new Error('not found'), { code: 'ENOENT' }));
        return;
      }
      if (b.out) child.stdout.emit('data', b.out);
      if (b.err) child.stderr.emit('data', b.err);
      child.emit('close', b.code ?? 0);
    });
    return child;
  }) as any;
}

describe('the folder window', () => {
  it('uses the real Windows folder window, with the title and start folder passed safely', () => {
    const [first, second] = pickCommands('win32', { title: 'Pick "it"; calc.exe', start: 'D:\\Projects' });
    assert.equal(first.command, 'pwsh');
    assert.equal(second.command, 'powershell');
    assert.ok(first.args.includes('-STA'), 'a window needs a single-threaded PowerShell');
    const script = Buffer.from(first.args.at(-1)!, 'base64').toString('utf16le');
    assert.match(script, /FolderBrowserDialog/);
    assert.match(script, /TopMost = \$true/, 'it opens on top, not behind the browser');
    assert.match(script, /keybd_event/, 'it asks Windows for the right to come to the front');
    assert.match(script, /SetForegroundWindow/);
    assert.ok(!script.includes('calc.exe'), 'text from the page is never put into the script');
    assert.equal(first.env['LP_TITLE'], 'Pick "it"; calc.exe');
    assert.equal(first.env['LP_START'], 'D:\\Projects');
  });

  it('has the right window on macOS and Linux too', () => {
    assert.equal(pickCommands('darwin', { title: 't' })[0].command, 'osascript');
    assert.deepEqual(pickCommands('linux', { title: 't' }).map((c) => c.command), ['zenity', 'kdialog']);
  });

  it('returns the folder that was chosen', async () => {
    const chosen = await pickFolder({ title: 't' }, { platform: 'win32', spawnFn: fakeSpawn({ pwsh: { out: 'D:\\Projects\\Client.Web' } }) });
    assert.equal(chosen, 'D:\\Projects\\Client.Web');
  });

  it('falls back to Windows PowerShell when PowerShell 7 is not installed', async () => {
    const seen: string[] = [];
    const chosen = await pickFolder({ title: 't' }, { platform: 'win32', spawnFn: fakeSpawn({ pwsh: 'missing', powershell: { out: 'C:\\x' } }, seen) });
    assert.equal(chosen, 'C:\\x');
    assert.deepEqual(seen, ['pwsh', 'powershell']);
  });

  it('returns nothing when the developer closes the window without choosing', async () => {
    assert.equal(await pickFolder({ title: 't' }, { platform: 'win32', spawnFn: fakeSpawn({ pwsh: { out: '' } }) }), null);
    assert.equal(await pickFolder({ title: 't' }, { platform: 'darwin', spawnFn: fakeSpawn({ osascript: { err: 'User canceled. (-128)', code: 1 } }) }), null);
  });

  it('tidies a trailing slash, but keeps a drive root', async () => {
    assert.equal(await pickFolder({ title: 't' }, { platform: 'darwin', spawnFn: fakeSpawn({ osascript: { out: '/Users/dev/app/\n' } }) }), '/Users/dev/app');
    assert.equal(await pickFolder({ title: 't' }, { platform: 'win32', spawnFn: fakeSpawn({ pwsh: { out: 'D:\\' } }) }), 'D:\\');
  });

  it('says plainly when the computer has no folder window to show', async () => {
    await assert.rejects(pickFolder({ title: 't' }, { platform: 'linux', spawnFn: fakeSpawn({}) }), PickerUnavailable);
  });

  it('reports a window that crashed', async () => {
    await assert.rejects(pickFolder({ title: 't' }, { platform: 'win32', spawnFn: fakeSpawn({ pwsh: { err: 'Exception: boom', code: 5 } }) }), /closed with an error: Exception: boom/);
  });

  it('does not open a second window while one is open, and allows another afterwards', async () => {
    let finish!: () => void;
    const slow = ((command: string) => {
      const child: any = new EventEmitter();
      child.stdout = Object.assign(new EventEmitter(), { setEncoding() { return this; } });
      child.stderr = Object.assign(new EventEmitter(), { setEncoding() { return this; } });
      child.kill = () => {};
      finish = () => {
        child.stdout.emit('data', 'C:\\done');
        child.emit('close', 0);
      };
      return child;
    }) as any;
    const first = pickFolder({ title: 't' }, { platform: 'win32', spawnFn: slow });
    await assert.rejects(pickFolder({ title: 't' }, { platform: 'win32', spawnFn: slow }), PickerBusy);
    finish();
    assert.equal(await first, 'C:\\done');
    assert.equal(await pickFolder({ title: 't' }, { platform: 'win32', spawnFn: fakeSpawn({ pwsh: { out: 'C:\\again' } }) }), 'C:\\again');
  });

  it('shows a real error even when it ends with exit code 1, and still treats a plain cancel as a cancel', async () => {
    const clixml = '#< CLIXML\r\n<Objs><S S="Error">Add-Type : Cannot load System.Windows.Forms_x000D__x000A_</S></Objs>';
    await assert.rejects(
      pickFolder({ title: 't' }, { platform: 'win32', spawnFn: fakeSpawn({ pwsh: { err: clixml, code: 1 } }) }),
      /closed with an error: Add-Type : Cannot load System\.Windows\.Forms/,
    );
    assert.equal(await pickFolder({ title: 't' }, { platform: 'linux', spawnFn: fakeSpawn({ zenity: { code: 1 } }) }), null); // zenity: cancel
    assert.equal(await pickFolder({ title: 't' }, { platform: 'darwin', spawnFn: fakeSpawn({ osascript: { err: 'execution error: User canceled. (-128)', code: 1 } }) }), null);
  });

  it('reads the error out of the XML that Windows PowerShell wraps around it', () => {
    const clixml = '#< CLIXML\r\n<Objs Version="1.1.0.1"><S S="Error">Cannot find type [X]: verify that the assembly_x000D__x000A_</S></Objs>';
    assert.equal(readableError(clixml), 'Cannot find type [X]: verify that the assembly');
    assert.equal(readableError('#< CLIXML\r\n'), '', 'only the wrapper means there is nothing to report');
    assert.equal(readableError('plain error\nsecond line'), 'plain error');
  });

  it('does not treat a window that was closed from outside as a crash', async () => {
    // Closing by force gives no exit code, and PowerShell leaves its XML wrapper on stderr.
    const ac = new AbortController();
    const spawnFn = (() => {
      const child: any = new EventEmitter();
      child.stdout = Object.assign(new EventEmitter(), { setEncoding() { return this; } });
      child.stderr = Object.assign(new EventEmitter(), { setEncoding() { return this; } });
      child.kill = () => {
        child.stderr.emit('data', '#< CLIXML\r\n');
        child.emit('close', null);
      };
      return child;
    }) as any;
    const pending = pickFolder({ title: 't' }, { platform: 'win32', spawnFn, signal: ac.signal });
    ac.abort();
    assert.equal(await pending, null);
  });

  it('closes the window when the browser tab is closed', async () => {
    const ac = new AbortController();
    let killed = false;
    const spawnFn = (() => {
      const child: any = new EventEmitter();
      child.stdout = Object.assign(new EventEmitter(), { setEncoding() { return this; } });
      child.stderr = Object.assign(new EventEmitter(), { setEncoding() { return this; } });
      child.kill = () => {
        killed = true;
        child.emit('close', 1);
      };
      return child;
    }) as any;
    const pending = pickFolder({ title: 't' }, { platform: 'win32', spawnFn, signal: ac.signal });
    ac.abort();
    assert.equal(await pending, null);
    assert.ok(killed);
  });
});
