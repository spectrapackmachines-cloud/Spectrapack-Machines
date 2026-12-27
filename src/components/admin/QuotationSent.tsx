'use client';
import { useState } from 'react';
import toast from 'react-hot-toast';
import type { CrmLead } from '@/lib/crm-types';
import { hasQuotation } from '@/lib/crm-followups';
import styles from './LeadOverview.module.css';
export default function QuotationSent({lead,onUpdate}:{lead:CrmLead;onUpdate:(lead:CrmLead)=>void}) {
  const [busy,setBusy]=useState(false);
  return <section className={styles.share} aria-label="Quotation status"><strong>Quotation</strong>{hasQuotation(lead)?<p>Quotation sent{lead.quotationSentAt ? ` · ${new Date(lead.quotationSentAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})} IST` : ''}. Available in Quotations sent.</p>:<><p>After sending the quotation by email or WhatsApp, record it here.</p><button className={styles.action} disabled={busy} onClick={async()=>{setBusy(true);try{const response=await fetch(`/api/crm/leads/${lead.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({quotationSent:true})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not record quotation.');onUpdate(data.lead);toast.success('Quotation marked as sent');}catch(error){toast.error(error instanceof Error?error.message:'Please retry.');}finally{setBusy(false);}}}>{busy?'Saving…':'Mark quotation sent'}</button></>}</section>;
}
