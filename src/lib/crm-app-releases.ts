import { createHash } from 'node:crypto';
import android from '../../public/downloads/android-release.json';
import desktop from '../../public/downloads/desktop-release.json';
import { readAppRelease, type AppPlatform } from './app-updates';

export function currentAppRelease(platform: AppPlatform) {
  const manifest = platform === 'android' ? android : desktop;
  const release = readAppRelease({...manifest, platform, id:`${platform}-${manifest.versionName}`}, platform);
  if (!release) throw new Error('App release metadata is unavailable.');
  return release;
}

/** Stable generic event identifier understood by existing signed Android apps. */
export function androidReleaseEvent() {
  const release = currentAppRelease('android');
  const value = createHash('sha256').update(`spectra-app-release:${release.id}:${release.sha256}`).digest('hex');
  const id = `${value.slice(0,8)}-${value.slice(8,12)}-4${value.slice(13,16)}-a${value.slice(17,20)}-${value.slice(20,32)}`;
  return {id,kind:'release',leadId:'',title:'Spectra CRM app update available',body:`Android ${release.versionName} is available. Tap to download and install the latest CRM update. Your login is retained.`};
}

export function appReleaseAnnouncement() {
  const windows = currentAppRelease('desktop');
  return {id:windows.id, notes:`Windows ${windows.versionName} is available. Open CRM and choose Update now. Save your work before restarting.`, releases:{desktop:windows,android:currentAppRelease('android')}};
}
