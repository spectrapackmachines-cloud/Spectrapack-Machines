export type AppPlatform = 'desktop' | 'android';
export type AppRelease = { id: string; platform: AppPlatform; versionName: string; versionCode?: number; url: string; sha256: string; notes: string };

export function needsWindowsSetup(state: {platform?:string;directUpdate?:boolean;update?:{status:string}} | undefined): boolean {
  return state?.platform === 'desktop' && !state.directUpdate && (!state.update || state.update.status === 'manual');
}

export function compareAppVersions(left: string, right: string): number | null {
  if (![left, right].every(value => /^\d+\.\d+\.\d+$/.test(value))) return null;
  const a = left.split('.').map(Number), b = right.split('.').map(Number);
  if (![...a, ...b].every(Number.isSafeInteger)) return null;
  for (let index = 0; index < 3; index++) if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  return 0;
}

export function readAppRelease(value: unknown, platform: AppPlatform): AppRelease | null {
  if (!value || typeof value !== 'object') return null;
  const release = value as Partial<AppRelease>;
  if (release.platform !== platform || typeof release.id !== 'string' || release.id.length > 100
    || typeof release.versionName !== 'string' || compareAppVersions(release.versionName, release.versionName) === null
    || typeof release.url !== 'string' || !/^[a-f0-9]{64}$/.test(release.sha256 || '') || typeof release.notes !== 'string') return null;
  const expected = platform === 'android'
    ? `https://spectrapackmachines.com/downloads/Spectra-CRM-${release.versionName}.apk`
    : `https://github.com/spectrapackmachines-cloud/Spectrapack-Machines/releases/download/desktop-${release.versionName}/Spectra-CRM-Desktop-${release.versionName}-x64-Setup.exe`;
  const localDesktop = `https://spectrapackmachines.com/downloads/desktop/Spectra-CRM-Desktop-${release.versionName}-x64-Setup.exe`;
  if (release.url !== expected && !(platform === 'desktop' && release.url === localDesktop)) return null;
  if (platform === 'android' && (!Number.isSafeInteger(release.versionCode) || Number(release.versionCode) < 1)) return null;
  return release as AppRelease;
}

export function nativeAppIdentity(state: {platform?: string; version?: string} | undefined, userAgent: string): {platform:AppPlatform;version:string}|null {
  const match = userAgent.match(/\b(SpectraDesktop|SpectraCRM)\/(\d+\.\d+\.\d+)\b/);
  const platform:AppPlatform|null = state?.platform === 'desktop' || state?.platform === 'android' ? state.platform
    : match?.[1] === 'SpectraDesktop' ? 'desktop' : match?.[1] === 'SpectraCRM' ? 'android' : null;
  const version = state?.version || match?.[2] || '';
  return platform && compareAppVersions(version, version) !== null ? {platform, version} : null;
}
