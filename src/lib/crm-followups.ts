export const hasQuotation = (lead:{status:string;quotationSentAt?:string|null}) => Boolean(lead.quotationSentAt) || lead.status === 'quoted';
export function validFollowUpPush(job:{kind:string;follow_up_at?:string|null},lead:{next_follow_up_at?:string|null;status?:string|null;temperature?:string|null},now=Date.now()) {
  if(job.kind!=='follow_up') return true;
  const due=Date.parse(job.follow_up_at || '');
  return lead.temperature !== 'bogus' && !['won','lost','spam'].includes(lead.status || '') && Date.parse(lead.next_follow_up_at || '')===due && Number.isFinite(due) && due<=now && due>=now-86400000;
}
