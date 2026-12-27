const {test}=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events'),{pathToFileURL}=require('node:url'),{join}=require('node:path');
const {createAlarms}=require('../alarms.cjs');
function fixture(validate=async()=>true){
 const handlers={},windows=[],timers=new Map(),opened=[];let n=0;
 class Window extends EventEmitter{constructor(options){super();this.options=options;this.webContents=new EventEmitter();this.webContents.mainFrame={url:pathToFileURL(join(__dirname,'..','alarm.html')).href};this.webContents.setWindowOpenHandler=()=>{};this.webContents.send=(_name,value)=>{this.state=value;};windows.push(this);}isDestroyed(){return !!this.closed;}loadFile(){queueMicrotask(()=>this.emit('ready-to-show'));return Promise.resolve();}showInactive(){}flashFrame(){}close(){this.closed=true;this.emit('closed');}}
 const alarms=createAlarms({BrowserWindow:Window,ipcMain:{handle:(name,fn)=>handlers[name]=fn},validate,onOpen:e=>opened.push(e),setTimer:(fn,ms)=>{assert.equal(ms,600000);timers.set(++n,fn);return n;},clearTimer:id=>timers.delete(id)});
 const act=(action,id,spoof=false)=>{const win=windows.at(-1);return handlers['alarm:action']({sender:spoof?{}:win.webContents,senderFrame:win.webContents.mainFrame},{action,id});};
 return {alarms,windows,timers,opened,act};
}
const event={id:'due:test',leadId:'lead-id',userId:'staff',followUp:'2026-12-08T04:30:00Z'};
test('alarm is sandboxed, contains no customer data, and rejects foreign senders',async()=>{const f=fixture();f.alarms.add(event);await Promise.resolve();assert.equal(f.windows.length,1);assert.equal(f.windows[0].options.webPreferences.sandbox,true);assert.equal(f.windows[0].options.webPreferences.nodeIntegration,false);assert.deepEqual(f.windows[0].state.items,[{id:event.id,followUp:event.followUp}]);assert.equal(await f.act('open',event.id,true),false);assert.equal(await f.act('open',event.id),true);assert.equal(f.opened.length,1);});
test('snooze revalidates and rescheduled/closed leads do not ring',async()=>{const f=fixture(async()=>false);f.alarms.add(event);await f.act('snooze',event.id);assert.equal(f.timers.size,1);await [...f.timers.values()][0]();assert.equal(f.windows.length,1);});
test('logout or alert pause cancels snoozes and in-flight validation',async()=>{let finish;const f=fixture(()=>new Promise(resolve=>finish=resolve));f.alarms.add(event);await f.act('snooze',event.id);const ringing=[...f.timers.values()][0]();f.alarms.clear();finish(true);await ringing;assert.equal(f.windows.length,1);});
test('duplicate alarms are suppressed and stale visible alarms are removed',async()=>{const f=fixture();f.alarms.add(event);f.alarms.add(event);assert.equal(f.windows.length,1);f.alarms.reconcile(()=>false);assert.equal(f.windows[0].closed,true);});
