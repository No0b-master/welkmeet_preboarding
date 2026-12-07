import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDashboardData, loadTable, paginateRows, toCsv } from '../src/dashboard-data.js';

test('paginates dashboard rows in groups of ten without changing the source', () => {
  const rows = Array.from({ length: 25 }, (_, id) => ({ id }));
  const first = paginateRows(rows, 1);
  const second = paginateRows(rows, 2);
  const last = paginateRows(rows, 3);
  assert.deepEqual(first, { rows: rows.slice(0, 10), page: 1, totalPages: 3, start: 1, end: 10 });
  assert.deepEqual(second, { rows: rows.slice(10, 20), page: 2, totalPages: 3, start: 11, end: 20 });
  assert.deepEqual(last, { rows: rows.slice(20), page: 3, totalPages: 3, start: 21, end: 25 });
  assert.equal(rows.length, 25);
});

test('handles empty tables, exact page boundaries and shrinking filtered results', () => {
  assert.deepEqual(paginateRows([], 3), { rows: [], page: 1, totalPages: 1, start: 0, end: 0 });
  const rows = Array.from({ length: 20 }, (_, id) => ({ id }));
  assert.equal(paginateRows(rows, 2).rows.length, 10);
  assert.equal(paginateRows(rows, 3).page, 2);
  assert.equal(paginateRows(rows, 0).page, 1);
  assert.deepEqual(paginateRows(rows.slice(0, 3), 2), { rows: rows.slice(0, 3), page: 1, totalPages: 1, start: 1, end: 3 });
});

test('loads every row even when the server applies a smaller page limit', async () => {
  const source = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
  const client = { from: () => ({ select() { return this; }, order() { return this; }, limit() { return this; }, gt(_field, id) { this.after = id; return this; }, then(resolve) { return resolve({ data: source.filter((row) => row.id > (this.after || 0)).slice(0, 2), error: null }); } }) };
  assert.deepEqual(await loadTable(client, 'waitlist'), source);
});

test('aggregates campaigns by IP and connects engagement to leads', () => {
  const leads = [{ id: 1, created_at: '2026-01-01', utm_source: 'instagram', utm_campaign: 'spring', visitor_session_id: 'session', lead_tracking_id: 'lead', ip_address: '203.0.113.1', wants_to_host: true }, { id: 2, created_at: '2026-01-02' }];
  const visits = [{ session_id: 'session', ip_address: '192.0.2.1', utm_source: 'instagram', utm_campaign: 'spring' }, { session_id: 'session', ip_address: '192.0.2.1', utm_source: 'instagram', utm_campaign: 'spring' }, { session_id: 'other', ip_address: null }];
  const events = [{ session_id: 'session', lead_tracking_id: 'lead', event_type: 'host_checked' }, { session_id: 'session', lead_tracking_id: 'lead', event_type: 'host_unchecked' }, { session_id: 'session', lead_tracking_id: 'lead', event_type: 'whatsapp_share' }, { session_id: 'session', lead_tracking_id: 'lead', event_type: 'whatsapp_share' }, { session_id: 'session', lead_tracking_id: 'lead', event_type: 'copy_message' }, { session_id: 'anonymous', lead_tracking_id: 'pending', event_type: 'host_checked' }];
  const result = buildDashboardData(leads, visits, events);
  assert.equal(result.uniqueVisitors, 1);
  assert.equal(result.visitsWithoutIp, 1);
  assert.deepEqual(result.campaigns[0], { source: 'instagram', campaign: 'spring', visits: 2, leads: 1, uniqueVisitors: 1 });
  assert.deepEqual(result.leads[1].ips, ['203.0.113.1', '192.0.2.1']);
  assert.deepEqual(result.leads[1].engagement, { hostClicked: true, whatsapp: 2, copy: 1 });
  assert.equal(result.leads[0].id, 2);
  assert.equal(result.sessions.find((session) => session.sessionId === 'anonymous').hostClicked, true);
  assert.deepEqual(result.sessions.find((session) => session.sessionId === 'session').ips, ['192.0.2.1']);
});

test('quotes CSV values and protects spreadsheet formulas', () => {
  const csv = toCsv([{ value: '=1+1' }, { value: 'A, "B"' }], [{ label: 'Value', value: (row) => row.value }]);
  assert.equal(csv, '"Value"\r\n"\'=1+1"\r\n"A, ""B"""');
});