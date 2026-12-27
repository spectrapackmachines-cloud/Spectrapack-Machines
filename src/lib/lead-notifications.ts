import 'server-only';
import { getSupabaseAdmin } from './supabase';
import { isEmailConfigured } from './email';
import { sendLeadOwnerNotificationEmail } from './notifications';
import { dispatchCrmPush } from './crm-push';
import { shouldEmailLeadNotification } from './lead-notification-source';

/** CRM push covers all leads; owner emails are limited to incoming Google/direct leads. */
export async function dispatchLeadNotifications(leadId?: string, options: {limit?:number;deadlineAt?:number}={}) {
  const phone = await dispatchCrmPush(leadId,Math.min(options.deadlineAt || Infinity,Date.now()+15000));
  const result = { sent: 0, failed: 0, phone };
  if (!isEmailConfigured()) return result;
  const db = getSupabaseAdmin();
  const limit=leadId?1:Math.min(options.limit || 10,10);
  for(let index=0;index<limit;index++) {
    if(options.deadlineAt && Date.now()>options.deadlineAt-25000)break;
    const {data,error}=await db.rpc('claim_crm_lead_notifications',{p_lead_id:leadId || null,p_limit:1}).abortSignal(AbortSignal.timeout(5000));
    if(error){console.error('CRM notification queue unavailable; lead remains stored.');result.failed++;break;}
    const job=data?.[0];if(!job)break;
    try {
      const { data: lead, error: leadError } = await db.from('leads').select('*').eq('id', job.lead_id).single();
      if (leadError || !lead) throw new Error('Lead unavailable');
      if (!shouldEmailLeadNotification(lead)) {
        const { error: suppressError } = await db.from('crm_lead_email_notifications')
          // Keep the existing queue schema compatible with the live database.
          // An infinite lock cancels this alert without recording it as delivered.
          .update({ status: 'pending', locked_until: 'infinity', claim_token: null,
            last_error: 'Owner email notifications disabled for this lead source.' })
          .eq('lead_id', job.lead_id).eq('claim_token', job.claim_token).eq('status', 'processing');
        if (suppressError) throw new Error('Email suppression acknowledgement unavailable');
        continue;
      }
      const delivery = await sendLeadOwnerNotificationEmail({
        name: lead.name, email: lead.email || '', phone: lead.phone || '',
        company: lead.company || '', machineInterest: lead.machine_interest || '',
        message: lead.message || '', source: lead.source || '', leadId: lead.id,
        attribution: lead,
      });
      if (!delivery.sent) throw new Error('Email not configured');
      const { error: ackError } = await db.from('crm_lead_email_notifications')
        .update({ status: 'sent', sent_at: new Date().toISOString(), locked_until: null, last_error: null })
        .eq('lead_id', job.lead_id).eq('claim_token', job.claim_token).eq('status', 'processing');
      if (ackError) throw new Error('Delivery acknowledgement unavailable');
      result.sent++;
    } catch {
      result.failed++;
      // Do not log contact details, SMTP credentials, or upstream response bodies.
      console.error('CRM admin notification delivery failed; queued for retry.');
      await db.from('crm_lead_email_notifications').update({
        status: 'pending', last_error: 'Email delivery failed; check SMTP configuration and delivery logs.',
        locked_until: new Date(Date.now() + Math.min(60, 2 ** Math.min(job.attempts, 6)) * 60000).toISOString(),
      }).eq('lead_id', job.lead_id).eq('claim_token', job.claim_token).eq('status', 'processing');
    }
  }
  return result;
}
