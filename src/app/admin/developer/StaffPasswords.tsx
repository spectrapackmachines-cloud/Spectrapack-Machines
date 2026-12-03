'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, RefreshCw } from 'lucide-react';
import type { CrmTeamMember } from '@/lib/crm-types';
import styles from './StaffPasswords.module.css';

export default function StaffPasswords() {
  const [staff, setStaff] = useState<CrmTeamMember[]>([]);
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);
  const savingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    void (async () => {
      try {
        const response = await fetch('/api/admin/developer/staff', { cache: 'no-store', signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load staff accounts.');
        setStaff(result.staff);
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not load staff accounts.');
      } finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [attempt]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;
    setError(''); setNotice('');
    if (password !== confirmation) { setError('Passwords do not match.'); return; }
    savingRef.current = true; setSaving(true);
    try {
      const response = await fetch('/api/admin/developer/staff', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not change the staff password.');
      setNotice(result.notice);
      setPassword(''); setConfirmation(''); setVisible(false);
    } catch (error) {
      setPassword(''); setConfirmation(''); setVisible(false);
      setError(error instanceof Error ? error.message : 'Password change result could not be received. Check before retrying.');
    } finally { savingRef.current = false; setSaving(false); }
  };

  return <section id="staff-passwords" className={styles.panel} aria-labelledby="staff-password-title">
    <div className={styles.heading}><div><h2 id="staff-password-title"><KeyRound size={20} /> Staff passwords</h2><p>Choose a staff account and set a new sign-in password.</p></div>
      <button type="button" className="btn btn-outline btn-sm" disabled={loading || saving} onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} /> Refresh staff</button>
    </div>
    {loading ? <p role="status">Loading staff accounts…</p> : <form onSubmit={event => void submit(event)}>
      <label>Staff account<select required disabled={saving} value={userId} onChange={event => { setUserId(event.target.value); setPassword(''); setConfirmation(''); setNotice(''); setError(''); }}>
        <option value="">Select staff</option>{staff.map(member => <option key={member.userId} value={member.userId}>{member.displayName} ({member.email}){member.active ? '' : ' — Disabled'}</option>)}
      </select></label>
      <div className={styles.fields}>
        <label>New password<input name="staff-new-password" type={visible ? 'text' : 'password'} autoComplete="new-password" required minLength={10} maxLength={128} disabled={saving || !userId} value={password} onChange={event => setPassword(event.target.value)} /></label>
        <label>Confirm new password<input name="staff-confirm-password" type={visible ? 'text' : 'password'} autoComplete="new-password" required minLength={10} maxLength={128} disabled={saving || !userId} value={confirmation} onChange={event => setConfirmation(event.target.value)} /></label>
      </div>
      <div className={styles.actions}><button type="button" className="btn btn-outline btn-sm" aria-pressed={visible} disabled={saving || !userId} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}{visible ? 'Hide passwords' : 'Show passwords'}</button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !userId || !password || !confirmation}>{saving ? 'Changing password…' : 'Change staff password'}</button>
      </div>
      <p className={styles.help}>Use 10–128 characters. Share the new password privately with the selected staff member.</p>
      {!staff.length && !error && <p>No staff accounts found.</p>}
    </form>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
  </section>;
}
