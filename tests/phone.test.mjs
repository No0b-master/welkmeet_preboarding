import assert from 'node:assert/strict';
import test from 'node:test';
import { countries, formatPhone } from '../src/phone.js';

test('lists the requested countries first, followed by other countries without duplicates', () => {
  assert.equal(countries.slice(0, 42).map(({ code }) => code).join(' '), 'IN PK AE BD PH IR NP EG CN LK AF PS SY GB JO ET LB SD UG RU ZA MA ID NG IQ YE SO SA FR TR CA US KE UA DZ TN AU TH IT KR BR DE');
  assert.equal(new Set(countries.map(({ code }) => code)).size, countries.length);
  assert.ok(countries.length > 42);
  assert.equal(countries[0].callingCode, '+91');
  assert.equal(countries[2].callingCode, '+971');
  assert.ok(countries.every(({ flag }) => flag));
});

test('formats local and international numbers with the correct calling code', () => {
  assert.equal(formatPhone('AE', '050 123 4567'), '+971501234567');
  assert.equal(formatPhone('IN', '98765 43210'), '+919876543210');
  assert.equal(formatPhone('GB', '07700 900123'), '+447700900123');
  assert.equal(formatPhone('AE', '+971 50 123 4567'), '+971501234567');
  assert.doesNotMatch(formatPhone('AE', '50abc1234567'), /^\+?\d{7,15}$/);
});