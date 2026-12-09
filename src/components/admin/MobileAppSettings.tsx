'use client';
import { useCallback,useEffect,useState } from 'react';
import { Bell,Download } from 'lucide-react';
import { openNativeContact } from '@/lib/crm-native';
import styles from './LeadOverview.module.css';

export async function disablePhoneAlerts() {
  const native=window.SpectraCRM;if(!native)return;
  if(native.state.platform==='desktop') {await native.request({type:'push_disable'});return;}
  // Revoke on the server before logout; always clear the local key too.
  let unregisterFailed=false;
  try { const response=await fetch('/api/crm/mobile/push',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'disable',deviceId:native.state.deviceId}),signal:AbortSignal.timeout(8000)});unregisterFailed=!response.ok; }
  catch {unregisterFailed=true;}
  await native.request({type:'push_disable'});
  native.state.notifications=false;
  window.dispatchEvent(new Event('spectra-native-state'));
  if(unregisterFailed)throw new Error('Phone alerts are off on this device. Reconnect to finish unregistering.');
}
export default function MobileAppSettings() {
  const [release,setRelease]=useState<{versionName:string;url:string}|null>(null);
  const [native,setNative]=useState(false), [enabled,setEnabled]=useState(false), [busy,setBusy]=useState(false), [message,setMessage]=useState('');
  const [desktop,setDesktop]=useState(false);
  const enable=useCallback(async (requestPermission=true)=>{
    const phone=window.SpectraCRM;if(!phone)return;
    if(!requestPermission&&!phone.state.notifications)return;
    setBusy(true);setMessage('');
    try {
      if(phone.state.platform==='desktop') {
        const result=await phone.request({type:'push_enable'});setEnabled(!!result.enabled);
        setMessage('Windows alerts enabled. Keep CRM running in the system tray to receive new leads, assignments and follow-up reminders.');return;
      }
      const response=await fetch('/api/crm/mobile/push',{cache:'no-store'}), settings=await response.json();
      if(!response.ok||!settings.configured)throw new Error('Phone alerts are waiting for Firebase setup.');
      const result=await phone.request({type:'push_enable',config:settings.config});
      if(!result.token)throw new Error('Allow notifications in Android settings, then try again.');
      const registration=await fetch('/api/crm/mobile/push',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:phone.state.deviceId,token:result.token})});
      const binding=await registration.json();if(!registration.ok)throw new Error(binding.error||'Phone registration failed.');
      await phone.request({type:'push_bind',deviceKey:binding.deviceKey});setEnabled(true);setMessage('Phone alerts enabled for assigned leads and scheduled follow-ups. Admins also receive new leads.');
    } catch(error) {setMessage(error instanceof Error?error.message:'Could not enable phone alerts.');}
    finally {setBusy(false);}
  },[]);
  useEffect(()=>{let active=true;fetch('/downloads/android-release.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(value=>{if(active&&value&&/^https:\/\/spectrapackmachines\.com\/downloads\/[^/]+\.apk$/.test(value.url))setRelease(value);}).catch(()=>undefined);return()=>{active=false;};},[]);
  useEffect(()=>{
    const changed=()=>{setNative(!!window.SpectraCRM);setEnabled(!!window.SpectraCRM?.state.notifications);setDesktop(window.SpectraCRM?.state.platform==='desktop');};
    const ready=()=>{changed();void enable(false);};ready();window.addEventListener('spectra-native-ready',ready);window.addEventListener('spectra-native-state',changed);
    return ()=>{window.removeEventListener('spectra-native-ready',ready);window.removeEventListener('spectra-native-state',changed);};
  },[enable]);
  if(desktop) return <section className={styles.share} aria-label="Windows app settings"><h3>Windows alerts &amp; app updates</h3>
    <p>Desktop version {typeof window!=='undefined'?window.SpectraCRM?.state.version:''}. New leads, assignments and follow-ups are checked every 30 seconds while you are signed in. Closing the window keeps CRM running in the system tray.</p>
    <div className={styles.shareActions}><button className={styles.action} disabled={busy} onClick={()=>void (enabled?disablePhoneAlerts().then(()=>{setEnabled(false);setMessage('Windows alerts paused.');}):enable()).catch(()=>setMessage('Could not change Windows alerts. Use the Notifications menu in the app.'))}><Bell size={16}/>{enabled?'Pause Windows alerts':'Enable Windows alerts'}</button><button className={styles.action} onClick={()=>void window.SpectraCRM?.request({type:'check_update'}).catch(()=>setMessage('Ask your administrator for the latest desktop installer.'))}><Download size={16}/>App updates</button><a className={styles.action} href="https://github.com/spectrapackmachines-cloud/Spectrapack-Machines/releases/download/crm-1.4.0/Spectra-CRM-Desktop-1.1.0-x64-Setup.exe">Download Windows update</a></div>
    <p>Windows notifications need internet and an active CRM session. Allow Spectra CRM in Windows notification settings. Quit stops alerts; Start with Windows is available from the app menu.</p>{message&&<p role="status">{message}</p>}
  </section>;
  return <section className={styles.share} aria-label="Android app settings"><h3>Phone alerts &amp; app updates</h3>
    {native ? <><p>App version {typeof window!=='undefined'?window.SpectraCRM?.state.version:''}</p><div className={styles.shareActions}><button className={styles.action} disabled={busy} onClick={()=>void (enabled?disablePhoneAlerts().then(()=>{setEnabled(false);setMessage('Phone alerts disabled on this device.');}).catch(error=>setMessage(error instanceof Error?error.message:'Could not disable alerts. Reopen the app and retry.')):enable())}><Bell size={16}/>{busy?'Connecting…':enabled?'Disable phone alerts':'Enable phone alerts'}</button><button className={styles.action} onClick={()=>void window.SpectraCRM?.request({type:'check_update'}).catch(()=>setMessage('Install the latest APK to enable update checks.'))}><Download size={16}/>Check for app update</button></div></> : <p>Use the Android app to receive phone notifications. <a href={release?.url || "/downloads/Spectra-CRM-1.3.0.apk"}>Download Android app{release ? ` ${release.versionName}` : ""}</a></p>}
    {native && release && release.versionName !== window.SpectraCRM?.state.version && <p><strong>App update available: {release.versionName}</strong> <button className={styles.action} onClick={()=>void openNativeContact(release.url).catch(()=>setMessage("Open the app download link in Chrome to install this update."))}>Download update</button></p>}{message&&<p role="status">{message}</p>}
  </section>;
}
