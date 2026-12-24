// Exercise the real sandbox, preload, IPC, window lifecycle and offline fallback
// against a deterministic HTTPS test origin without real accounts or customer data.
const { app, session, BrowserWindow, Menu, Notification, shell } = require('electron');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { mkdirSync, readFileSync } = require('node:fs');
const profile = join(__dirname, '..', '..', '.tmp', 'desktop-smoke', String(process.pid));
mkdirSync(profile, { recursive: true }); app.setPath('userData', profile);
let failNetwork = false;
let testLeads = [], authUser = 'test-staff', testReleaseId = null;
const notices = [];
const externalLinks = [];
shell.openExternal = async url => { externalLinks.push(url); };
const originalShow = Notification.prototype.show;
Notification.prototype.show = function () { notices.push({ title: this.title, body: this.body }); return originalShow.call(this); };
app.whenReady().then(() => {
  session.fromPartition('persist:spectra-crm').protocol.handle('https', request => {
    if (failNetwork) throw new Error('Synthetic connection failure');
    const path = new URL(request.url).pathname;
    if (path === '/runtime-alarm.wav') return new Response(readFileSync(join(__dirname, '..', 'alarm.wav')), { headers: { 'Content-Type': 'audio/wav' } });
    if (path === '/api/auth/session') return Response.json(authUser ? { user: { id: authUser } } : {});
    if(path==='/api/crm/revision')return Response.json({userId:authUser,revision:require('node:crypto').createHash('sha256').update(JSON.stringify([authUser,testLeads])).digest('hex')});
    if (path === '/api/crm') return Response.json({ viewer: { userId: authUser }, leads: testLeads, hasMoreLeads: false });
    if(path==='/api/crm/release')return Response.json(testReleaseId?{id:testReleaseId,notes:'Synthetic release improvements'}:{});
    return new Response('<!doctype html><html><head><title>Runtime test</title></head><body><h1>Spectra CRM runtime test</h1><input id="sample"></body></html>', { headers: { 'Content-Type': 'text/html' } });
  });
});
app.once('browser-window-created', (_event, win) => {
  win.webContents.once('did-finish-load', async () => {
    try {
      await new Promise(resolve => setTimeout(resolve, 500));
      assert.equal(win.webContents.getLastWebPreferences().sandbox, true);
      const state = await win.webContents.executeJavaScript('({node:typeof require, process:typeof process, native:window.SpectraCRM.state, request:typeof window.SpectraCRM.request})');
      assert.equal(state.node, 'undefined'); assert.equal(state.process, 'undefined');
      assert.equal(state.native.platform, 'desktop'); assert.match(state.native.deviceId, /^[a-f0-9-]{36}$/);
      assert.equal(state.request, 'function');
      assert.equal(state.native.update.status, 'manual', 'unpackaged tests must not download runtime updates');
      const audioStarts = await win.webContents.executeJavaScript("(async()=>{const audio=new Audio('/runtime-alarm.wav');try{await audio.play();audio.pause();return true;}catch{return false;}})()");
      assert.equal(audioStarts, true, 'The existing CRM alarm can play without a prior click in the trusted window');
      const paused = await win.webContents.executeJavaScript("window.SpectraCRM.request({type:'push_disable'}).then(()=>window.SpectraCRM.state.notifications)");
      assert.equal(paused, false);
      const resumed = await win.webContents.executeJavaScript("window.SpectraCRM.request({type:'push_enable'}).then(()=>window.SpectraCRM.state.notifications)");
      assert.equal(resumed, true);
      const alarmCreated=new Promise(resolve=>app.once('browser-window-created',(_event,popup)=>{const loaded=new Promise(done=>popup.webContents.once('did-finish-load',done));resolve({popup,loaded});}));
      await win.webContents.executeJavaScript("window.SpectraCRM.request({type:'test_alarm'})");
      const {popup:alarmWindow,loaded}=await alarmCreated;
      await loaded;
      await new Promise(resolve=>setTimeout(resolve,150));
      const alarmState=await alarmWindow.webContents.executeJavaScript("({bridge:typeof window.crmAlarm,crm:typeof window.SpectraCRM,node:typeof require,date:document.getElementById('date').textContent,playing:!document.getElementById('sound').paused})");
      assert.equal(alarmState.bridge,'object');assert.equal(alarmState.crm,'undefined');assert.equal(alarmState.node,'undefined');assert.match(alarmState.date,/Scheduled:/);
      assert.equal(alarmState.playing,true,'Follow-up alarm audio must actually start');
      await alarmWindow.webContents.executeJavaScript("document.getElementById('dismiss').click()");
      await new Promise(resolve=>setTimeout(resolve,150));assert.equal(alarmWindow.isDestroyed(),true);
      const blocked = await win.webContents.executeJavaScript("window.SpectraCRM.request({type:'open_external',url:'file:///C:/Windows'})");
      assert.equal(blocked.opened, false);
      await win.webContents.executeJavaScript("location.href='https://example.com/runtime-test'");
      await new Promise(resolve => setTimeout(resolve, 100));
      assert.equal(externalLinks[0], 'https://example.com/runtime-test');
      assert.match(win.webContents.getURL(), /^https:\/\/spectrapackmachines\.com\//);
      const menu = Menu.getApplicationMenu();
      const checkLeads = menu.items[3].submenu.items[2];
      await new Promise(resolve => setTimeout(resolve, 300));
      testLeads = [{ id: 'runtime-lead', assignedTo: 'test-staff', createdAt: new Date().toISOString(), nextFollowUpAt: null, status: 'new' }];
      checkLeads.click();
      await new Promise(resolve => setTimeout(resolve, 500));
      assert.equal(notices.length, 1); assert.match(notices[0].title, /New Spectra CRM lead/);
      checkLeads.click(); await new Promise(resolve => setTimeout(resolve, 300));
      assert.equal(notices.length, 1, 'unchanged leads must not repeat notifications');
      authUser = null; checkLeads.click(); await new Promise(resolve => setTimeout(resolve, 300));
      assert.equal(notices.length, 1, 'logged-out sessions must not receive alerts');
      win.close(); assert.equal(win.isDestroyed(), false); assert.equal(win.isVisible(), false);
      assert.equal(BrowserWindow.getAllWindows().length, 1);
      menu.items[0].submenu.items[0].click();
      await new Promise(resolve => setTimeout(resolve, 300));
      failNetwork = true;
      const offline = new Promise(resolve => {
        const check = () => { if (win.webContents.getURL().startsWith('file:')) { win.webContents.removeListener('did-finish-load', check); resolve(); } };
        win.webContents.on('did-finish-load', check);
      });
      menu.items[0].submenu.items[0].click();
      await offline;
      const local = await win.webContents.executeJavaScript('({title:document.title,bridge:typeof window.SpectraCRM})');
      assert.match(local.title, /Reconnect/); assert.equal(local.bridge, 'undefined');
      console.log('PASS: sandbox, native state updates, validated IPC, native notification delivery and deduplication, logout, tray close, offline recovery and bridge isolation.');
      app.quit();
    } catch (error) { console.error(error); app.exit(1); }
  });
});
require('../main.cjs');
setTimeout(() => { console.error('Runtime smoke test timed out'); app.exit(1); }, 45000).unref();
