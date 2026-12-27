import { NextRequest, NextResponse } from 'next/server';
import { secureEqual } from '@/lib/provider-webhooks';
import { CRM_PRIVATE_HEADERS } from '@/lib/crm-http';
import { dispatchLeadNotifications } from '@/lib/lead-notifications';
import { dispatchCrmPush } from '@/lib/crm-push';
import { getSupabaseAdmin } from '@/lib/supabase';
import {currentCrmRelease} from '@/lib/crm-release';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function GET(req: NextRequest) {
    const secret = process.env.CRON_SECRET || '';
    if (!secret || !secureEqual(req.headers.get('authorization') || '', `Bearer ${secret}`))
        return new NextResponse('Unauthorized', { status: 401, headers: CRM_PRIVATE_HEADERS });
    try {
        const deadline=Date.now()+42000;
        const releaseResult=process.env.VERCEL_ENV==='production'?await getSupabaseAdmin().rpc('enqueue_crm_release',{p_release_id:currentCrmRelease().id}):{error:null};
        const {error}=await getSupabaseAdmin().rpc('enqueue_crm_followups');
        // A reminder setup failure must not stop existing lead email delivery.
        if(error) console.error('Follow-up queue unavailable; check CRM migrations.');
        const push=await dispatchCrmPush(undefined,Date.now()+20000);
        const email=await dispatchLeadNotifications(undefined, { limit: 10, deadlineAt: deadline });
        return NextResponse.json({...email,push,followUpQueueReady:!error,releaseQueueReady:!releaseResult.error}, { status:error || releaseResult.error || push.failed ? 503 : 200, headers: CRM_PRIVATE_HEADERS });
    }
    catch {
        return NextResponse.json({ error: 'Notification worker unavailable; queue retained.' }, { status: 503, headers: CRM_PRIVATE_HEADERS });
    }
}
export const POST = GET;
