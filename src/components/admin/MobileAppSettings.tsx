'use client';
import { useCallback, useEffect, useState } from 'react';
import { Bell, Download } from 'lucide-react';
import { openNativeContact, requestNativeAppUpdate, type NativeState } from '@/lib/crm-native';
import { compareAppVersions, needsWindowsSetup, readAppRelease, type AppRelease, type AppPlatform } from '@/lib/app-updates';
import styles from './LeadOverview.module.css';

export async function disablePhoneAlerts() {
  const native = window.SpectraCRM;
  if (!native) return;
  if (native.state.platform === 'desktop') { await native.request({type:'push_disable'}); return; }
  let unregisterFailed = false;
  try {
    const response = await fetch('/api/crm/mobile/push', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({action:'disable',deviceId:native.state.deviceId}), signal:AbortSignal.timeout(8000)});
    unregisterFailed = !response.ok;
  } catch { unregisterFailed = true; }
  await native.request({type:'push_disable'});
  native.state.notifications = false;
  window.dispatchEvent(new Event('spectra-native-state'));
  if (unregisterFailed) throw new Error('Phone alerts are off on this device. Reconnect to finish unregistering.');
}

export default function MobileAppSettings() {
  const [releases, setReleases] = useState<Partial<Record<AppPlatform, AppRelease>>>({});
  const [native, setNative] = useState<NativeState>();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [message, setMessage] = useState('');

  const enable = useCallback(async (requestPermission = true) => {
    const phone = window.SpectraCRM;
    if (!phone || (!requestPermission && !phone.state.notifications)) return;
    setBusy(true); setMessage('');
    try {
      if (phone.state.platform === 'desktop') {
        const result = await phone.request({type:'push_enable'});
        setEnabled(!!result.enabled);
        setMessage('Windows alerts enabled. Keep CRM running in the system tray for lead and follow-up notifications.');
        return;
      }
      const response = await fetch('/api/crm/mobile/push', {cache:'no-store'});
      const settings = await response.json();
      if (!response.ok || !settings.configured) throw new Error('Phone alerts are waiting for Firebase setup.');
      const result = await phone.request({type:'push_enable',config:settings.config});
      if (!result.token) throw new Error('Allow notifications in Android settings, then try again.');
      const registration = await fetch('/api/crm/mobile/push', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId:phone.state.deviceId,token:result.token})});
      const binding = await registration.json();
      if (!registration.ok) throw new Error(binding.error || 'Phone registration failed.');
      await phone.request({type:'push_bind',deviceKey:binding.deviceKey});
      setEnabled(true); setMessage('Phone alerts enabled for assigned leads and scheduled follow-ups. Admins also receive new leads.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not enable alerts.'); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all((['android','desktop'] as const).map(async platform => {
      try {
        const response = await fetch(`/downloads/${platform}-release.json`, {cache:'no-store',signal:controller.signal});
        if (!response.ok) return;
        const value = await response.json();
        const release = readAppRelease({...value,platform,id:`${platform}-${value.versionName}`},platform);
        if (release && !controller.signal.aborted) setReleases(previous => ({...previous,[platform]:release}));
      } catch { /* Download links retry after the page is reopened. */ }
    }));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const changed = () => {
      const value = window.SpectraCRM?.state;
      setNative(value ? {...value} : undefined);
      setEnabled(!!value?.notifications);
    };
    const ready = () => { changed(); void enable(false); };
    ready();
    window.addEventListener('spectra-native-ready',ready);
    window.addEventListener('spectra-native-state',changed);
    return () => { window.removeEventListener('spectra-native-ready',ready); window.removeEventListener('spectra-native-state',changed); };
  }, [enable]);

  const desktop = native?.platform === 'desktop';
  const latest = releases[desktop ? 'desktop' : 'android'];
  const available = !!native && !!latest && compareAppVersions(native.version,latest.versionName) === -1;
  const setupRequired = needsWindowsSetup(native);
  const update = async () => {
    const app = window.SpectraCRM;
    if (!app) return;
    setUpdating(true); setMessage('');
    try {
      if(setupRequired && latest) {
        let opened=false;
        try {opened=await openNativeContact(latest.url);}catch {}
        if(!opened)window.open(latest.url,'_blank','noopener,noreferrer');
        setMessage('Install Windows Setup once, quit the old portable app, then open the Spectra CRM shortcut. Your saved login stays in place.');
        return;
      }
      const {result,direct} = await requestNativeAppUpdate(app,!!(available && app.state.directUpdate));
      if (!result.opened) throw new Error('Could not start the updater. Use the latest official installer below.');
      setMessage(direct
        ? result.started === false ? 'Could not start a new update. Check your connection and retry.'
          : desktop ? 'Downloading and installing the update. CRM will reopen automatically.' : 'The update downloads inside CRM. Confirm Install when Android asks.'
        : 'Follow the app update prompt. Your login stays saved.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not start the update. Please retry.'); }
    finally { setUpdating(false); }
  };

  return <section className={styles.share} aria-label={desktop ? 'Windows app settings' : 'Android app settings'}>
    <h3>{desktop ? 'Windows alerts & app updates' : 'Phone alerts & app updates'}</h3>
    {native ? <>
      <p>App version {native.version}{available ? ` · Update ${latest?.versionName} is ready` : ''}. Your login and CRM data stay saved.</p>
      {desktop && <p>{setupRequired ? 'This older or portable app needs Windows Setup once. Quit it after installation and open the Spectra CRM shortcut.' : 'Keep CRM running in the system tray for alerts. Update now downloads, installs and reopens the installed Windows app.'}</p>}
      {!desktop && <p>Updates download inside CRM. Android requires its Install confirmation and may ask for install permission once.</p>}
      {native.update?.status === 'downloading' && <div role="status"><p>Downloading: {native.update.percent}%</p><progress aria-label="Windows update download" value={native.update.percent} max={100}/></div>}
      <div className={styles.shareActions}>
        <button className={styles.action} disabled={busy} onClick={() => void (enabled ? disablePhoneAlerts().then(() => {setEnabled(false);setMessage('Alerts paused on this device.');}) : enable()).catch(error => setMessage(error instanceof Error ? error.message : 'Could not change alerts.'))}><Bell size={16}/>{busy ? 'Connecting…' : enabled ? 'Pause alerts' : 'Enable alerts'}</button>
        <button className={styles.action} disabled={updating || !!native.update?.installRequested} onClick={() => void update()}><Download size={16}/>{updating || native.update?.installRequested ? 'Updating…' : setupRequired ? 'Download Windows Setup' : available ? desktop ? 'Update and restart' : 'Update now' : 'Check for app update'}</button>
        <button className={styles.action} onClick={() => void window.SpectraCRM?.request({type:'test_alarm'}).catch(() => setMessage('Allow notifications and install the latest app to test alarm sound.'))}><Bell size={16}/>Test follow-up alarm</button>
      </div>
      {available && !native.directUpdate && <p>Install the latest version once to enable direct in-app updates.</p>}
    </> : <p>Install Spectra CRM to receive device notifications and in-app updates.</p>}
    <div className={styles.shareActions}>
      {releases.desktop && <a className={styles.action} href={releases.desktop.url}><Download size={16}/>Windows Setup {releases.desktop.versionName}</a>}
      {releases.android && <a className={styles.action} href={releases.android.url}><Download size={16}/>Android APK {releases.android.versionName}</a>}
    </div>
    {message && <p role="status">{message}</p>}
  </section>;
}
