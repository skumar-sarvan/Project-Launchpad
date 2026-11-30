import Anthropic from '@anthropic-ai/sdk';
import { MAX_OUTPUT_TOKENS } from './config.ts';
import type { SettingsStore } from './secrets.ts';

/** What Launchpad needs from the Anthropic SDK. A scripted stand-in can replace it in tests. */
export interface StreamLike {
  on(event: 'text', listener: (delta: string) => void): unknown;
  finalMessage(): Promise<Anthropic.Beta.BetaMessage>;
}
export interface ClientLike {
  beta: { messages: { stream(params: any, options?: { signal?: AbortSignal }): StreamLike } };
}

export type CreateClient = (apiKey: string | undefined) => ClientLike;

/**
 * Calls Claude and streams the answer. Shared by the page-building assistant, the project planner and the
 * skill teacher, so they all behave the same way when something goes wrong.
 */
export class ModelCaller {
  /** Switched off for the rest of the run if the API rejects the fallback options. */
  useFallbacks = true;
  private readonly createClient: CreateClient;
  private readonly settings: SettingsStore;

  constructor(createClient: CreateClient, settings: SettingsStore) {
    this.createClient = createClient;
    this.settings = settings;
  }

  /** The settings every request shares. `extra` adds to or replaces them. */
  baseParams(extra: Record<string, unknown>, fallbacks = this.useFallbacks): Record<string, unknown> {
    const params: Record<string, unknown> = {
      model: this.settings.getModel(),
      max_tokens: MAX_OUTPUT_TOKENS,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'high' },
      ...extra,
    };
    if (fallbacks) {
      // If Claude declines on safety grounds, the API retries on a fallback model inside the same call.
      params['betas'] = ['server-side-fallback-2026-07-01'];
      params['fallbacks'] = 'default';
    }
    return params;
  }

  /** @param build makes the request. It is called again without the fallback options if the API rejects them. */
  async call(
    build: (fallbacks: boolean) => Record<string, unknown>,
    onText: (delta: string) => void,
    signal?: AbortSignal,
  ): Promise<Anthropic.Beta.BetaMessage> {
    const client = this.createClient(this.settings.getApiKey());
    let jsonRetries = 0;
    for (;;) {
      try {
        const stream = client.beta.messages.stream(build(this.useFallbacks), { signal });
        stream.on('text', onText);
        return await stream.finalMessage();
      } catch (err) {
        if (signal?.aborted) throw err;
        if (this.useFallbacks && err instanceof Anthropic.BadRequestError && /fallback|beta/i.test(err.message)) {
          this.useFallbacks = false; // this account or SDK does not accept the fallback options: carry on without them
          continue;
        }
        // A tool input that streamed in unparseable, or a dropped connection, is retried twice. API errors are not.
        if (err instanceof Anthropic.APIError || jsonRetries++ >= 2) throw err;
      }
    }
  }
}

/** Plain-language messages for the errors a developer will actually meet. */
export function friendlyError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return 'The Claude API key was rejected. Check it in Settings.';
  if (err instanceof Anthropic.PermissionDeniedError) return 'This API key is not allowed to use that model. Choose another model in Settings.';
  if (err instanceof Anthropic.NotFoundError) return 'That Claude model was not found. Choose another model in Settings.';
  if (err instanceof Anthropic.RateLimitError) return 'Claude is busy or the rate limit was reached. Wait a moment and try again.';
  if (err instanceof Anthropic.BadRequestError) {
    // The account has no credit left: say so, with where to fix it, instead of showing the raw reply.
    if (/credit balance is too low/i.test(err.message)) return 'The Claude API account that owns this key has no credit left. This is the API balance at console.anthropic.com (Plans & Billing), not the usage allowance of a Claude.ai or Claude Code plan. Check the balance of the organisation that owns the key, or put a key from another one in Settings. Nothing was lost: your conversation is still here.';
    if (/(prompt is too long|too many tokens|maximum context)/i.test(err.message)) return 'This conversation has grown too long for Claude. Press Start over and describe what you need again.';
    return `Claude could not accept the request: ${err.message}`;
  }
  if (err instanceof Anthropic.InternalServerError && err.status === 529) return 'Claude is overloaded right now. Wait a minute and try again.';
  if (err instanceof Anthropic.APIConnectionError) return 'Could not reach Claude. Check the internet connection and try again.';
  if (err instanceof Anthropic.APIError) return `Claude returned an error (${err.status ?? 'unknown'}). Try again in a moment.`;
  return err instanceof Error ? err.message : 'Something went wrong.';
}
