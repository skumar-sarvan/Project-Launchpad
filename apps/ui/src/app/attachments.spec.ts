import { Attachments, MAX_IMAGES, MAX_IMAGE_BYTES } from './core/attachments';

const png = (name = 'shot.png', size = 8) => new File([new Uint8Array(size)], name, { type: 'image/png' });

describe('pictures waiting to be sent', () => {
  it('adds a picture and keeps what is sent apart from what is shown', async () => {
    const a = new Attachments();
    expect(await a.addFrom([png()])).toBe(true);
    expect(a.count()).toBe(1);
    expect(a.payload()[0].data).not.toContain('data:');
    expect(a.urls()[0].startsWith('data:image/png;base64,')).toBe(true);
  });

  it('ignores a paste that has no picture, so pasted words behave as usual', async () => {
    const a = new Attachments();
    expect(await a.addFrom([new File(['hello'], 'notes.txt', { type: 'text/plain' })])).toBe(false);
    expect(await a.addFrom(null)).toBe(false);
    expect(a.count()).toBe(0);
    expect(a.problem()).toBe('');
  });

  it('refuses a picture type that is not allowed, and says why', async () => {
    const a = new Attachments();
    await a.addFrom([new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' })]);
    expect(a.count()).toBe(0);
    expect(a.problem()).toContain('not a PNG, JPEG, GIF or WebP');
  });

  it('refuses a picture that is too big', async () => {
    const a = new Attachments();
    await a.addFrom([png('big.png', MAX_IMAGE_BYTES + 1)]);
    expect(a.count()).toBe(0);
    expect(a.problem()).toContain('over 4 MB');
  });

  it('stops at the limit, and lets one be removed to make room', async () => {
    const a = new Attachments();
    await a.addFrom(Array.from({ length: MAX_IMAGES + 1 }, (_, i) => png(`p${i}.png`)));
    expect(a.count()).toBe(MAX_IMAGES);
    expect(a.full()).toBe(true);
    expect(a.problem()).toContain('up to 4');
    a.remove(a.items()[0].id);
    expect(a.count()).toBe(MAX_IMAGES - 1);
    expect(a.full()).toBe(false);
    expect(a.problem()).toBe('');
  });

  it('clears everything after a message is sent', async () => {
    const a = new Attachments();
    await a.addFrom([png(), png('two.png')]);
    a.clear();
    expect(a.count()).toBe(0);
    expect(a.payload()).toEqual([]);
  });
});
