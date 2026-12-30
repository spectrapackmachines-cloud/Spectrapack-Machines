'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { CrmTeamMember } from '@/lib/crm-types';
import styles from './StaffPasswords.module.css';

const endpoint = '/api/admin/developer/admins';

export default function AdminAccounts() {
  const [admins, setAdmins] = useState<CrmTeamMember[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, refresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to list admins.');
      if (!controller.signal.aborted) setAdmins(data.admins);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason.message);
    });
    return () => controller.abort();
  }, [revision]);

  async function save(method: 'POST' | 'DELETE', body: Record<string, string>, form?: HTMLFormElement) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(endpoint, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to update admin accounts.');
      form?.reset();
      setNotice((method === 'POST' ? 'Created admin login for ' : 'Deleted admin login for ') + body.email);
      refresh(n => n + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Please refresh and try again.');
    } finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (data.get('password') !== data.get('confirm')) {
      setNotice('');
      setError('Passwords do not match.');
      return;
    }
    void save('POST', { name: String(data.get('name')), email: String(data.get('email')), password: String(data.get('password')) }, form);
  }

  return <section className={styles.panel} aria-labelledby="admin-accounts">
    <div className={styles.heading}><div>
      <h2 id="admin-accounts"><ShieldCheck size={20} /> Admin accounts</h2>
      <p>Admins can manage the website, team and all leads. Developer access stays private.</p>
    </div></div>
    <form onSubmit={submit}>
      <div className={styles.fields}>
        <label>Full name<input required name="name" maxLength={100} autoComplete="off" /></label>
        <label>Admin ID (email)<input required type="email" name="email" maxLength={254} autoComplete="off" /></label>
        <label>Password<input required type="password" name="password" minLength={12} maxLength={72} autoComplete="new-password" /></label>
        <label>Confirm password<input required type="password" name="confirm" minLength={12} maxLength={72} autoComplete="new-password" /></label>
      </div>
      <div className={styles.actions}>
        <button className="btn btn-primary btn-sm" disabled={busy}>Create admin</button>
        <p className={styles.help}>Use at least 12 characters. Share the password privately.</p>
      </div>
    </form>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {admins.map(admin => <div className={styles.notice} key={admin.userId}>
      <div className={styles.actions}>
        <span style={{ overflowWrap: 'anywhere', flex: '1 1 15rem' }}>{admin.displayName} ({admin.email})</span>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => {
          if (window.confirm('Delete admin login for ' + admin.email + '? This removes admin access immediately.')) {
            void save('DELETE', { userId: admin.userId, email: admin.email });
          }
        }}>Delete admin</button>
      </div>
    </div>)}
  </section>;
}
