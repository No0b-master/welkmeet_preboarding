import assert from 'node:assert/strict';
import test from 'node:test';
import { isDuplicateSignup, isSignupFunctionAvailable } from '../src/signup.js';

test('detects an unavailable signup function without submitting data', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://example.test/functions/v1/waitlist-signup');
      assert.equal(options.method, 'GET');
      return new Response(null, { status: 404 });
    };
    assert.equal(await isSignupFunctionAvailable('https://example.test'), false);
    globalThis.fetch = async () => new Response(null, { status: 401 });
    assert.equal(await isSignupFunctionAvailable('https://example.test'), true);
    globalThis.fetch = async () => new Response(null, { status: 503 });
    assert.equal(await isSignupFunctionAvailable('https://example.test'), false);
    globalThis.fetch = async () => { throw new Error('network error'); };
    assert.equal(await isSignupFunctionAvailable('https://example.test'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('recognizes duplicate signups from database and function errors', () => {
  assert.equal(isDuplicateSignup({ code: '23505' }), true);
  assert.equal(isDuplicateSignup({ message: 'Conflict' }, 409), true);
  assert.equal(isDuplicateSignup({ context: new Response(null, { status: 409 }) }), true);
  assert.equal(isDuplicateSignup({ code: '42501' }, 403), false);
});