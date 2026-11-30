import { Injectable } from '@angular/core';
import type { AgentEvent } from './models';

export class ApiError extends Error {
  readonly status: number;
  /** A short reason the server gave, when it gave one (for example "not-installed"). */
  readonly code: string | null;
  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Reads the one-time token the server put into this page. */
export function readToken(doc: Document = document): string | null {
  const value = doc.querySelector('meta[name="launchpad-token"]')?.getAttribute('content');
  return value && value !== '__LAUNCHPAD_TOKEN__' ? value : null;
}

/** Splits a Server-Sent Events text into complete events and the unfinished rest. */
export function parseSse<T = AgentEvent>(buffer: string): { events: T[]; rest: string } {
  const chunks = buffer.split('\n\n');
  const rest = chunks.pop() ?? '';
  const events: T[] = [];
  for (const chunk of chunks) {
    const line = chunk.split('\n').find((l) => l.startsWith('data: '));
    if (!line) continue;
    try {
      events.push(JSON.parse(line.slice(6)) as T);
    } catch {
      /* ignore a broken event */
    }
  }
  return { events, rest };
}

/** Talks to the Launchpad server on this computer. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly token = readToken();

  /** False when the page was not opened from the address the server printed. */
  get connected(): boolean {
    return this.token !== null;
  }

  private headers(json = true): Record<string, string> {
    return { ...(json ? { 'content-type': 'application/json' } : {}), 'x-launchpad-token': this.token ?? '' };
  }

  private async fail(res: Response): Promise<never> {
    let message = `Something went wrong (${res.status}).`;
    let code: string | null = null;
    try {
      const body = (await res.json()) as { error?: string; details?: string; code?: string };
      code = body.code ?? null;
      if (body.error) message = body.details ? `${body.error} ${body.details}` : body.error;
    } catch {
      /* keep the generic message */
    }
    // "Not found." from the server means it does not know the request: it is older than this page.
    if (res.status === 404 && message === 'Not found.') {
      message = 'Launchpad did not recognise that request, so it is probably out of date. Stop it (Ctrl+C in its terminal), start it again with npm start, and reload this page.';
    }
    throw new ApiError(message, res.status, code);
  }

  async request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    if (!this.connected) throw new ApiError('Open Launchpad from the address shown in the terminal.', 0);
    let res: Response;
    try {
      res = await fetch(url, { method, headers: this.headers(body !== undefined), body: body === undefined ? undefined : JSON.stringify(body), signal });
    } catch (e) {
      if (signal?.aborted) throw new ApiError('Cancelled.', 0);
      throw new ApiError('Cannot reach Launchpad. Is it still running in the terminal?', 0);
    }
    if (!res.ok) return this.fail(res);
    return (await res.json()) as T;
  }

  /** Sends a request and yields the server's events (the assistant's, or a setup job's) as they arrive. */
  async *stream<T = AgentEvent>(url: string, body: unknown, signal?: AbortSignal): AsyncGenerator<T> {
    if (!this.connected) throw new ApiError('Open Launchpad from the address shown in the terminal.', 0);
    let res: Response;
    try {
      res = await fetch(url, { method: 'POST', headers: this.headers(), body: JSON.stringify(body), signal });
    } catch (e) {
      if (signal?.aborted) return;
      throw new ApiError('Cannot reach Launchpad. Is it still running in the terminal?', 0);
    }
    if (!res.ok || !res.body) return this.fail(res);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parsed = parseSse<T>(buffer);
      buffer = parsed.rest;
      for (const event of parsed.events) yield event;
    }
  }
}
