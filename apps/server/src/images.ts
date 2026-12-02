import { z } from 'zod';

/**
 * Pictures the developer pastes or attaches in the chat (a screenshot, a mock-up, an error).
 * They live only in memory for one message. They are never written to the project or to disk.
 * The type comes from the picture's own first bytes, never from the name or type the browser says it has.
 */

export const MAX_IMAGES = 4;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export interface ImageInput {
  /** What the bytes really are, worked out here. */
  mediaType: 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
  /** Base64, with no "data:" prefix. */
  data: string;
}

/** What the browser sends: base64 only. The server works out the type. */
export const ImagesSchema = z.array(z.object({ data: z.string().min(8).max(Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 8) })).max(MAX_IMAGES);

/** The real type of a picture from its first bytes, or null when it is not one of the allowed pictures. */
export function sniffImage(bytes: Uint8Array): ImageInput['mediaType'] | null {
  const at = (i: number) => bytes[i];
  if (bytes.length >= 8 && at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47 && at(4) === 0x0d && at(5) === 0x0a && at(6) === 0x1a && at(7) === 0x0a) return 'image/png';
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'image/jpeg';
  if (bytes.length >= 6 && at(0) === 0x47 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x38 && (at(4) === 0x37 || at(4) === 0x39) && at(5) === 0x61) return 'image/gif';
  if (bytes.length >= 12 && at(0) === 0x52 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x46 && at(8) === 0x57 && at(9) === 0x45 && at(10) === 0x42 && at(11) === 0x50) return 'image/webp';
  return null;
}

export type ImageCheck = { ok: true; images: ImageInput[] } | { ok: false; message: string };

/** Checks every picture. Refuses the whole message, with a plain reason, if any one is not allowed. */
export function checkImages(raw: { data: string }[] | undefined): ImageCheck {
  const list = raw ?? [];
  if (list.length > MAX_IMAGES) return { ok: false, message: `Attach at most ${MAX_IMAGES} pictures to one message.` };
  const images: ImageInput[] = [];
  for (const [i, item] of list.entries()) {
    const label = list.length > 1 ? `Picture ${i + 1}` : 'The picture';
    const data = item.data.replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return { ok: false, message: `${label} could not be read.` };
    const bytes = Buffer.from(data, 'base64');
    if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, message: `${label} is over ${MAX_IMAGE_BYTES / 1024 / 1024} MB. Use a smaller one.` };
    const mediaType = sniffImage(bytes);
    if (!mediaType) return { ok: false, message: `${label} is not a PNG, JPEG, GIF or WebP picture.` };
    images.push({ mediaType, data: bytes.toString('base64') });
  }
  return { ok: true, images };
}

/** The structured message Claude Code reads when a message has pictures: the pictures first, then the words. */
export function userMessageWithImages(text: string, images: ImageInput[]) {
  return {
    type: 'user',
    message: {
      role: 'user',
      content: [
        ...images.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.mediaType, data: i.data } })),
        { type: 'text', text },
      ],
    },
  };
}
