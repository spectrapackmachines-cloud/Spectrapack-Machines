import type { CrmLead } from './crm-types';

type LeadOrigin = Pick<CrmLead, 'source'> & Partial<Pick<CrmLead, 'origin' | 'createdBy'>>;

/** Automated ad imports also use origin=import; they are still incoming enquiries. */
export function isStaffFedLead(lead: LeadOrigin): boolean {
  return lead.source.startsWith('staff-') || lead.origin === 'manual' ||
    (lead.origin === 'import' && Boolean(lead.createdBy));
}

export function isNewIncomingLead(lead: LeadOrigin & Pick<CrmLead, 'status'>): boolean {
  return lead.status === 'new' && !isStaffFedLead(lead);
}
