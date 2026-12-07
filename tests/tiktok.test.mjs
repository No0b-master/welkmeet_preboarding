import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../src/tiktok.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const bootstrap = html.match(/<script>\s*(window\.welkmeetInitializeTikTok[\s\S]*?)<\/script>/)[1];

function setup(allowed = true) {
  const scripts = [];
  const window = { welkmeetTrackingAllowed: allowed };
  const document = {
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: { insertBefore: (script) => scripts.push(script) } }],
  };
  const context = vm.createContext({ window, document, console });
  vm.runInContext(bootstrap, context);
  vm.runInContext(source.replaceAll('export function ', 'function '), context);
  return { context, window, scripts };
}

test('preserves one root Pixel initialization and initial PageView', () => {
  const { window, scripts } = setup();
  window.welkmeetInitializeTikTok();
  window.welkmeetInitializeTikTok();
  assert.equal(scripts.length, 1);
  assert.match(scripts[0].src, /sdkid=DCAVOARC77U56QARDHTG&lib=ttq/);
  assert.equal(window.ttq.filter(([method]) => method === 'page').length, 1);
});

test('tracks landing views once per navigation, including Strict Mode replays', () => {
  const { context, window, scripts } = setup();
  for (const page of ['', '', 'privacy', 'privacy', '', '', 'dashboard', 'dashboard', '']) {
    context.trackTikTokPage(page);
  }
  assert.equal(scripts.length, 1);
  assert.equal(window.ttq.filter(([method]) => method === 'page').length, 4);
  const views = window.ttq.filter(([method]) => method === 'track');
  assert.equal(views.length, 3);
  for (const [, event, params] of views) {
    assert.equal(event, 'ViewContent');
    assert.equal(JSON.stringify(params), '{"contents":[{"content_id":"welkmeet-waitlist","content_type":"product","content_name":"WelkMeet Waitlist"}]}');
  }
});

test('initializes on public client navigation from an untracked dashboard', () => {
  const { context, window, scripts } = setup(false);
  context.trackTikTokPage('dashboard');
  assert.equal(scripts.length, 0);
  context.trackTikTokPage('');
  context.trackTikTokPage('');
  assert.equal(scripts.length, 1);
  assert.equal(window.ttq.filter(([method]) => method === 'page').length, 1);
  assert.equal(window.ttq.filter(([method]) => method === 'track').length, 1);
});

test('queues one Lead per confirmed registration and sends no personal parameters', () => {
  const { context, window } = setup();
  context.trackTikTokLead('failed', false);
  context.trackTikTokLead('duplicate', false);
  context.trackTikTokLead('unconfirmed', undefined);
  context.trackTikTokLead('', true);
  context.trackTikTokLead('new-registration', true);
  context.trackTikTokLead('new-registration', true);
  const leads = window.ttq.filter(([method, event]) => method === 'track' && event === 'Lead');
  assert.equal(leads.length, 1);
  assert.equal(JSON.stringify(leads[0]), '["track","Lead",{"contents":[{"content_id":"welkmeet-waitlist","content_type":"product","content_name":"WelkMeet Waitlist"}]},{"event_id":"new-registration"}]');
});

test('tracking errors are logged without breaking signup', () => {
  const { context, window } = setup();
  const errors = [];
  context.console = { error: (message) => errors.push(message), warn: (message) => errors.push(message) };
  window.ttq.track = () => { throw new Error('SDK unavailable'); };
  assert.doesNotThrow(() => context.trackTikTokLead('new-registration', true));
  assert.equal(errors.length, 1);
  context.trackTikTokLead('new-registration', true);
  assert.equal(errors.length, 1);
});
