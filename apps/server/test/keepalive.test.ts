import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, it } from 'node:test';
import type { Response } from 'express';
import { keepAlive } from '../src/app.ts';

const fakeResponse = () => {
  const res = Object.assign(new EventEmitter(), { writableEnded: false, destroyed: false, written: [] as string[], write(chunk: string) { this.written.push(chunk); return true; } });
  return res;
};

describe('keeping a long stream alive', () => {
  it('sends a comment line now and then, so a silent step does not close the connection', async () => {
    const res = fakeResponse();
    const stop = keepAlive(res as unknown as Response, 10);
    const until = Date.now() + 2000;
    while (res.written.length < 3 && Date.now() < until) await new Promise((r) => setTimeout(r, 10));
    stop();
    assert.ok(res.written.length >= 3, `sent ${res.written.length}`);
    assert.ok(res.written.every((c) => c.startsWith(':') && c.endsWith('\n\n')), 'comment lines only, which the page ignores');
  });

  it('stops when asked, and when the connection closes, and never writes after the stream ended', async () => {
    const a = fakeResponse();
    const stop = keepAlive(a as unknown as Response, 5);
    stop();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(a.written.length, 0);

    const b = fakeResponse();
    keepAlive(b as unknown as Response, 5);
    b.emit('close');
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(b.written.length, 0);

    const c = fakeResponse();
    keepAlive(c as unknown as Response, 5);
    c.writableEnded = true;
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(c.written.length, 0);
    c.emit('close');
  });
});
