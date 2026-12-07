import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { transformWithEsbuild } from 'vite';
import { createClient } from '@supabase/supabase-js';

const source = (await readFile(new URL('../supabase/functions/waitlist-signup/index.ts', import.meta.url), 'utf8'))
  .replace("import { withSupabase } from 'npm:@supabase/server@1';", 'const withSupabase = globalThis.testWithSupabase;');
const { code } = await transformWithEsbuild(source, 'index.ts');
globalThis.testWithSupabase = (_options, handler) => handler;
globalThis.Deno = { env: { get: (name) => ({ META_PIXEL_ID: '12345', META_ACCESS_TOKEN: 'test-token' })[name] } };
const { default: handler } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);

const entry = { name: 'Test Person', phone: '+971501234567', place: 'Dubai', ip_guessed_emirate: 'Abu Dhabi', wants_to_host: true, utm_source: 'instagram' };
const eventId = 'c0d8c46c-567c-4c69-8e24-9eb3e832c345';
const makeRequest = (overrides = {}) => new Request('https://example.test/functions/v1/waitlist-signup', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'user-agent': 'test-browser', 'cf-connecting-ip': '192.0.2.1' },
  body: JSON.stringify({ entry, event_id: eventId, pixel_id: '12345', fbp: 'fb.1.123.456', fbc: 'fb.1.123.abc', ...overrides }),
});
const makeContext = (insert) => ({ supabase: { from: () => ({ insert: (value) => ({ setHeader: (name, header) => insert(value, name, header) }) }) } });

test('saves before sending a matching server Lead event', async () => {
  const calls = [];
  let event;
  const context = makeContext(async (value, name, header) => { calls.push('insert'); assert.equal(value.place, 'Dubai'); assert.equal(name, 'x-welkmeet-origin-ip'); assert.equal(header, '192.0.2.1'); return { error: null }; });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => { calls.push('meta'); event = JSON.parse(options.body).data[0]; assert.match(url, /v27\.0\/12345\/events$/); return new Response('{}'); };
  try {
    const response = await handler.fetch(makeRequest(), context);
    assert.deepEqual(await response.json(), { ok: true, created: true, meta_sent: true });
    assert.deepEqual(calls, ['insert', 'meta']);
    assert.equal(event.event_id, eventId);
    assert.equal(event.user_data.ph[0], createHash('sha256').update('971501234567').digest('hex'));
    assert.equal(event.user_data.fn[0], createHash('sha256').update('test').digest('hex'));
    assert.equal(event.user_data.client_ip_address, '192.0.2.1');
    assert.equal(event.user_data.fbp, 'fb.1.123.456');
    assert.equal(event.custom_data.wants_to_host, true);
  } finally { globalThis.fetch = originalFetch; }
});

test('rejects duplicate signups before sending a conversion', async () => {
  const context = makeContext(async () => ({ error: { code: '23505' } }));
  const response = await handler.fetch(makeRequest(), context);
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, '23505');
});

test('never confirms creation for failed inserts, including phone or email conflicts', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { assert.fail('Failed inserts must not send conversions'); };
  try {
    for (const code of ['23505', '42501', '08006']) {
      const response = await handler.fetch(makeRequest(), makeContext(async () => ({ error: { code } })));
      const body = await response.json();
      assert.equal(response.status, code === '23505' ? 409 : 500);
      assert.notEqual(body.created, true);
      assert.notEqual(body.ok, true);
    }
  } finally { globalThis.fetch = originalFetch; }
});

test('keeps a successful signup successful if Meta is unavailable', async () => {
  const context = makeContext(async () => ({ error: null }));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('unavailable'); };
  try {
    const response = await handler.fetch(makeRequest(), context);
    assert.deepEqual(await response.json(), { ok: true, created: true, meta_sent: false });
  } finally { globalThis.fetch = originalFetch; }
});

test('saves the signup without Meta when the access token is missing', async () => {
  const originalEnv = globalThis.Deno.env;
  globalThis.Deno.env = { get: (name) => ({ META_PIXEL_ID: '12345' })[name] };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('Meta should not be called'); };
  try {
    let saved = false;
    const response = await handler.fetch(makeRequest({ pixel_id: '99999' }), makeContext(async () => { saved = true; return { error: null }; }));
    assert.deepEqual(await response.json(), { ok: true, created: true, meta_sent: false });
    assert.equal(saved, true);
  } finally {
    globalThis.Deno.env = originalEnv;
    globalThis.fetch = originalFetch;
  }
});

test('rejects a pixel mismatch before saving', async () => {
  const response = await handler.fetch(makeRequest({ pixel_id: '99999' }), {});
  assert.equal(response.status, 503);
});

test('rejects invalid session identifiers and emirate guesses', async () => {
  assert.equal((await handler.fetch(makeRequest({ entry: { ...entry, visitor_session_id: 'invalid' } }), {})).status, 400);
  assert.equal((await handler.fetch(makeRequest({ entry: { ...entry, ip_guessed_emirate: 'invalid' } }), {})).status, 400);
  assert.equal((await handler.fetch(makeRequest({ entry: { ...entry, email: 'invalid' } }), {})).status, 400);
});

test('preserves optional email and tracking identifiers when saving a lead', async () => {
  let saved;
  const context = makeContext(async (value) => { saved = value; return { error: null }; });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}');
  try {
    const response = await handler.fetch(makeRequest({ entry: { ...entry, email: 'person@example.test', lead_tracking_id: eventId, visitor_session_id: eventId } }), context);
    assert.equal(response.status, 200);
    assert.equal(saved.email, 'person@example.test');
    assert.equal(saved.lead_tracking_id, eventId);
    assert.equal(saved.visitor_session_id, eventId);
  } finally { globalThis.fetch = originalFetch; }
});

test('forwards a valid visitor IP or marks it unavailable without using a server IP', async () => {
  const headers = [];
  const context = makeContext(async (_value, _name, header) => { headers.push(header); return { error: null }; });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}');
  try {
    const body = JSON.stringify({ entry, event_id: eventId, pixel_id: '12345' });
    const forwarded = new Request('https://example.test/functions/v1/waitlist-signup', { method: 'POST', headers: { 'cf-connecting-ip': 'invalid', 'x-forwarded-for': '2001:db8::1, 192.0.2.1' }, body });
    const missing = new Request('https://example.test/functions/v1/waitlist-signup', { method: 'POST', body });
    assert.equal((await handler.fetch(forwarded, context)).status, 200);
    assert.equal((await handler.fetch(missing, context)).status, 200);
    assert.deepEqual(headers, ['2001:db8::1', 'unavailable']);
  } finally { globalThis.fetch = originalFetch; }
});

test('sends the original IP header through the Supabase database client', async () => {
  let sentHeaders;
  const client = createClient('https://example.test', 'test-key', {
    auth: { persistSession: false },
    global: { fetch: async (_url, options) => { sentHeaders = new Headers(options.headers); return new Response(null, { status: 201 }); } },
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}');
  try {
    assert.equal((await handler.fetch(makeRequest(), { supabase: client })).status, 200);
    assert.equal(sentHeaders.get('x-welkmeet-origin-ip'), '192.0.2.1');
  } finally { globalThis.fetch = originalFetch; }
});