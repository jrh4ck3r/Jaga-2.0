const assert = require('node:assert/strict');
const { parseRouteIntent } = require('../src/lib/routeIntent.ts');

const cases = [
  ['/s/JGA-%2F%ZZ', undefined, { kind: 'physical', identifier: 'JGA-%2F%ZZ' }],
  ['/s/JGA-ABCD?p=other&pin=old#type=recovery', undefined, { kind: 'physical', identifier: 'JGA-ABCD' }],
  ['/p/A%2FB?sid=JGA-X&ts=17&sig=x%2By&p=old#type=recovery', undefined, { kind: 'emergency', profileId: 'A%2FB' }],
  ['/nested/p/%ZZ/terms', undefined, { kind: 'emergency', profileId: '%ZZ' }],
  ['/p/?p=A%2FB&p=ignored', undefined, { kind: 'emergency', profileId: 'A/B' }],
  ['/p/', 'initial', { kind: 'emergency', profileId: '' }],
  ['/p/A', 'history', { kind: 'unknown' }],
  ['/field-collection/ORG%2F1/terms', undefined, { kind: 'field-collect', orgId: 'ORG%2F1' }],
  ['/field-collect', 'history', { kind: 'field-collect', orgId: '' }],
  ['/privacy/terms#type=recovery', undefined, { kind: 'privacy' }],
  ['/x?pin=ABC#some-type=recovery-extra', undefined, { kind: 'reset-password' }],
  ['/reset-password', 'history', { kind: 'reset-password' }],
  ['/#type=recovery', 'history', { kind: 'root' }],
  ['/?pin=', 'initial', { kind: 'activate', pin: '', unactivated: false }],
  ['/?pin=', undefined, { kind: 'root' }],
  ['/?pin=Ab%2Bc+X&pin=ignored&unactivated=true', undefined, { kind: 'activate', pin: 'Ab+c X', unactivated: true }],
  ['/activate?pin=A&unactivated=true', 'history', { kind: 'activate', pin: null, unactivated: false }],
  ['/shop/activate', 'history', { kind: 'shop' }],
  ['/shop/activate', undefined, { kind: 'activate', pin: null, unactivated: false }],
  ['/shop/admin/master', undefined, { kind: 'shop' }],
  ['/shop/admin/master', 'history', { kind: 'admin', page: 'admin-master' }],
  ['/admin/users/admin/organizations/ORG/review', undefined, { kind: 'admin', page: 'admin-users' }],
  ['/admin/users/admin/organizations/ORG/review', 'history', { kind: 'admin', page: 'admin-review', orgId: 'ORG' }],
  ['/admin/organizations/A%2FZ/review', undefined, { kind: 'admin', page: 'admin-review', orgId: 'A%2FZ' }],
  ['/admin/organizations/review', undefined, { kind: 'admin', page: 'admin-review', orgId: 'review' }],
  ['/admin/master?pin=123', 'history', { kind: 'admin', page: 'admin-master' }],
  ['/admin/new-section', undefined, { kind: 'admin', page: 'admin-dashboard' }],
  ['/workforce', undefined, { kind: 'workforce', orgId: null }],
  ['/workforce/ORG-1', undefined, { kind: 'workforce', orgId: 'ORG-1' }],
  ...['/personal', '/login', '/register', '/other'].map(input => [input, undefined, { kind: 'unknown' }]),
];

for (const [input, phase, expected] of cases) {
  const url = new URL(input, 'https://example.invalid');
  const href = url.href;
  assert.deepEqual(parseRouteIntent(url, phase), expected, input + ' ' + phase);
  assert.deepEqual(parseRouteIntent(url, phase), expected, 'deterministic ' + input);
  assert.equal(url.href, href, 'parser preserves URL ' + input);
}
assert.deepEqual(parseRouteIntent(new URL('https://example.invalid/?unactivated=true'), 'after-session', 'OLD'),
  { kind: 'activate', pin: 'OLD', unactivated: true });
assert.deepEqual(parseRouteIntent(new URL('https://example.invalid/?pin=NEW'), 'after-session', null), { kind: 'root' });
console.log('Route intent: ' + (cases.length + 2) + ' cases passed');
