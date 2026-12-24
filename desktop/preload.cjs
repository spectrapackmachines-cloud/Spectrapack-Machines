const { contextBridge, ipcRenderer } = require('electron');
const TRUSTED = 'https://spectrapackmachines.com';

if (location.origin === TRUSTED && process.isMainFrame) {
  let state = { deviceId: '', version: '', platform: 'desktop', foreground: false, location: 'off', notifications: true };
  const emit = (name, detail) => window.dispatchEvent(detail ? new CustomEvent(name, { detail }) : new Event(name));
  let listener;
  contextBridge.exposeInMainWorld('SpectraDesktopBridge', {
    subscribe(callback) { if (!listener && typeof callback === 'function') listener = callback; },
    async request(input) {
      if (!input || typeof input.type !== 'string') throw new Error('Invalid desktop request.');
      if (input.type === 'location_start' || input.type === 'location_stop') return ipcRenderer.invoke('crm:location', input.type === 'location_start');
      if (input.type === 'open_external') return ipcRenderer.invoke('crm:external', String(input.url || ''));
      if (input.type === 'check_update') return ipcRenderer.invoke('crm:update');
      if (input.type === 'install_update') return ipcRenderer.invoke('crm:install-update');
      if (input.type === 'cancel_update') return ipcRenderer.invoke('crm:cancel-update');
      if (input.type === 'test_alarm') return ipcRenderer.invoke('crm:test-alarm');
      if (input.type === 'push_enable' || input.type === 'push_disable') {
        const result = await ipcRenderer.invoke('crm:alerts', input.type === 'push_enable');
        state.notifications = result.enabled; listener?.({ ...state }); return result;
      }
      throw new Error('Unsupported desktop request.');
    },
  });
  ipcRenderer.on('crm:state', (_event, value) => {
    state = { ...state, ...value, platform: 'desktop' };
    listener?.({ ...state });
  });
  ipcRenderer.on('crm:location', (_event, point) => { if (state.foreground && !document.hidden) emit('spectra-native-location', point); });
  document.addEventListener('click', event => {
    if (!event.isTrusted || event.defaultPrevented || event.button !== 0) return;
    const link = event.target?.closest?.('a[href]');
    if (!link) return;
    try {
      const url = new URL(link.href);
      if (url.origin !== TRUSTED && ['https:', 'mailto:', 'tel:', 'whatsapp:'].includes(url.protocol)) {
        event.preventDefault(); void ipcRenderer.invoke('crm:external', url.href);
      }
    } catch { /* Ignore malformed links. */ }
  }, true);
  // Bridge data is frozen by Electron. Maintain the legacy mutable state in the
  // page's world while exposing only narrowly validated request functions.
  contextBridge.executeInMainWorld({ func: () => {
    const bridge = window.SpectraDesktopBridge;
    window.SpectraCRM = { state: { deviceId: '', version: '', platform: 'desktop', foreground: false, location: 'off', notifications: true }, request: bridge.request };
    bridge.subscribe(value => {
      const first = !window.SpectraCRM.state.deviceId;
      window.SpectraCRM.state = { ...value };
      window.dispatchEvent(new Event(first ? 'spectra-native-ready' : 'spectra-native-state'));
    });
  } });
  window.addEventListener('DOMContentLoaded', () => { void ipcRenderer.invoke('crm:ready'); });
}
