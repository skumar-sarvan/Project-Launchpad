import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_IMAGES, MAX_IMAGE_BYTES, checkImages, sniffImage, userMessageWithImages } from '../src/images.ts';

// The smallest real pictures of each type.
export const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]).toString('base64');
const GIF = Buffer.from('GIF89a\x01\x00\x01\x00', 'binary').toString('base64');
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x1a, 0, 0, 0]), Buffer.from('WEBPVP8 ')]).toString('base64');
const b64 = (s: string) => Buffer.from(s).toString('base64');

describe('pictures in the chat', () => {
  it('works out the real type from the first bytes', () => {
    assert.equal(sniffImage(Buffer.from(PNG, 'base64')), 'image/png');
    assert.equal(sniffImage(Buffer.from(JPEG, 'base64')), 'image/jpeg');
    assert.equal(sniffImage(Buffer.from(GIF, 'base64')), 'image/gif');
    assert.equal(sniffImage(Buffer.from(WEBP, 'base64')), 'image/webp');
    assert.equal(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null, 'SVG can hold scripts, so it is not allowed');
    assert.equal(sniffImage(Buffer.from('hello')), null);
  });

  it('accepts good pictures, ignores a data: prefix, and reports the real type', () => {
    const result = checkImages([{ data: `data:image/jpeg;base64,${PNG}` }, { data: GIF }]);
    assert.ok(result.ok);
    assert.deepEqual(result.images.map((i) => i.mediaType), ['image/png', 'image/gif'], 'the type the browser claimed is ignored');
  });

  it('says nothing is wrong when there are no pictures', () => {
    assert.deepEqual(checkImages(undefined), { ok: true, images: [] });
    assert.deepEqual(checkImages([]), { ok: true, images: [] });
  });

  it('refuses a file that is not a picture, even when it is named like one', () => {
    const result = checkImages([{ data: b64('<script>alert(1)</script>') }]);
    assert.equal(result.ok, false);
    assert.match((result as { message: string }).message, /not a PNG, JPEG, GIF or WebP/);
  });

  it('refuses text that is not base64', () => {
    const result = checkImages([{ data: 'this is not base64 !!!!' }]);
    assert.equal(result.ok, false);
    assert.match((result as { message: string }).message, /could not be read/);
  });

  it('refuses a picture that is too big, and too many pictures', () => {
    const big = Buffer.concat([Buffer.from(PNG, 'base64'), Buffer.alloc(MAX_IMAGE_BYTES)]).toString('base64');
    const tooBig = checkImages([{ data: big }]);
    assert.equal(tooBig.ok, false);
    assert.match((tooBig as { message: string }).message, /over 4 MB/);
    const many = checkImages(Array.from({ length: MAX_IMAGES + 1 }, () => ({ data: PNG })));
    assert.equal(many.ok, false);
  });

  it('puts the pictures before the words in the message for Claude Code', () => {
    const message = userMessageWithImages('Make it look like this', [{ mediaType: 'image/png', data: PNG }]);
    assert.equal(message.message.role, 'user');
    assert.deepEqual(message.message.content.map((c) => c.type), ['image', 'text']);
    assert.deepEqual((message.message.content[0] as { source: unknown }).source, { type: 'base64', media_type: 'image/png', data: PNG });
  });
});
