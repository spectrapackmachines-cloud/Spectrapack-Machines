import type { CrmLead, CrmViewer } from './crm-types';
import { CRM_MANUAL_SOURCE_LABELS } from './crm-types';
import { LEAD_STATUS_LABELS } from './lead-status';
import { isStaffFedLead } from './crm-lead-origin';
import { normalizeLeadAttribution } from './lead-attribution';

export const CRM_TIMEZONE = 'Asia/Kolkata';
export const CRM_SOURCE_LABELS: Record<string, string> = {
  'meta-ads': 'Meta Ads', 'google-ads': 'Google Ads', 'google-organic': 'Google organic',
  'organic-search': 'Organic search', 'microsoft-ads': 'Microsoft Ads',
  'chatgpt-ads': 'ChatGPT Ads', 'chatgpt-referral': 'ChatGPT (organic)',
  'paid-search': 'Other paid ads', 'ai-referral': 'AI referral', referral: 'Referral',
  campaign: 'Other campaign', direct: 'Direct / unknown', whatsapp: 'WhatsApp',
  ...CRM_MANUAL_SOURCE_LABELS,
};
type CrmSourceLead = Pick<CrmLead, 'source'> & { attribution?: Partial<CrmLead['attribution']> };
type LeadSummary = CrmSourceLead & Pick<CrmLead, 'message'|'machineInterest'|'createdAt'> & Partial<Pick<CrmLead, 'origin'|'createdBy'>>;

export function crmSource(lead: CrmSourceLead) {
  if (['meta-lead-ad', 'meta-click-to-whatsapp'].includes(lead.source)) return 'meta-ads';
  if (lead.source === 'google-ads-lead-form') return 'google-ads';
  if (lead.source === 'whatsapp-inbound') return 'whatsapp';
  if (lead.source in CRM_MANUAL_SOURCE_LABELS) return lead.source;
  const channel = lead.attribution?.channel || 'direct';
  // Older clients/rows may retain the former generic channel. Reclassify the
  // stored current touch without treating a first-touch ad as a later referral.
  if (lead.attribution && ['ai-referral', 'paid-search', 'campaign', 'referral'].includes(channel)) {
    const currentChannel = normalizeLeadAttribution(lead.attribution).channel;
    if (currentChannel === 'chatgpt-ads' || currentChannel === 'chatgpt-referral') return currentChannel;
  }
  return channel;
}
export const crmSourceLabel = (lead: Parameters<typeof crmSource>[0]) => CRM_SOURCE_LABELS[crmSource(lead)] || 'Other';

// Imported records can arrive later than the original form submission.
export function crmArrival(lead: Pick<CrmLead, 'source'|'message'|'createdAt'>) {
  if (lead.source === 'meta-lead-ad') {
    const submitted = lead.message.match(/\bsubmitted\s+(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2}))/i)?.[1];
    if (submitted && Number.isFinite(Date.parse(submitted))) return new Date(submitted).toISOString();
  }
  return lead.createdAt;
}
export function crmDateKey(value: string | Date) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: CRM_TIMEZONE, year:'numeric',month:'2-digit',day:'2-digit' }).format(date);
}
export function crmArrivalLabel(lead: Parameters<typeof crmArrival>[0]) {
  const value = crmArrival(lead);
  return Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('en-IN', { timeZone: CRM_TIMEZONE, dateStyle:'medium', timeStyle:'short' }).format(new Date(value)) + ' IST' : 'Date unavailable';
}
export const CRM_PERIODS = { all:'All dates', today:'Today', yesterday:'Yesterday', week:'This week', lastWeek:'Last week', month:'This month', custom:'Date range' } as const;
export type CrmPeriod = keyof typeof CRM_PERIODS;
export type CrmDateFilter = { period: CrmPeriod; from: string; to: string };
export function crmDateRange(filter: CrmDateFilter, now = new Date()) {
  const today = crmDateKey(now);
  const day = new Date(`${today}T00:00:00Z`);
  const shift = (days: number) => new Date(day.getTime() + days * 86400000).toISOString().slice(0,10);
  const monday = (day.getUTCDay() + 6) % 7;
  switch (filter.period) {
    case 'today': return { from:today, to:today };
    case 'yesterday': return { from:shift(-1), to:shift(-1) };
    case 'week': return { from:shift(-monday), to:today };
    case 'lastWeek': return { from:shift(-monday - 7), to:shift(-monday - 1) };
    case 'month': return { from:today.slice(0,7) + '-01', to:today };
    case 'custom': return { from:filter.from, to:filter.to };
    default: return { from:'', to:'' };
  }
}
export function crmMatchesDate(lead: Parameters<typeof crmArrival>[0], filter: CrmDateFilter, now = new Date()) {
  const range = crmDateRange(filter, now), key = crmDateKey(crmArrival(lead));
  return (!range.from || key >= range.from) && (!range.to || key <= range.to);
}

function submittedFields(lead: Pick<CrmLead, 'message'>) {
  return lead.message.split(/\r?\n/).flatMap(line => {
    const split = line.indexOf(':');
    return split > 0 ? [{ key:line.slice(0,split).toLowerCase().replace(/[_?]+/g,' ').trim(), value:line.slice(split+1).trim() }] : [];
  });
}
export function crmInterest(lead: Pick<CrmLead, 'message'>) {
  const answer = submittedFields(lead).find(field => /interest|ready to (?:buy|purchase)|purchase intent/.test(field.key) && !/machine|product/.test(field.key))?.value;
  if (!answer) return '';
  const value = answer.toLowerCase().replace(/[_-]+/g,' ').trim();
  if (/^(?:very|highly|extremely) interested(?:\b|$)/.test(value)) return 'Very interested';
  if (/^(?:not interested|just (?:browsing|exploring))/.test(value)) return 'Exploring';
  if (/^(?:interested|somewhat interested)/.test(value)) return 'Interested';
  return answer.slice(0,100);
}
export function crmRequirement(lead: Pick<CrmLead, 'machineInterest'|'message'>) {
  if (lead.machineInterest.trim()) return lead.machineInterest.trim();
  const answer = submittedFields(lead).find(field => /requirement|which.*machine|machine.*(?:need|type)|product.*(?:need|type)|looking for/.test(field.key) && !/interest level/.test(field.key))?.value;
  return answer || 'Requirement not specified';
}

export type CrmInsights = { today:number; week:number; veryInterested:number; total:number; staffFed:number; sources:Array<{ source:string; label:string; today:number; week:number; total:number }> };
export function buildCrmInsights(leads: LeadSummary[], now = new Date()): CrmInsights {
  const today = { period:'today' as const, from:'',to:'' }, week = { ...today,period:'week' as const };
  const sources = new Map<string, CrmInsights['sources'][number]>();
  let todayCount = 0, weekCount = 0, veryInterested = 0;
  for (const lead of leads) {
    const source = crmSource(lead), entry = sources.get(source) || { source,label:crmSourceLabel(lead),today:0,week:0,total:0 };
    entry.total++;
    if (crmMatchesDate(lead,today,now)) { entry.today++; todayCount++; }
    if (crmMatchesDate(lead,week,now)) { entry.week++; weekCount++; }
    if (crmInterest(lead) === 'Very interested') veryInterested++;
    sources.set(source,entry);
  }
  return { today:todayCount,week:weekCount,veryInterested,total:leads.length,staffFed:leads.filter(isStaffFedLead).length,sources:Array.from(sources.values()).sort((a,b)=>b.week-a.week || b.total-a.total) };
}

export const canShareCrmLead = (viewer: Pick<CrmViewer,'canManageTeam'|'role'>) => viewer.canManageTeam && ['owner','admin','superadmin'].includes(viewer.role.toLowerCase());
export function crmLeadShareText(lead: CrmLead) {
  return [
    '*SPECTRA PACK MACHINES | Lead details*',
    `Name: ${lead.name}`, `Company: ${lead.company || 'Not provided'}`, `Phone: ${lead.phone || 'Not provided'}`,
    `Email: ${lead.email || 'Not provided'}`, `Source: ${crmSourceLabel(lead)}`, `Received: ${crmArrivalLabel(lead)}`,
    `Requirement: ${crmRequirement(lead)}`, `Interest: ${crmInterest(lead) || 'Not specified by customer'}`,
    `Assigned to: ${lead.assigneeName || 'Unassigned'}`, `Stage: ${LEAD_STATUS_LABELS[lead.status]}`, `Priority: ${lead.priority}`,
    `Value: ${lead.estimatedValue == null ? 'Not set' : 'INR ' + lead.estimatedValue}`,
    `Next follow-up: ${lead.nextFollowUpAt ? new Intl.DateTimeFormat('en-IN',{timeZone:CRM_TIMEZONE,dateStyle:'medium',timeStyle:'short'}).format(new Date(lead.nextFollowUpAt)) + ' IST' : 'Not scheduled'}`,
    `Customer message / submitted details:\n${lead.message || 'Not provided'}`,
    ...(lead.attribution?.utmCampaign ? [`Campaign: ${lead.attribution.utmCampaign}`] : []),
    `CRM reference: ${lead.id}`,
  ].join('\n');
}
