import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { friendlyError } from '../src/modelcall.ts';

const apiError = (status: number, message: string) => Anthropic.APIError.generate(status, { type: 'error', error: { type: 'invalid_request_error', message } }, undefined, new Headers());

describe('telling the developer what went wrong with Claude', () => {
  it('says plainly when the account has no credit left, and where to add some', () => {
    const text = friendlyError(apiError(400, 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing.'));
    assert.match(text, /no credit left/);
    assert.match(text, /Plans & Billing/);
    assert.ok(!text.includes('{'), 'no raw reply');
  });

  it('explains a conversation that has grown too long', () => {
    assert.match(friendlyError(apiError(400, 'prompt is too long: 250000 tokens > 200000 maximum')), /too long/);
  });

  it('keeps the other messages', () => {
    assert.match(friendlyError(apiError(401, 'invalid x-api-key')), /key was rejected/);
    assert.match(friendlyError(apiError(429, 'rate')), /rate limit/);
    assert.match(friendlyError(apiError(400, 'something else')), /could not accept the request/);
    assert.match(friendlyError(new Error('plain')), /plain/);
  });
});
