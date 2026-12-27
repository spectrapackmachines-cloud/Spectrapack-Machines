'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import type { CrmLead } from '@/lib/crm-types';
import styles from './DeleteLead.module.css';

export default function DeleteLead({lead, onDeleted}: {lead: CrmLead; onDeleted: () => void}) {
  const [open,setOpen] = useState(false), [confirmation,setConfirmation] = useState('');
  const [busy,setBusy] = useState(false), [error,setError] = useState(''), [pinRequired,setPinRequired] = useState(false), [pin,setPin] = useState('');
  return <section className={styles.danger} aria-label="Developer lead deletion">
    {!open ? <button className={styles.trigger} type="button" onClick={() => setOpen(true)}><Trash2 size={17}/>Permanently delete lead</button> : <form onSubmit={async event => {
      event.preventDefault(); if (busy || confirmation !== lead.name) return;
      setBusy(true); setError('');
      try {
        if (pinRequired) {
          const unlock = await fetch('/api/admin/developer/pin', {method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'unlock',pin})});
          const result = await unlock.json(); if (!unlock.ok) throw new Error(result.error || 'PIN unlock failed.');
          setPin(''); setPinRequired(false);
        }
        const response = await fetch(`/api/crm/leads/${encodeURIComponent(lead.id)}`, {method:'DELETE',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmation}),signal:AbortSignal.timeout(20000)});
        const result = await response.json();
        if (response.status === 423) { setPinRequired(true); setError(result.error); return; }
        if (!response.ok || !result.deleted) throw new Error(result.error || 'Deletion failed.');
        onDeleted();
      } catch(error) { setError(error instanceof Error && error.name !== 'TimeoutError' ? error.message : 'Deletion could not be confirmed. Refresh the CRM before retrying.'); }
      finally { setBusy(false); }
    }}>
      <h3>Delete {lead.name} permanently?</h3>
      <p>This removes the lead and its CRM notes, work history and saved communication records from the database. Linked meeting bookings remain. This cannot be undone.</p>
      <label>Type the exact lead name<input value={confirmation} onChange={event=>setConfirmation(event.target.value)} autoComplete="off" disabled={busy} placeholder={lead.name} maxLength={200}/></label>
      {pinRequired && <><label>Developer PIN<input type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={pin} onChange={event=>setPin(event.target.value.replace(/\D/g,''))} autoComplete="off" disabled={busy}/></label><Link href="/admin/developer">Set up PIN in Developer if needed</Link></>}
      {error && <p role="alert">{error}</p>}
      <div><button type="button" disabled={busy} onClick={()=>{setOpen(false);setConfirmation('');setPin('');setError('');}}>Cancel</button><button className={styles.confirm} disabled={busy || confirmation !== lead.name}>{busy ? 'Deleting…' : 'Delete from CRM & database'}</button></div>
    </form>}
  </section>;
}
