const { test } = require('node:test');
const assert = require('node:assert/strict');
const { snapshotOf, diffNotifications, fetchWorkspace } = require('../notifications.cjs');
const { trustedUrl, externalUrl, safeFilename } = require('../policy.cjs');
const now = Date.parse('2026-12-01T10:00:00Z');
const lead = (id, extra = {}) => ({ id, name: 'PRIVATE CUSTOMER', phone: 'PRIVATE PHONE', assignedTo: 'staff', createdAt: new Date(now - 10000).toISOString(), nextFollowUpAt: null, status: 'new', ...extra });
const snapshot = (leads, userId = 'staff') => snapshotOf({ viewer: { userId }, leads });

test('baseline and account switches do not announce historical leads', () => {
  assert.deepEqual(diffNotifications(null, snapshot([lead('a')]), now).events, []);
  assert.deepEqual(diffNotifications(snapshot([]), snapshot([lead('a')], 'other'), now).events, []);
});
test('new arrivals and old leads newly assigned to staff generate alerts', () => {
  const oldLead = lead('old', { createdAt: new Date(now - 2 * 86400000).toISOString() });
  const events = diffNotifications(snapshot([]), snapshot([lead('new'), oldLead]), now).events;
  assert.equal(events.length, 2);
  assert.match(events[1].title, /assigned/);
  assert.equal(diffNotifications(snapshot([lead('a', { assignedTo: 'other' })]), snapshot([lead('a')]), now).events.length, 1);
});
test('removals, ordinary edits and completed leads never create alerts', () => {
  assert.equal(diffNotifications(snapshot([lead('a')]), snapshot([]), now).events.length, 0);
  assert.equal(diffNotifications(snapshot([lead('a')]), snapshot([lead('a', { name: 'changed' })]), now).events.length, 0);
  const closed = snapshot([lead('a', { status: 'won', nextFollowUpAt: new Date(now - 1000).toISOString() })]);
  assert.equal(diffNotifications(closed, closed, now).events.length, 0);
});
test('follow-up alerts fire once and reset when rescheduled', () => {
  const due = snapshot([lead('a', { nextFollowUpAt: new Date(now - 1000).toISOString() })]);
  const first = diffNotifications(due, due, now);
  assert.equal(first.events.length, 1);
  assert.equal(diffNotifications(due, due, now, first.reminded).events.length, 0);
  const moved = snapshot([lead('a', { nextFollowUpAt: new Date(now + 1000).toISOString() })]);
  assert.equal(diffNotifications(due, moved, now + 2000, first.reminded).events.length, 1);
});
test('notification metadata contains no contact details', () => {
  assert.doesNotMatch(JSON.stringify(snapshot([lead('a')])), /PRIVATE/);
});
test('all CRM pages are fetched and identity is rechecked after the scan', async () => {
  const paths = [];
  const data = await fetchWorkspace(async path => {
    paths.push(path);
    if (path.includes('/session')) return { user: { id: 'staff' } };
    return { viewer: { userId: 'staff' }, leads: [lead(path)], hasMoreLeads: path.endsWith('=0'), nextOffset: 750 };
  });
  assert.equal(data.leads.length, 2);
  assert.deepEqual(paths, ['/api/auth/session', '/api/crm?offset=0', '/api/crm?offset=750', '/api/auth/session']);
});
test('revocation, account changes and non-advancing pagination abort notifications', async () => {
  assert.equal(await fetchWorkspace(async () => ({})), null);
  await assert.rejects(fetchWorkspace(async path => path.includes('/session') ? { user: { id: 'staff' } } : { viewer: { userId: 'other' }, leads: [] }), /session changed/);
  await assert.rejects(fetchWorkspace(async path => path.includes('/session') ? { user: { id: 'staff' } } : { viewer: { userId: 'staff' }, leads: [], hasMoreLeads: true, nextOffset: 0 }), /pagination/);
});
test('navigation is restricted to the exact HTTPS origin and safe OS handlers', () => {
  assert.equal(trustedUrl('https://spectrapackmachines.com/admin'), true);
  for (const url of ['http://spectrapackmachines.com/admin', 'https://spectrapackmachines.com.evil.test', 'https://evil.test@spectrapackmachines.com', 'file:///C:/Windows', 'javascript:alert(1)', 'https://spectrapackmachines.com:444']) assert.equal(trustedUrl(url), false, url);
  for (const url of ['https://wa.me/911234567890', 'mailto:sales@example.com', 'tel:+911234567890', 'whatsapp://send?phone=911234567890']) assert.equal(externalUrl(url), true, url);
  for (const url of ['file:///C:/Windows', 'javascript:alert(1)', 'ms-settings:windowsupdate', 'https://user:secret@example.com', 'tel:123\n456']) assert.equal(externalUrl(url), false, url);
  assert.equal(safeFilename('../../leads.csv'), 'leads.csv');
  assert.equal(safeFilename('CON.exe'), 'CRM-CON.exe');
});
