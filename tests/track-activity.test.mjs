import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { transformWithEsbuild } from 'vite';

const source = (await readFile(new URL('../supabase/functions/track-activity/index.ts', import.meta.url), 'utf8'))
  .replace("import { createClient } from 'npm:@supabase/supabase-js@2';", 'const createClient = globalThis.testTrackingClient;')
  .replace("import { withSupabase } from 'npm:@supabase/server@1';", 'const withSupabase = globalThis.testTrackingWrapper;');
const { code } = await transformWithEsbuild(source, 'index.ts');
const records = [];
globalThis.testTrackingClient = () => ({ from: (table) => ({ insert: async (record) => { records.push({ table, record }); return { error: null }; } }) });
globalThis.testTrackingWrapper = (_options, handler) => handler;
globalThis.Deno = { env: { get: (name) => ({ SUPABASE_URL: 'https://example.test', SUPABASE_SERVICE_ROLE_KEY: 'test-key' })[name] } };
const { default: handler } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const sessionId = 'c0d8c46c-567c-4c69-8e24-9eb3e832c345';
const leadId = 'd0d8c46c-567c-4c69-8e24-9eb3e832c345';
const request = (body) => new Request('https://example.test/track', { method: 'POST', headers: { 'cf-connecting-ip': '192.0.2.1' }, body: JSON.stringify(body) });

test('stores visits with server-observed IP and attribution', async () => {
  const response = await handler.fetch(request({ kind: 'visit', session_id: sessionId, page_path: '/', utm_source: 'instagram', ip_address: '198.51.100.1' }));
  assert.equal(response.status, 200);
  assert.equal(records.at(-1).table, 'dashboard_visits');
  assert.equal(records.at(-1).record.ip_address, '192.0.2.1');
  assert.equal(records.at(-1).record.utm_source, 'instagram');
});

test('uses forwarded IP when the connecting-IP header is unavailable', async () => {
  const forwarded = new Request('https://example.test/track', { method: 'POST', headers: { 'x-forwarded-for': '2001:db8::1, 192.0.2.1' }, body: JSON.stringify({ kind: 'visit', session_id: sessionId }) });
  assert.equal((await handler.fetch(forwarded)).status, 200);
  assert.equal(records.at(-1).record.ip_address, '2001:db8::1');
});

test('skips invalid IP headers and never stores invalid addresses', async () => {
  const fallback = new Request('https://example.test/track', { method: 'POST', headers: { 'cf-connecting-ip': 'invalid', 'x-real-ip': '192.0.2.9' }, body: JSON.stringify({ kind: 'visit', session_id: sessionId }) });
  assert.equal((await handler.fetch(fallback)).status, 200);
  assert.equal(records.at(-1).record.ip_address, '192.0.2.9');
  const invalid = new Request('https://example.test/track', { method: 'POST', headers: { 'x-forwarded-for': 'invalid' }, body: JSON.stringify({ kind: 'visit', session_id: sessionId }) });
  assert.equal((await handler.fetch(invalid)).status, 200);
  assert.equal(records.at(-1).record.ip_address, null);
});

test('stores valid lead events and rejects invalid activity', async () => {
  const response = await handler.fetch(request({ kind: 'event', session_id: sessionId, lead_tracking_id: leadId, event_type: 'whatsapp_share' }));
  assert.equal(response.status, 200);
  assert.equal(records.at(-1).table, 'dashboard_events');
  assert.equal(records.at(-1).record.lead_tracking_id, leadId);
  assert.equal((await handler.fetch(request({ kind: 'event', session_id: sessionId, lead_tracking_id: leadId, event_type: 'other' }))).status, 400);
  assert.equal((await handler.fetch(request({ kind: 'visit', session_id: 'invalid' }))).status, 400);
});