'use client';
import { useState } from 'react';
import { Share2, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import { canShareCrmLead } from '@/lib/crm-presentation';
import type { CrmLead, CrmViewer } from '@/lib/crm-types';
import { openNativeContact } from '@/lib/crm-native';
import styles from './LeadOverview.module.css';

export default function ShareLead({lead,viewer}: {lead:CrmLead;viewer:CrmViewer}) {
  const [text,setText] = useState(''), [busy,setBusy] = useState(false), [error,setError] = useState('');
  if (!canShareCrmLead(viewer)) return null;
  const prepare = async () => {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/crm/leads/${lead.id}/share`, {method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not prepare this lead.');
      setText(result.text);
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not prepare this lead.'); }
    finally { setBusy(false); }
  };
  const share = async () => {
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    try { if (!(await openNativeContact(url))) window.open(url,'_blank','noopener,noreferrer'); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not open WhatsApp.'); }
  };
  return <section className={styles.share} aria-label="Share lead details">
    <button className={styles.action} disabled={busy} onClick={() => text ? setText('') : void prepare()}><Share2 size={16}/>{busy ? 'Preparing details…' : text ? 'Close share preview' : 'Share full lead on WhatsApp'}</button>
    {error && <p role="alert">{error}</p>}
    {text && <div><p>Review the details, then choose a recipient in WhatsApp.</p><textarea aria-label="Lead details to share" value={text} readOnly rows={10}/><div className={styles.shareActions}><button className={styles.action} onClick={() => void share()}>Open WhatsApp</button><button className={styles.action} onClick={() => void navigator.clipboard.writeText(text).then(()=>toast.success('Lead details copied')).catch(()=>toast.error('Select and copy the preview text.'))}><Copy size={16}/>Copy details</button></div></div>}
  </section>;
}
