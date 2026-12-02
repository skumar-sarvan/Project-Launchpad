import { computed, signal } from '@angular/core';

/** Keep these in step with MAX_IMAGES and MAX_IMAGE_BYTES in apps/server/src/images.ts. The server checks again. */
export const MAX_IMAGES = 4;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

export interface Attachment {
  id: number;
  name: string;
  /** For the thumbnail. */
  url: string;
  /** What is sent: base64 with no prefix. */
  data: string;
}

/** The pictures waiting to go with the next message. Held in memory only. */
export class Attachments {
  readonly items = signal<Attachment[]>([]);
  /** The reason the last picture was not added, in plain words. */
  readonly problem = signal('');
  readonly count = computed(() => this.items().length);
  readonly full = computed(() => this.items().length >= MAX_IMAGES);
  private next = 1;

  /** Pictures found in what was pasted or dropped. Returns true when there was at least one, so the page can stop the browser's own handling. */
  async addFrom(files: Iterable<File> | ArrayLike<File> | null | undefined): Promise<boolean> {
    const list = Array.from(files ?? []).filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(f.name));
    if (!list.length) return false;
    this.problem.set('');
    for (const file of list) {
      if (this.items().length >= MAX_IMAGES) {
        this.problem.set(`You can attach up to ${MAX_IMAGES} pictures to one message.`);
        break;
      }
      if (!ALLOWED.includes(file.type)) {
        this.problem.set(`${file.name || 'That file'} is not a PNG, JPEG, GIF or WebP picture.`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        this.problem.set(`${file.name || 'That picture'} is over ${MAX_IMAGE_BYTES / 1024 / 1024} MB. Use a smaller one.`);
        continue;
      }
      try {
        const url = await readAsDataUrl(file);
        const data = url.slice(url.indexOf(',') + 1);
        this.items.update((all) => [...all, { id: this.next++, name: file.name || 'Pasted picture', url, data }]);
      } catch {
        this.problem.set(`${file.name || 'That picture'} could not be read.`);
      }
    }
    return true;
  }

  remove(id: number): void {
    this.items.update((all) => all.filter((a) => a.id !== id));
    this.problem.set('');
  }

  clear(): void {
    this.items.set([]);
    this.problem.set('');
  }

  /** What goes to the server. */
  payload(): { data: string }[] {
    return this.items().map((a) => ({ data: a.data }));
  }

  /** What stays in the conversation to look at. */
  urls(): string[] {
    return this.items().map((a) => a.url);
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Not text')));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
