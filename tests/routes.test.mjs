import assert from 'node:assert/strict';
import test from 'node:test';
import { convertLegacyRoute, currentPage, pageUrl } from '../src/routes.js';

test('resolves clean routes and static hosting base paths', () => {
  assert.equal(currentPage({ pathname: '/dashboard', hash: '' }), 'dashboard');
  assert.equal(currentPage({ pathname: '/privacy/', hash: '' }), 'privacy');
  assert.equal(currentPage({ pathname: '/welkmeet/terms', hash: '' }, '/welkmeet/'), 'terms');
  assert.equal(currentPage({ pathname: '/welkmeet-other/dashboard', hash: '' }, '/welkmeet/'), '');
  assert.equal(pageUrl('dashboard', '/welkmeet/'), '/welkmeet/dashboard');
});

test('converts legacy hash routes while retaining query parameters', () => {
  let destination;
  const history = { state: null, replaceState: (_state, _title, url) => { destination = url; } };
  convertLegacyRoute({ hash: '#dashboard', search: '?utm_source=test' }, history, '/welkmeet/');
  assert.equal(destination, '/welkmeet/dashboard?utm_source=test');
  assert.equal(currentPage({ pathname: '/', hash: '#dashboard' }), 'dashboard');
});

test('resolves the standalone account deletion route', () => {
  assert.equal(currentPage({ pathname: '/delete-account', hash: '' }), 'delete-account');
  assert.equal(currentPage({ pathname: '/delete-account/', hash: '' }), 'delete-account');
  assert.equal(currentPage({ pathname: '/welkmeet/delete-account', hash: '' }, '/welkmeet/'), 'delete-account');
});