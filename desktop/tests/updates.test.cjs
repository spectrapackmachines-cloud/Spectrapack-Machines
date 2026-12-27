const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createUpdates, supportsAutoUpdate, updateLabel, CHECK_INTERVAL, RETRY_INTERVAL } = require('../updates.cjs');

function setup(check) {
  const updater = new EventEmitter();
  const timers = new Set(), ready = [], states = [];
  let calls = 0, clock = 0, installs = 0;
  updater.checkForUpdates = async () => { calls++; return check(updater); };
  updater.quitAndInstall = (silent, runAfter) => { assert.equal(silent, true); assert.equal(runAfter, true); installs++; };
  const updates = createUpdates({updater, now: () => clock, onState: state => states.push(state), onReady: state => ready.push(state),
    setTimer: (fn, delay) => { const timer = {fn,delay}; timers.add(timer); return timer; }, clearTimer: timer => timers.delete(timer)});
  return {updates,updater,timers,ready,states,get calls(){return calls;},get installs(){return installs;},advance:ms=>{clock+=ms;}};
}

test('only installed Windows builds enable automatic installer downloads', () => {
  assert.equal(supportsAutoUpdate({isPackaged:true}, 'win32', {}), true);
  assert.equal(supportsAutoUpdate({isPackaged:false}, 'win32', {}), false);
  assert.equal(supportsAutoUpdate({isPackaged:true}, 'linux', {}), false);
  assert.equal(supportsAutoUpdate({isPackaged:true}, 'win32', {PORTABLE_EXECUTABLE_FILE:'C:\\CRM.exe'}), false);
});

test('real updater provider resolves the dedicated Windows feed independently of Android GitHub releases', async () => {
  const {GenericProvider}=require('electron-updater/out/providers/GenericProvider');
  const {dump}=require('js-yaml');
  const config=require('../package.json').build.publish;
  assert.equal(config.provider,'generic');
  const download='https://github.com/spectrapackmachines-cloud/Spectrapack-Machines/releases/download/desktop-1.3.0/Spectra-CRM-Desktop-1.3.0-x64-Setup.exe';
  const requests=[];
  const provider=new GenericProvider(config,{channel:null,isAddNoCacheQuery:false},{platform:'win32',executor:{request:async request=>{
    requests.push(request);return dump({version:'1.3.0',path:download,files:[{url:download,size:100,sha512:Buffer.alloc(64).toString('base64')}]});
  }}});
  const info=await provider.getLatestVersion();
  assert.equal(info.version,'1.3.0');
  assert.equal(requests.length,1);
  assert.equal(requests[0].hostname,'spectrapackmachines.com');
  assert.equal(requests[0].path,'/downloads/desktop/latest.yml');
  assert.equal(provider.resolveFiles(info)[0].url.href,download);
});

test('downloads automatically and installs only after explicit restart or normal app quit', async () => {
  let finishDownload;
  const h = setup(updater => {
    updater.emit('update-available', {version:'1.4.0'});
    return {downloadPromise:new Promise(resolve=>{finishDownload=resolve;})};
  });
  h.updates.start();
  assert.equal([...h.timers][0].delay, 10000);
  assert.equal(h.updater.autoDownload,true);assert.equal(h.updater.autoInstallOnAppQuit,true);
  assert.equal(h.updater.allowDowngrade,false);assert.equal(h.updater.allowPrerelease,false);assert.equal(h.updater.disableWebInstaller,true);
  assert.equal(h.updates.restart(),false);
  const state = await h.updates.check();
  assert.equal(state.status,'downloading');assert.equal(h.installs,0);
  await h.updates.check(true);assert.equal(h.calls,1,'manual checks must not duplicate an active download');
  h.updater.emit('download-progress',{percent:43.8});assert.equal(h.updates.state().percent,43);
  h.updater.emit('update-downloaded',{version:'1.4.0'});finishDownload();
  assert.equal(h.updates.state().status,'downloaded');assert.equal(h.ready.length,1);assert.equal(h.installs,0);
  h.updater.emit('update-downloaded',{version:'1.4.0'});assert.equal(h.ready.length,1,'announce a downloaded version only once');
  await h.updates.check(true);assert.equal(h.calls,1,'keep downloaded update without transferring it again');
  assert.match(updateLabel(h.updates.state()),/1\.4\.0.*restart/);
  assert.equal(h.updates.restart(),true);assert.equal(h.installs,1);
});

test('failed or corrupt downloads cannot trigger installation and are retried', async () => {
  const h = setup(updater => { updater.emit('update-available',{version:'1.4.0'}); return {downloadPromise:Promise.reject(new Error('checksum/network error'))}; });
  h.updates.start();await h.updates.check();await Promise.resolve();
  assert.equal(h.updates.state().status,'error');assert.equal(h.updates.restart(),false);assert.equal(h.installs,0);
  assert.equal([...h.timers].at(-1).delay,RETRY_INTERVAL);
  assert.equal('error' in h.updates.state(),false,'local installer paths/errors must not be exposed');
  h.advance(RETRY_INTERVAL);await h.updates.check();assert.equal(h.calls,2);
});

test('coalesces checks, throttles repeated resume and schedules checks when current', async () => {
  let finish;
  const h = setup(updater => new Promise(resolve=>{finish=()=>{updater.emit('update-not-available');resolve({});};}));
  h.updates.start();const first=h.updates.check();const second=h.updates.check(true);
  assert.equal(first,second);await Promise.resolve();finish();await first;
  assert.equal(h.calls,1);assert.equal(h.updates.state().status,'current');assert.equal([...h.timers].at(-1).delay,CHECK_INTERVAL);
  h.updates.resume();await Promise.resolve();assert.equal(h.calls,1);
  h.advance(61000);const next=h.updates.check();await Promise.resolve();finish();await next;assert.equal(h.calls,2);
});

test('offline checks retry quietly; shutdown skips install to avoid a partial Windows update', async () => {
  const h = setup(()=>{throw new Error('offline');});h.updates.start();await h.updates.check();
  assert.equal(h.updates.state().status,'error');assert.equal([...h.timers].at(-1).delay,RETRY_INTERVAL);
  h.updates.sessionEnding();assert.equal(h.updater.autoInstallOnAppQuit,false);
  h.updates.stop();assert.equal(h.timers.size,0);
  h.updater.emit('error',new Error('late network error'));
  await h.updates.check(true);assert.equal(h.calls,1);
  assert.equal(h.ready.length,0);
});

test('an explicit Update now click downloads then installs once without a second dialog', async () => {
  const h=setup(updater=>{updater.emit('update-available',{version:'1.4.2'});return {};});
  h.updates.start();assert.equal(await h.updates.install(),true);
  assert.equal(h.updates.state().installRequested,true);assert.equal(h.installs,0);
  h.updater.emit('update-downloaded',{version:'1.4.2'});
  assert.equal(h.installs,1);assert.equal(h.ready.length,0);
  h.updater.emit('update-downloaded',{version:'1.4.2'});
  assert.equal(await h.updates.install(),false);assert.equal(h.installs,1);
});

test('a ready verified update installs immediately; cancelling a pending restart preserves work', async () => {
  const ready=setup(()=>({}));ready.updater.emit('update-downloaded',{version:'1.4.2'});
  assert.equal(await ready.updates.install(),true);assert.equal(ready.installs,1);
  const h=setup(updater=>{updater.emit('update-available',{version:'1.4.2'});return {};});
  await h.updates.install();h.updates.cancelInstall();
  h.updater.emit('update-downloaded',{version:'1.4.2'});
  assert.equal(h.installs,0);assert.equal(h.updates.state().installRequested,false);assert.equal(h.ready.length,1);
});

test('failed or interrupted direct updates never install later without fresh approval', async () => {
  const h=setup(updater=>{updater.emit('update-available',{version:'1.4.2'});return {};});
  await h.updates.install();h.updater.emit('error',new Error('checksum mismatch'));
  assert.equal(h.updates.state().installRequested,false);
  h.updater.emit('update-downloaded',{version:'1.4.2'});assert.equal(h.installs,0);
  const ending=setup(updater=>{updater.emit('update-available',{version:'1.4.2'});return {};});
  await ending.updates.install();ending.updates.sessionEnding();
  ending.updater.emit('update-downloaded',{version:'1.4.2'});
  assert.equal(ending.installs,0);assert.equal(ending.updater.autoInstallOnAppQuit,false);
});
