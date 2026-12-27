import { isCrmOwnerRole, isCrmAccessRole } from './crm-types';
export function canReceiveLeadPush(viewer:{userId:string;role:string;active:boolean}, job:{kind:string;assignee_id:string|null}, lead:{assigned_to:string|null;temperature?:string|null}) {
  if (!viewer.active || !isCrmAccessRole(viewer.role)) return false;
  if (job.kind === 'release') return true;
  if (lead.temperature === 'bogus' && !isCrmOwnerRole(viewer.role)) return false;
  if (job.kind === 'new' && isCrmOwnerRole(viewer.role)) return true;
  return lead.assigned_to === viewer.userId && job.assignee_id === viewer.userId;
}
