const {contextBridge,ipcRenderer}=require('electron');
if(process.isMainFrame&&location.protocol==='file:'){
  contextBridge.exposeInMainWorld('crmAlarm',{
    subscribe(callback){if(typeof callback==='function')ipcRenderer.on('alarm:state',(_event,value)=>callback(value));},
    act(action,id){if(!['open','dismiss','snooze'].includes(action)||typeof id!=='string')return Promise.resolve(false);return ipcRenderer.invoke('alarm:action',{action,id});},
  });
}
