'use client';
import { useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import { Download, X } from 'lucide-react';
import { compareAppVersions, nativeAppIdentity, needsWindowsSetup, readAppRelease, type AppRelease } from '@/lib/app-updates';
import { openNativeContact, requestNativeAppUpdate, type NativeState } from '@/lib/crm-native';
import styles from './AppUpdateNotice.module.css';

export default function AppUpdateNotice() {
  const {data:session,status} = useSession();
  const pathname = usePathname();
  return status === 'authenticated' && session?.user?.id && !pathname.startsWith('/admin/login')
    ? <UpdateNotice key={session.user.id} userId={session.user.id}/> : null;
}

function UpdateNotice({userId}: {userId:string}) {
  const [native,setNative] = useState<NativeState>();
  const [release,setRelease] = useState<AppRelease|null>(null);
  const [dismissed,setDismissed] = useState(false);
  const [busy,setBusy] = useState(false), [message,setMessage] = useState('');
  const snooze = useRef(0);
  useEffect(() => {
    let active = true, pending = false;
    let request: AbortController|undefined;
    const stateChanged = () => { if(active) setNative(window.SpectraCRM?.state ? {...window.SpectraCRM.state} : undefined); };
    const check = async () => {
      stateChanged();
      const identity = nativeAppIdentity(window.SpectraCRM?.state,navigator.userAgent);
      if (!identity || pending || document.hidden) return;
      pending = true;
      const controller=new AbortController();request=controller;
      const timeout=window.setTimeout(()=>controller.abort(),10000);
      try {
        const response = await fetch('/api/crm/release',{cache:'no-store',signal:controller.signal});
        if (response.status === 401 || response.status === 403) {if(active)setRelease(null);return;}
        if(!response.ok)return;
        const data = await response.json();
        const next = readAppRelease(data.releases?.[identity.platform],identity.platform);
        if(!active)return;
        if(!next || compareAppVersions(identity.version,next.versionName) !== -1){setRelease(null);return;}
        let until = snooze.current;
        try {until = Math.max(until,Number(localStorage.getItem(`spectra-app-update:${userId}:${next.id}`))||0);} catch {}
        setRelease(next); setDismissed(until>Date.now());
      } catch { /* Retry on focus/reconnect; CRM work remains available. */ }
      finally {clearTimeout(timeout);pending=false;}
    };
    const ready = () => {stateChanged();void check();};
    const visible = () => {if(!document.hidden)void check();};
    void check();
    const interval = window.setInterval(()=>void check(),60000);
    window.addEventListener('spectra-native-ready',ready);
    window.addEventListener('spectra-native-state',stateChanged);
    window.addEventListener('focus',visible); window.addEventListener('online',visible);
    document.addEventListener('visibilitychange',visible);
    return () => {
      active=false;request?.abort();clearInterval(interval);
      if(window.SpectraCRM?.state.update?.installRequested)void window.SpectraCRM.request({type:'cancel_update'}).catch(()=>undefined);
      window.removeEventListener('spectra-native-ready',ready);
      window.removeEventListener('spectra-native-state',stateChanged);
      window.removeEventListener('focus',visible);window.removeEventListener('online',visible);
      document.removeEventListener('visibilitychange',visible);
    };
  },[userId]);
  const identity = typeof navigator === 'undefined' ? null : nativeAppIdentity(native,navigator.userAgent);
  if (!release || dismissed || !identity || compareAppVersions(identity.version,release.versionName) !== -1) return null;
  const ready = release.platform === 'desktop' && native?.update?.status === 'downloaded';
  const downloading = release.platform === 'desktop' && native?.update?.status === 'downloading';
  const direct = !!native?.directUpdate;
  const setupRequired = needsWindowsSetup(native || identity || undefined);
  const installing = !!native?.update?.installRequested;
  const later = async () => {
    if(installing && window.SpectraCRM) {
      try {const result=await window.SpectraCRM.request({type:'cancel_update'});if(!result.opened)throw Error();}
      catch {setMessage('Could not pause the restart. Keep CRM open and retry before the download finishes.');return;}
    }
    const until=Date.now()+4*60*60*1000;snooze.current=until;setDismissed(true);
    try {localStorage.setItem(`spectra-app-update:${userId}:${release.id}`,String(until));}catch{}
  };
  const update = async () => {
    setBusy(true);setMessage('');
    try {
      if(setupRequired) {
        let opened=false;
        try {opened=await openNativeContact(release.url);}catch {}
        if(!opened)window.open(release.url,'_blank','noopener,noreferrer');
        setMessage('Download and install Windows Setup once. Quit the old portable app, then open the Spectra CRM shortcut. Future updates install inside that app.');
        return;
      }
      if(window.SpectraCRM) {
        try {
          const {result,direct:usedDirect}=await requestNativeAppUpdate(window.SpectraCRM,direct);
          if(result.opened){
            if(usedDirect) setMessage(result.started===false?'No new update could be started. Retry when connected.':release.platform==='android'?'The updater is running inside CRM. Tap Install when Android asks.':'CRM will restart when the download is ready. Choose Keep working to pause the restart.');
            else setMessage('Follow this version’s update prompt. This release enables direct updates inside CRM.');
            return;
          }
        } catch { /* Older clients can use their existing external-download bridge. */ }
        if(await openNativeContact(release.url)){setMessage('Download opened. Install it over your existing app; keep your login profile.');return;}
      }
      window.open(release.url,'_blank','noopener,noreferrer');
      setMessage('Download opened. Install it over your existing app.');
    } catch {setMessage('Could not open the updater. Use the official download link below, then install over your current app.');}
    finally {setBusy(false);}
  };
  return <aside className={styles.notice} role="dialog" aria-labelledby="app-update-title" aria-describedby="app-update-description" onKeyDown={event=>{if(event.key==='Escape')void later();}}>
    <button type="button" className={styles.close} aria-label="Remind me about this update later" onClick={()=>void later()}><X size={18}/></button>
    <p className={styles.eyebrow}>{release.platform==='desktop'?'WINDOWS APP':'ANDROID APP'} UPDATE</p>
    <h2 id="app-update-title">Spectra CRM {release.versionName} is ready</h2>
    <p id="app-update-description">Update from {identity.version} for the latest CRM and in-app updates. Your login and CRM data stay saved.</p>
    {setupRequired && <p>This older or portable app needs Windows Setup once. Quit it after installation and open the Spectra CRM shortcut.</p>}
    {direct && <p>{release.platform==='desktop'?'Save your work first. CRM will download the update and restart automatically.':'The update downloads inside CRM. Android will ask you to confirm Install.'}</p>}
    {downloading && <div role="status"><p>Downloading: {native?.update?.percent||0}%</p><progress aria-label="App update download" max={100} value={native?.update?.percent||0}/></div>}
    <div className={styles.actions}><button type="button" className={styles.primary} disabled={busy||downloading&&(!direct||installing)} onClick={()=>void update()}><Download size={17}/>{busy?'Starting update…':setupRequired?'Download Windows Setup':installing?'Updating…':downloading?(direct?'Install when ready':'Downloading…'):ready?'Restart and install':direct&&release.platform==='desktop'?'Update and restart':'Update now'}</button><button type="button" onClick={()=>void later()}>{installing?'Keep working':'Remind me later'}</button></div>
    <a className={styles.download} href={release.url} target="_blank" rel="noopener noreferrer">Download {release.platform==='desktop'?'Windows Setup':'Android APK'} directly</a>
    {message && <p role="status">{message}</p>}
  </aside>;
}
