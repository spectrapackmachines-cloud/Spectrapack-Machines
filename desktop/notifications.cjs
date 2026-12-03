// Keep only lead IDs, assignment IDs and reminder timestamps; never persist customer details.
function snapshotOf(workspace) {
  return {
    userId: workspace.viewer.userId,
    leads: Object.fromEntries(workspace.leads.map(lead => [lead.id, {
      assignedTo: lead.assignedTo,
      createdAt: lead.createdAt,
      followUp: lead.nextFollowUpAt,
      status: lead.status,
    }])),
  };
}

function diffNotifications(previous, current, now = Date.now(), reminded = {}) {
  if (!previous || previous.userId !== current.userId) return { events: [], reminded: {} };
  const events = [];
  const nextReminded = {};
  for (const [id, lead] of Object.entries(current.leads)) {
    const before = previous.leads[id];
    if (!before && Date.parse(lead.createdAt) >= now - 86400000) {
      events.push({ id: `new:${id}`, leadId: id, title: 'New Spectra CRM lead' });
    } else if ((!before || before.assignedTo !== lead.assignedTo) && lead.assignedTo === current.userId) {
      events.push({ id: `assigned:${id}`, leadId: id, title: 'A lead was assigned to you' });
    }
    const due = Date.parse(lead.followUp);
    if (!['won', 'lost', 'spam'].includes(lead.status) && Number.isFinite(due)) {
      if (reminded[id] === lead.followUp) nextReminded[id] = lead.followUp;
      else if (due <= now && due >= now - 86400000) {
        events.push({ id: `due:${id}:${lead.followUp}`, leadId: id, title: 'Lead follow-up is due' });
        nextReminded[id] = lead.followUp;
      }
    }
  }
  return { events, reminded: nextReminded };
}

// Fetch every page: follow-up ordering means new leads need not be on page one.
async function fetchWorkspace(fetchJson) {
  const session = await fetchJson('/api/auth/session');
  if (!session?.user?.id) return null;
  const leads = [];
  let offset = 0;
  let viewer;
  while (true) {
    const page = await fetchJson(`/api/crm?offset=${offset}`);
    if (!page?.viewer?.userId || page.viewer.userId !== session.user.id || !Array.isArray(page.leads)) {
      throw new Error('CRM session changed.');
    }
    viewer = page.viewer;
    leads.push(...page.leads);
    if (!page.hasMoreLeads) break;
    if (!Number.isSafeInteger(page.nextOffset) || page.nextOffset <= offset) throw new Error('Invalid CRM pagination.');
    offset = page.nextOffset;
  }
  const latest = await fetchJson('/api/auth/session');
  if (latest?.user?.id !== viewer.userId) throw new Error('CRM session changed.');
  return { viewer, leads };
}

module.exports = { snapshotOf, diffNotifications, fetchWorkspace };
