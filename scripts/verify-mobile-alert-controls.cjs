const assert=require('node:assert/strict');
require('tsx/cjs');
require.extensions['.css']=module=>{module.exports={};};
const originalFetch=global.fetch,originalWindow=global.window;
const {disablePhoneAlerts}=require('../src/components/admin/MobileAppSettings.tsx');
async function scenario(serverStatus,nativeFails=false){
  const phone=new EventTarget();let changes=0,stops=0;
  phone.SpectraCRM={state:{deviceId:'00000000-0000-4000-8000-000000000000',notifications:true},request:async input=>{assert.equal(input.type,'push_disable');stops++;if(nativeFails)throw new Error('Phone action timed out.');return {enabled:false};}};
  phone.addEventListener('spectra-native-state',()=>changes++);global.window=phone;
  global.fetch=async()=>({ok:serverStatus===200});
  if(serverStatus===200&&!nativeFails)await disablePhoneAlerts();else await assert.rejects(disablePhoneAlerts(),nativeFails?/timed out/:/off on this device/);
  assert.equal(stops,1,'Disabling must stop native alerts even when server cleanup fails');
  assert.equal(phone.SpectraCRM.state.notifications,nativeFails,'A remounted screen must not auto-enable alerts after a successful native stop');
  assert.equal(changes,nativeFails?0:1,'Notify other screens only after the native stop succeeds');
}
(async()=>{try{await scenario(200);await scenario(503);await scenario(200,true);console.log('Phone-alert disable, remount state, failed server cleanup and native failure checks passed.');}finally{global.fetch=originalFetch;global.window=originalWindow;}})().catch(error=>{console.error(error);process.exitCode=1;});
