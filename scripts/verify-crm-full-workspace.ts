import assert from 'node:assert/strict';
import { loadCompleteCrmWorkspace } from '../src/lib/crm-workspace-loader';
import type { CrmLead, CrmWorkspace } from '../src/lib/crm-types';

const viewer = { userId: 'owner', email: 'owner@example.test', displayName: 'Owner', role: 'owner', canManageTeam: true, canViewAllLeads: true };
const fixture = Array.from({ length: 2718 }, (_, index) => ({ id: String(index), name: `Customer ${index}`, assignedTo: index < 750 ? 'anjali' : 'sonali' } as CrmLead));
const page = (leads: CrmLead[], offset = 0, size = 750): CrmWorkspace => ({
  viewer, leads: leads.slice(offset, offset + size), team: [], recentActivities: [], migrationReady: true,
  capabilities: { emailSending: false, whatsappSending: false, whatsappTemplateSending: false, whatsappTemplateName: null, phoneCalling: false },
  totalLeadCount: leads.length, leadLimit: size,
  hasMoreLeads: offset + size < leads.length, nextOffset: offset + size < leads.length ? offset + size : null,
});

async function main() {
  const requested: number[] = [], progress: number[] = [];
  const complete = await loadCompleteCrmWorkspace(async offset => { requested.push(offset); return page(fixture, offset); }, loaded => progress.push(loaded));
  assert.deepEqual(requested, [0, 750, 1500, 2250]);
  assert.deepEqual(progress, [750, 1500, 2250, 2718]);
  assert.equal(complete.leads.length, 2718);
  assert.equal(complete.leads.filter(lead => lead.name === 'Customer 2717').length, 1, 'Search can find a customer on the last API page');
  assert.equal(complete.leads.filter(lead => lead.assignedTo === 'sonali').length, 1968, 'Assignee filters include records beyond the first API page');
  assert.equal(complete.hasMoreLeads, false); assert.equal(complete.nextOffset, null);
  assert.equal(new Set(complete.leads.map(lead => lead.id)).size, 2718, 'Export dataset contains each lead exactly once');
  const refreshed = await loadCompleteCrmWorkspace(async offset => page(fixture.filter(lead => lead.id !== '900'), offset));
  assert.equal(refreshed.leads.some(lead => lead.id === '900'), false, 'Deleted/reassigned leads do not survive a refresh');
  assert.equal((await loadCompleteCrmWorkspace(async offset => page([], offset))).leads.length, 0);
  assert.equal((await loadCompleteCrmWorkspace(async offset => page(fixture.slice(0, 2), offset))).leads.length, 2);
  await assert.rejects(loadCompleteCrmWorkspace(async offset => { if (offset) throw new Error('Network unavailable'); return page(fixture); }), /Network unavailable/);
  await assert.rejects(loadCompleteCrmWorkspace(async offset => ({ ...page(fixture, offset), nextOffset: 0 })), /complete lead list/);
  await assert.rejects(loadCompleteCrmWorkspace(async offset => ({ ...page(fixture, offset), leads: offset ? [] : page(fixture).leads })), /complete lead list/);
  await assert.rejects(loadCompleteCrmWorkspace(async offset => ({ ...page(fixture, offset), viewer: offset ? { ...viewer, userId: 'other' } : viewer })), /access changed/);
  await assert.rejects(loadCompleteCrmWorkspace(async offset => ({ ...page(fixture, offset), viewer: offset ? { ...viewer, canViewAllLeads: false } : viewer })), /access changed/);
  let attempts = 0;
  const stableAfterInsert = await loadCompleteCrmWorkspace(async offset => {
    if (offset === 0) attempts++;
    return page(attempts === 1 && offset === 0 ? fixture.slice(0, -1) : fixture, offset);
  });
  assert.equal(attempts, 2); assert.equal(stableAfterInsert.leads.length, 2718, 'A concurrent insert restarts the load once');
  await assert.rejects(loadCompleteCrmWorkspace(async offset => offset ? page(fixture, 0) : page(fixture)), /complete lead list/);
  await assert.rejects(loadCompleteCrmWorkspace(async offset => ({ ...page(fixture, offset), leads: page(fixture).leads })), /changed while loading/);
  const staffLeads = fixture.slice(0, 800);
  const staff = { ...viewer, userId: 'staff', role: 'staff', canManageTeam: false, canViewAllLeads: false };
  assert.equal((await loadCompleteCrmWorkspace(async offset => ({ ...page(staffLeads, offset), viewer: staff }))).leads.length, 800);
  console.log('Full CRM workspace checks passed: all 2,718 leads, older search/assignee matches, export completeness, refresh removal, empty/small lists, failure handling, changing datasets and account scope.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
