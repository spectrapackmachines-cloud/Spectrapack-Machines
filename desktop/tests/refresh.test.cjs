const assert = require('node:assert/strict');
const { test } = require('node:test');
const { prepareCrmSession } = require('../refresh.cjs');
const { HOME, ORIGIN } = require('../policy.cjs');

test('an app upgrade clears web cache once and preserves login/settings', async () => {
  const calls = [];
  const session = { clearCache: async () => calls.push('cache'), clearStorageData: async () => { throw Error('Login data must not be cleared'); } };
  const settings = { deviceId: 'existing-device', alerts: false, webCodeVersion: '1.3.0' };
  assert.equal(await prepareCrmSession(session, settings, '1.4.0', () => calls.push('persist')), true);
  assert.deepEqual(calls, ['cache', 'persist']);
  assert.deepEqual(settings, { deviceId: 'existing-device', alerts: false, webCodeVersion: '1.4.0' });
  assert.equal(await prepareCrmSession(session, settings, '1.4.0', () => calls.push('persist')), false);
  assert.deepEqual(calls, ['cache', 'persist']);
  assert.equal(HOME, ORIGIN + '/admin/leads', 'The updated Windows app opens the calling workspace');
});

test('an unavailable cache retries on the next launch without losing the previous version', async () => {
  const settings = { webCodeVersion: '1.3.0' };
  let persist = 0;
  assert.equal(await prepareCrmSession({ clearCache: async () => { throw Error('Cache busy'); } }, settings, '1.4.0', () => persist++), false);
  assert.equal(settings.webCodeVersion, '1.3.0');
  assert.equal(persist, 0);
  assert.equal(await prepareCrmSession({ clearCache: async () => {} }, settings, '1.4.0', () => persist++), true);
  assert.equal(persist, 1);
});
