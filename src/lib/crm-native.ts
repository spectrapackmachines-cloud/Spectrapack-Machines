'use client';
export type DesktopUpdateState = { status: 'manual'|'idle'|'checking'|'current'|'downloading'|'downloaded'|'error'; version: string; percent: number; installRequested?:boolean };
export type NativeState = { deviceId: string; version: string; foreground: boolean; location: 'off'|'on'|'denied'|'unavailable'; notifications?:boolean; platform?:'android'|'desktop'; directUpdate?:boolean; update?:DesktopUpdateState };
export type NativeRequest = { type: 'location_start'|'location_stop'|'open_external'|'push_enable'|'push_bind'|'push_disable'|'check_update'|'install_update'|'cancel_update'|'test_alarm'; url?: string; config?:{projectId:string;applicationId:string;apiKey:string;senderId:string}; deviceKey?:string };
declare global {
  interface Window {
    SpectraCRM?: { state: NativeState; request: (input: NativeRequest) => Promise<{ opened?: boolean; started?:boolean; location?: NativeState['location']; token?:string; enabled?:boolean; update?:DesktopUpdateState }> };
  }
}
export async function requestNativeAppUpdate(app: NonNullable<Window['SpectraCRM']>, direct: boolean) {
  try {
    return {direct,result:await app.request({type:direct ? 'install_update' : 'check_update'})};
  } catch (error) {
    // Android 1.6.1 advertised directUpdate but its web bridge rejected this
    // action before contacting native code. Its existing updater still works.
    if (!direct || !(error instanceof Error) || error.message !== 'Unsupported phone action.') throw error;
    return {direct:false,result:await app.request({type:'check_update'})};
  }
}
export const openNativeContact = async (url: string) => {
  if (!window.SpectraCRM) return false;
  const result = await window.SpectraCRM.request({ type: 'open_external', url });
  if (!result.opened) throw new Error('The phone could not open that app. Check that it is installed.');
  return true;
};
