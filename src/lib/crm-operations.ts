type Row={id:string;assigned_to:string|null;status:string;temperature?:string|null;next_follow_up_at:string|null;quotation_sent_at:string|null;created_at:string;last_contacted_at:string|null;estimated_value:number|null};
type Member={userId:string;displayName:string;role:string;active:boolean};
export function buildCrmOperations(rows:Row[],team:Member[],phoneUsers:string[],now=Date.now()) {
  const open=(r:Row)=>r.temperature!=='bogus'&&!['won','lost','spam'].includes(r.status);
  const overdue=(r:Row)=>open(r)&&!!r.next_follow_up_at&&Date.parse(r.next_follow_up_at)<now;
  const attention=rows.filter(open),quoted=(r:Row)=>!!r.quotation_sent_at||r.status==='quoted';
  return {asOf:new Date(now).toISOString(),total:rows.length,open:attention.length,
    overdue:rows.filter(overdue).length,unassigned:attention.filter(r=>!r.assigned_to).length,
    missingFollowUp:attention.filter(r=>!r.next_follow_up_at).length,
    quotations:rows.filter(quoted).length,quotationFollowUps:attention.filter(r=>quoted(r)&&(!r.next_follow_up_at||overdue(r))).length,
    untouched48h:attention.filter(r=>!r.last_contacted_at&&Date.parse(r.created_at)<now-2*86400000).length,
    pipelineValue:attention.reduce((n,r)=>n+Number(r.estimated_value||0),0),
    team:team.filter(m=>m.active).map(m=>{const mine=rows.filter(r=>r.assigned_to===m.userId);return {userId:m.userId,name:m.displayName,role:m.role,assigned:mine.length,open:mine.filter(open).length,overdue:mine.filter(overdue).length,won:mine.filter(r=>r.status==='won').length,missingFollowUp:mine.filter(r=>open(r)&&!r.next_follow_up_at).length,phoneAlerts:phoneUsers.includes(m.userId)};})};
}
