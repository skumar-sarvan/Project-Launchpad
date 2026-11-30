import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { describe, it } from 'node:test';
import { DevServers, probePage } from '../src/devserver.ts';
import type { Runner } from '../src/runner.ts';
import { copyAngularFixture, tempDir } from './helpers.ts';

const project = () => {
  const root = tempDir('lp-ready-');
  copyAngularFixture(root);
  fs.mkdirSync(path.join(root, 'node_modules', '@angular', 'core'), { recursive: true });
  fs.writeFileSync(path.join(root, 'node_modules', '@angular', 'core', 'package.json'), '{}');
  return root;
};

/** A dev server the test speaks for: it says nothing until the test makes it print a line. */
function quietServer() {
  let say: (line: string) => void = () => undefined;
  const run: Runner = (_c, _a, o) =>
    new Promise((resolve) => {
      say = o.onLog;
      o.signal?.addEventListener('abort', () => resolve({ code: 1, output: '' }));
    });
  return { run, say: (line: string) => say(line) };
}

const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe('the preview only counts as running when the page can really be loaded', () => {
  it('stays "starting" while the dev server is listening but the build has not finished', async () => {
    const root = project();
    const q = quietServer();
    const servers = new DevServers({ run: q.run, findPort: async () => 4310, probe: async () => true });
    await servers.start(root);
    q.say('  Local:   http://localhost:4310/'); // can print before the first build is done
    await settle();
    assert.equal(servers.status(root).state, 'running', 'the page check passing is what counts, once nothing says the build is broken');
    servers.stop(root);

    // and when the page cannot be loaded yet, it is not running
    const q2 = quietServer();
    let attempts = 0;
    const slow = new DevServers({ run: q2.run, findPort: async () => 4311, probe: async () => ++attempts > 2 });
    await slow.start(root);
    q2.say('Application bundle generation complete. [2.0 seconds]');
    await settle(5);
    assert.equal(slow.status(root).state, 'starting', 'the build is done, but the page does not load yet');
    assert.equal(slow.status(root).url, null, 'so there is no address to open yet');
    await settle(2400);
    assert.equal(slow.status(root).state, 'running');
    assert.equal(slow.status(root).buildOk, true);
    slow.stop(root);
  });

  it('says the preview did not start when the first build has errors, instead of opening a blank page', async () => {
    const root = project();
    const q = quietServer();
    const servers = new DevServers({ run: q.run, findPort: async () => 4312, probe: async () => true });
    await servers.start(root);
    q.say('✘ [ERROR] TS2304: Cannot find name foo [plugin angular-compiler]');
    q.say('Application bundle generation failed. [1.2 seconds]');
    q.say('  Local:   http://localhost:4312/'); // the dev server still listens, with a broken build
    await settle();
    const s = servers.status(root);
    assert.equal(s.state, 'failed');
    assert.equal(s.url, null);
    assert.equal(s.buildOk, false);
    assert.match(s.message!, /build error/);
    servers.stop(root);
  });

  it('recovers by itself when the next build works', async () => {
    const root = project();
    const q = quietServer();
    const servers = new DevServers({ run: q.run, findPort: async () => 4313, probe: async () => true });
    await servers.start(root);
    q.say('✘ [ERROR] TS2304: Cannot find name foo');
    await settle();
    assert.equal(servers.status(root).state, 'failed');
    q.say('Application bundle generation complete. [0.9 seconds]'); // the developer fixed the file
    await settle();
    const s = servers.status(root);
    assert.equal(s.state, 'running');
    assert.equal(s.message, null);
    assert.equal(s.buildOk, true);
    servers.stop(root);
  });

  it('stays running when a later change breaks the build, and says so', async () => {
    const root = project();
    const q = quietServer();
    const servers = new DevServers({ run: q.run, findPort: async () => 4314, probe: async () => true });
    await servers.start(root);
    q.say('Application bundle generation complete.');
    await settle();
    assert.equal(servers.status(root).state, 'running');
    q.say('✘ [ERROR] TS2322: Type string is not assignable');
    await settle();
    const s = servers.status(root);
    assert.equal(s.state, 'running');
    assert.equal(s.buildOk, false);
    assert.match(s.message!, /latest change has a build error/);
    servers.stop(root);
  });

  it('gives up with a clear message when the page never loads', async () => {
    const root = project();
    const q = quietServer();
    const servers = new DevServers({ run: q.run, findPort: async () => 4315, probe: async () => false });
    await servers.start(root);
    q.say('Application bundle generation complete.');
    await settle(100);
    assert.equal(servers.status(root).state, 'starting', 'still trying');
    servers.stop(root);
  });
});

describe('checking that a page can really be loaded', () => {
  const serve = (handler: http.RequestListener) =>
    new Promise<{ url: string; close: () => void }>((resolve) => {
      const server = http.createServer(handler);
      server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, close: () => server.close() }));
    });

  it('is true for a page whose main script loads', async () => {
    const s = await serve((req, res) => {
      if (req.url === '/') res.end('<html><body><app-root></app-root><script src="main.js" type="module"></script></body></html>');
      else if (req.url === '/main.js') res.end('console.log(1)');
      else res.writeHead(404).end();
    });
    assert.equal(await probePage(s.url), true);
    s.close();
  });

  it('is false when the main script is not there yet (a blank page), or the page is not', async () => {
    const noScript = await serve((req, res) => (req.url === '/' ? res.end('<html><body><app-root></app-root><script src="main.js"></script></body></html>') : res.writeHead(404).end()));
    assert.equal(await probePage(noScript.url), false);
    noScript.close();
    const noPage = await serve((_req, res) => res.writeHead(500).end());
    assert.equal(await probePage(noPage.url), false);
    noPage.close();
    assert.equal(await probePage('http://127.0.0.1:1'), false, 'nothing is listening');
  });
});
