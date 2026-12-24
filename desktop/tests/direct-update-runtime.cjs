// Real Electron/preload/IPC test; the installer provider is synthetic and never installs software.
const {join}=require('node:path');
if(!process.versions.electron){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const result=require('node:child_process').spawnSync(process.env.SPECTRA_TEST_ELECTRON_EXE||require('electron'),[__filename],{env,stdio:'inherit',windowsHide:true,timeout:30000});
  if(result.error)throw result.error;process.exit(result.status||0);
}
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const Module=require('node:module');
const {mkdirSync}=require('node:fs');
const {app,session,Notification,dialog}=require('electron');
const profile=join(__dirname,'../../.tmp/direct-update-runtime',String(process.pid));
mkdirSync(profile,{recursive:true});app.setPath('userData',profile);
Object.defineProperty(app,'isPackaged',{get:()=>true});
const updater=new EventEmitter();let checks=0,installs=0,dialogs=0;
updater.checkForUpdates=async()=>{checks++;updater.emit('update-available',{version:'1.4.2'});return {};};
updater.quitAndInstall=(silent,reopen)=>{assert.equal(silent,true);assert.equal(reopen,true);installs++;};
Notification.prototype.show=function(){};
dialog.showMessageBox=async()=>{dialogs++;return {response:1};};
const originalLoad=Module._load;
Module._load=function(name,parent,...rest){if(name==='electron-updater'&&parent?.filename===join(__dirname,'../main.cjs'))return {autoUpdater:updater};return originalLoad.call(this,name,parent,...rest);};
app.whenReady().then(()=>{
  session.fromPartition('persist:spectra-crm').protocol.handle('https',request=>{
    const path=new URL(request.url).pathname;
    if(path==='/api/auth/session')return Response.json({user:{id:'synthetic-staff'}});
    if(path==='/api/crm/revision')return Response.json({userId:'synthetic-staff',revision:'a'.repeat(64)});
    if(path==='/api/crm')return Response.json({viewer:{userId:'synthetic-staff'},leads:[],hasMoreLeads:false});
    if(path==='/api/crm/release')return Response.json({});
    return new Response('<!doctype html><title>Direct update fixture</title><h1>CRM fixture</h1>',{headers:{'Content-Type':'text/html'}});
  });
});
app.once('browser-window-created',(_event,win)=>{
  win.webContents.once('did-finish-load',async()=>{
    try{
      await new Promise(resolve=>setTimeout(resolve,250));
      assert.equal(await win.webContents.executeJavaScript('window.SpectraCRM.state.directUpdate'),true);
      win.hide();
      assert.equal((await win.webContents.executeJavaScript("window.SpectraCRM.request({type:'install_update'})")).opened,false);
      assert.equal(checks,0);
      win.show();win.focus();await new Promise(resolve=>setTimeout(resolve,250));
      assert.equal(win.isFocused(),true,'The fixture must be the focused Windows app');
      const started=await win.webContents.executeJavaScript("window.SpectraCRM.request({type:'install_update'})");
      assert.equal(started.opened,true);assert.equal(started.started,true);assert.equal(started.update.installRequested,true);assert.equal(checks,1);assert.equal(installs,0);
      const cancelled=await win.webContents.executeJavaScript("window.SpectraCRM.request({type:'cancel_update'})");
      assert.equal(cancelled.update.installRequested,false);
      updater.emit('update-downloaded',{version:'1.4.2'});assert.equal(installs,0);
      await win.webContents.executeJavaScript("window.SpectraCRM.request({type:'install_update'})");
      assert.equal(installs,1);assert.equal(dialogs,0,'An explicit Update now must not add another native confirmation');
      console.log('PASS: real Electron capability, hidden-window rejection, direct download intent, cancel and verified-ready install through actual preload/IPC without an extra dialog.');
      app.quit();
    }catch(error){console.error(error);app.exit(1);}
  });
});
setTimeout(()=>app.exit(1),20000).unref();
require('../main.cjs');
