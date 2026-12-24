import { NextRequest, NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/admin-auth';
import { getSupabaseAdmin } from '@/lib/supabase';
import { CRM_PRIVATE_HEADERS, crmErrorResponse, crmUnauthorizedResponse } from '@/lib/crm-http';
import { listCrmTeam } from '@/lib/crm';
import { FOLLOW_UP_TIME_ZONE, followUpDayBounds, type StartupFollowUp } from '@/lib/follow-up-reminders';
import type { CrmViewer } from '@/lib/crm-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type StartupRow = {
  id: string;
  name: string;
  company: string | null;
  machine_interest: string | null;
  assigned_to: string | null;
  next_follow_up_at: string;
};

async function startupFollowUps(viewer: CrmViewer, now: Date) {
  const db = getSupabaseAdmin();
  const end = new Date(followUpDayBounds(now.getTime()).end).toISOString();
  const fields = 'id,name,company,machine_interest,assigned_to,next_follow_up_at';
  const pageSize = 500;
  // A lead can be closed/reassigned while paging. Publish a complete list or
  // retry once; never silently hide the older part of a large overdue queue.
  for (let attempt = 0; attempt < 2; attempt++) {
    const rows = new Map<string, StartupRow>();
    let expected: number | null = null;
    let offset = 0;
    for (;;) {
      let query = db.from('leads').select(fields, { count: 'exact' })
        .or('temperature.is.null,temperature.neq.bogus')
        .not('status', 'in', '(won,lost,spam)')
        .lt('next_follow_up_at', end)
        .order('next_follow_up_at', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1)
        .abortSignal(AbortSignal.timeout(15_000));
      if (!viewer.canViewAllLeads) query = query.eq('assigned_to', viewer.userId);
      const { data, error, count } = await query;
      if (error) throw error;
      if (count === null || count < 0 || !data) throw new Error('Follow-up queue unavailable.');
      if (expected !== null && expected !== count) break;
      expected = count;
      for (const row of data as StartupRow[]) rows.set(row.id, row);
      offset += data.length;
      if (offset >= expected) {
        if (rows.size !== expected) break;
        const team = await listCrmTeam(viewer);
        const names = new Map(team.map(member => [member.userId, member.displayName]));
        const leads: StartupFollowUp[] = Array.from(rows.values()).map(row => ({
          id: row.id, name: row.name, company: row.company || '',
          machineInterest: row.machine_interest || '', dueAt: row.next_follow_up_at,
          assignedTo: row.assigned_to || '',
          assigneeName: row.assigned_to ? names.get(row.assigned_to) || 'Team member' : 'Unassigned',
        }));
        return { userId: viewer.userId, asOf: now.toISOString(), canViewAllLeads: viewer.canViewAllLeads,
          timeZone: FOLLOW_UP_TIME_ZONE, leads, total: leads.length };
      }
      if (!data.length) break;
    }
  }
  throw new Error('Follow-up queue changed while loading. Please refresh.');
}

export async function GET(req: NextRequest) {
  const viewer = await getAdminRequestContext(req);
  if (!viewer) return crmUnauthorizedResponse();
  try {
    if (req.nextUrl.searchParams.get('mode') === 'startup') {
      return NextResponse.json(await startupFollowUps(viewer, new Date()), { headers: CRM_PRIVATE_HEADERS });
    }
    const db = getSupabaseAdmin(), now = new Date(), since = new Date(now.getTime() - 86_400_000).toISOString();
    const fields = 'id,name,company,machine_interest,next_follow_up_at';
    const own = () => db.from('leads').select(fields).eq('assigned_to', viewer.userId).or('temperature.is.null,temperature.neq.bogus').not('status', 'in', '(won,lost,spam)');
    const reminders = await own().gte('next_follow_up_at', since).lte('next_follow_up_at', now.toISOString()).order('next_follow_up_at').limit(100);
    if (reminders.error) throw reminders.error;
    const map = (row: {id:string;name:string;company:string|null;machine_interest:string|null;next_follow_up_at:string|null}) => ({id:row.id,name:row.name,company:row.company||'',machineInterest:row.machine_interest||'',dueAt:row.next_follow_up_at});
    if (req.nextUrl.searchParams.get('mode') === 'alarms') return NextResponse.json({userId:viewer.userId,asOf:now.toISOString(),reminders:(reminders.data||[]).map(map)}, {headers:CRM_PRIVATE_HEADERS});
    const [overdue,upcoming,missing] = await Promise.all([
      own().lt('next_follow_up_at', now.toISOString()).order('next_follow_up_at').limit(100),
      own().gte('next_follow_up_at', now.toISOString()).lte('next_follow_up_at',new Date(now.getTime()+7*86_400_000).toISOString()).order('next_follow_up_at').limit(100),
      db.from('leads').select('id,name,company,machine_interest').eq('assigned_to',viewer.userId).or('temperature.is.null,temperature.neq.bogus').not('status','in','(won,lost,spam)').is('next_follow_up_at',null).order('created_at',{ascending:false}).limit(50),
    ]);
    if(overdue.error||upcoming.error||missing.error)throw new Error('Follow-up queue unavailable');
    return NextResponse.json({userId:viewer.userId,asOf:now.toISOString(),reminders:(reminders.data||[]).map(map),overdue:(overdue.data||[]).map(map),upcoming:(upcoming.data||[]).map(map),missing:(missing.data||[]).map(row=>({...map({...row,next_follow_up_at:null}),dueAt:null})),limits:{overdue:100,upcoming:100,missing:50}}, {headers:CRM_PRIVATE_HEADERS});
  } catch(error) { return crmErrorResponse(error); }
}
