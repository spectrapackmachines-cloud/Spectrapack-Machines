const { app, BrowserWindow, Menu, Tray, Notification, dialog, shell, session, ipcMain, powerMonitor, nativeImage, screen } = require('electron');
const { readFileSync, writeFileSync, renameSync } = require('node:fs');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { ORIGIN, HOME, trustedUrl, externalUrl, safeFilename } = require('./policy.cjs');
const { snapshotOf, diffNotifications, fetchWorkspace, createAlertReader } = require('./notifications.cjs');
const {createAlarms}=require('./alarms.cjs');
const {createUpdates,supportsAutoUpdate,updateLabel}=require('./updates.cjs');
const {prepareCrmSession}=require('./refresh.cjs');

app.setAppUserModelId('com.spectrapackmachines.crm.desktop');
const icon = join(__dirname, 'icon.ico');
let win, tray, crmSession, settings, settingsPath;
let quitting = false, polling = false, timer, connectionTimer, generation = 0;
let previous = null, reminded = {}, activeUser = null;
let alarms;
let updates;
const alertReader=createAlertReader(fetchJson);
let nextReleaseCheck=0;
let locationWanted = false, locationApproved = false, locationStatus = 'off', locationProcess, locationTimer, locationGeneration = 0;
let pollStatus = 'Sign in to receive lead alerts';
const visibleNotifications = new Set();

function save() {
  try {
    writeFileSync(`${settingsPath}.tmp`, JSON.stringify(settings), { mode: 0o600 });
    renameSync(`${settingsPath}.tmp`, settingsPath);
  } catch { /* A read-only profile must not prevent CRM use. */ }
}

function sendState() {
  if (!win || win.isDestroyed() || !trustedUrl(win.webContents.getURL())) return;
  win.webContents.send('crm:state', {
    deviceId: settings.deviceId, version: app.getVersion(), platform: 'desktop',
    foreground: win.isVisible() && win.isFocused() && !win.isMinimized(),
    notifications: settings.alerts, directUpdate: !!updates,
    location: locationStatus,
    update: updates?.state() || { status: 'manual', version: '', percent: 0 },
  });
}

function showWindow() {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus(); sendState();
}

function load(url = HOME) {
  if (!win || win.isDestroyed() || !trustedUrl(url)) return;
  void win.loadURL(url).catch(() => {
    if (win && !win.isDestroyed()) void win.loadFile(join(__dirname, 'offline.html'));
  });
}

function clearNotices() {
  alarms?.clear();
  for (const notice of visibleNotifications) notice.close();
  visibleNotifications.clear();
}

function resetAccount() {
  updates?.cancelInstall();
  locationWanted = false; locationApproved = false; pauseLocation();
  generation++; alertReader.clear(); activeUser = null; previous = null; reminded = {}; clearNotices();
  pollStatus = 'Sign in to receive lead alerts'; refreshTray(); sendState();
}

function pauseLocation() {
  locationGeneration++; clearTimeout(locationTimer); locationTimer = null;
  if (locationProcess) { locationProcess.kill(); locationProcess = null; }
  locationStatus = 'off';
}

function syncLocation() {
  if (!locationWanted || !locationApproved || !win?.isFocused() || !win.isVisible() || win.isMinimized()) { pauseLocation(); sendState(); return; }
  if (locationProcess || locationTimer) return;
  const token = locationGeneration;
  const helper = app.isPackaged ? join(process.resourcesPath, 'app.asar.unpacked', 'location.ps1') : join(__dirname, 'location.ps1');
  locationProcess = execFile('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', helper], { windowsHide: true, timeout: 20000, maxBuffer: 4000 }, (error, output) => {
    if (token !== locationGeneration) return;
    locationProcess = null;
    if (!locationWanted || !win.isFocused()) { pauseLocation(); sendState(); return; }
    try {
      const point = JSON.parse(output.trim());
      const age = Date.now() - Date.parse(point.capturedAt);
      if (error || !Number.isFinite(point.latitude) || Math.abs(point.latitude) > 90 || !Number.isFinite(point.longitude) || Math.abs(point.longitude) > 180 || !Number.isFinite(point.accuracy) || point.accuracy < 0 || point.accuracy > 10000 || !Number.isFinite(age) || age < -60000 || age > 120000) {
        locationStatus = point.error === 'denied' ? 'denied' : 'unavailable';
      } else { locationStatus = 'on'; win.webContents.send('crm:location', point); }
    } catch { locationStatus = 'unavailable'; }
    sendState();
    locationTimer = setTimeout(() => { locationTimer = null; syncLocation(); }, 45000);
  });
}

async function setLocation(enabled) {
  const requestEpoch = generation;
  if (!enabled) { locationWanted = false; pauseLocation(); sendState(); return { location: 'off' }; }
  if (!win.isFocused()) return { location: 'off' };
  if (!locationApproved) {
    const answer = await dialog.showMessageBox(win, { type: 'question', title: 'Share work location?', message: 'Allow Spectra CRM to use Windows Location Services?', detail: 'Location is shared with the developer owner only while this CRM window is in the foreground and sharing is enabled. You can switch it off in CRM. Windows Location Services must be available on this computer.', buttons: ['Allow while using CRM', 'Cancel'], defaultId: 1, cancelId: 1 });
    if (answer.response !== 0) { locationStatus = 'denied'; sendState(); return { location: 'denied' }; }
    if (requestEpoch !== generation || !trustedUrl(win.webContents.getURL())) return { location: 'off' };
    locationApproved = true;
  }
  locationWanted = true; syncLocation(); return { location: locationStatus };
}

async function openExternal(url) {
  if (!externalUrl(url)) return { opened: false };
  try { await shell.openExternal(url); return { opened: true }; }
  catch { return { opened: false }; }
}

function refreshTray() {
  if (!tray) return;
  tray.setToolTip(`Spectra CRM — ${pollStatus}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Spectra CRM', click: showWindow },
    { label: pollStatus, enabled: false },
    { type: 'separator' },
    { label: 'Lead & follow-up notifications', type: 'checkbox', checked: settings.alerts, click: item => setAlerts(item.checked) },
    { label: 'Start with Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: item => setStartup(item.checked) },
    { label: 'Check for leads now', click: () => void poll() },
    { label: 'Test Windows notification', click: testNotification },
    { type: 'separator' },
    { label: updates ? updateLabel(updates.state()) : 'App updates', click: () => void showUpdates() },
    { label: 'Quit Spectra CRM', click: () => app.quit() },
  ]));
}

function setAlerts(enabled) {
  settings.alerts = !!enabled; generation++;
  clearNotices(); save(); sendState();
  pollStatus = settings.alerts ? 'Checking for lead alerts…' : 'Notifications paused';
  refreshTray(); if (settings.alerts) void poll();
}

function setStartup(enabled) {
  // Installed app paths are stable. Portable apps can move, so auto-start is disabled there.
  if (process.env.PORTABLE_EXECUTABLE_FILE || !app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: enabled, args: ['--background'] });
  refreshTray();
}

function notify(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const notice = new Notification({ title, body, icon, silent: false });
  visibleNotifications.add(notice);
  notice.on('click', onClick || showWindow);
  notice.on('close', () => visibleNotifications.delete(notice));
  notice.on('failed', () => { visibleNotifications.delete(notice); pollStatus = 'Check Windows notification settings'; refreshTray(); });
  notice.show();
}

function testNotification() {
  notify('Spectra CRM notifications', 'Lead alerts appear here while CRM is running, including in the system tray.');
}

async function fetchJson(path) {
  const response = await crmSession.fetch(`${ORIGIN}${path}`, {
    credentials: 'include', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  if (response.status === 401 || response.status === 403) {
    const error = new Error('Sign in required'); error.auth = true; throw error;
  }
  if (!response.ok) { const error = new Error('CRM is unavailable'); error.status = response.status; throw error; }
  return response.json();
}

async function poll() {
  if (polling || !crmSession || !settings.alerts || quitting) return;
  polling = true;
  const token = generation;
  try {
    const workspace = await alertReader.read();
    if (token !== generation || quitting) return;
    if (!workspace) { resetAccount(); return; }
    if (activeUser !== workspace.viewer.userId) {
      if (activeUser) updates?.cancelInstall();
      clearNotices(); previous = null; reminded = {}; activeUser = workspace.viewer.userId;
    }
    const current = snapshotOf(workspace);
    alarms?.reconcile(event=>event.id.startsWith('test:')||event.userId===current.userId&&current.leads[event.leadId]?.assignedTo===current.userId&&current.leads[event.leadId]?.followUp===event.followUp&&!['won','lost','spam'].includes(current.leads[event.leadId]?.status));
    const delta = diffNotifications(previous, current, Date.now(), reminded);
    previous = current; reminded = delta.reminded;
    pollStatus = 'Lead alerts connected · checks every 30 seconds'; refreshTray();
    for(const event of delta.events.filter(e=>e.id.startsWith('due:')))alarms?.add({...event,followUp:current.leads[event.leadId].followUp,userId:activeUser});
    const ordinary=delta.events.filter(e=>!e.id.startsWith('due:'));
    if (ordinary.length) {
      // A single generic summary avoids a burst of customer details on the lock screen.
      const title = ordinary.length === 1 ? ordinary[0].title : `${ordinary.length} CRM updates`;
      const ownerId = activeUser;
      notify(title, ordinary.length === 1 && ordinary[0].body || 'Open CRM to review new leads and assignments.', () => {
        // Never act on a toast from a previously signed-in account.
        if (activeUser !== ownerId) return;
        showWindow(); load(`${ORIGIN}/admin/leads${ordinary.length === 1 ? `?lead=${encodeURIComponent(ordinary[0].leadId)}` : ''}`);
      });
    }
    try {
      if(Date.now()<nextReleaseCheck)return;nextReleaseCheck=Date.now()+15*60*1000;
      const release=await fetchJson('/api/crm/release');
      if(token===generation&&typeof release.id==='string'&&settings.releaseSeen?.[activeUser]!==release.id){
        settings.releaseSeen={...(settings.releaseSeen||{}),[activeUser]:release.id};save();
        notify('Spectra CRM has been updated',String(release.notes||'Open CRM to view the latest improvements.'),()=>{if(activeUser!==workspace.viewer.userId)return;showWindow();load(`${ORIGIN}/admin/mobile?tab=profile`);});
      }
    } catch { /* Release checks must not interrupt lead alerts. */ }
  } catch (error) {
    if (token !== generation) return;
    if (error.auth) resetAccount();
    else { pollStatus = 'Alerts reconnecting · check internet'; refreshTray(); }
  } finally { polling = false; }
}

function trustedSender(event) {
  return win && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame
    && trustedUrl(event.senderFrame.url);
}

function installMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Workspace', submenu: [
      { label: 'Dashboard', accelerator: 'CmdOrCtrl+1', click: () => load(`${ORIGIN}/admin`) },
      { label: 'Sales CRM', accelerator: 'CmdOrCtrl+2', click: () => load(`${ORIGIN}/admin/leads`) },
      { label: 'App workspace', click: () => load(`${ORIGIN}/admin/mobile?tab=workspace`) },
      { type: 'separator' },
      { label: 'Back', accelerator: 'Alt+Left', click: () => { if (win.webContents.navigationHistory.canGoBack()) win.webContents.navigationHistory.goBack(); } },
      { label: 'Forward', accelerator: 'Alt+Right', click: () => { if (win.webContents.navigationHistory.canGoForward()) win.webContents.navigationHistory.goForward(); } },
      { label: 'Reload latest CRM', accelerator: 'CmdOrCtrl+R', click: () => trustedUrl(win.webContents.getURL()) ? win.webContents.reloadIgnoringCache() : load() },
      { label: 'Print', accelerator: 'CmdOrCtrl+P', click: () => win.webContents.print({}) },
      { type: 'separator' },
      { label: 'Hide to system tray', accelerator: 'Alt+F4', click: () => win.close() },
      { label: 'Quit Spectra CRM', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
    ] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    { label: 'Notifications', submenu: [
      { label: 'Enable lead alerts', click: () => setAlerts(true) },
      { label: 'Pause lead alerts', click: () => setAlerts(false) },
      { label: 'Check for leads now', click: () => void poll() },
      { label: 'Test Windows notification', click: testNotification },
      { label: 'Start with Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
        enabled: app.isPackaged && !process.env.PORTABLE_EXECUTABLE_FILE, click: item => setStartup(item.checked) },
    ] },
    { label: 'Help', submenu: [
      { label: 'About Spectra CRM', click: () => void dialog.showMessageBox(win, { type: 'info', title: 'Spectra CRM', message: `Spectra CRM Desktop ${app.getVersion()}`, detail: 'The live staff and admin workspace.\n\nClose the window to keep lead alerts running in the system tray. Use Quit to stop the app. Notifications require internet and an active login; Windows Do Not Disturb may silence banners.\n\nPhone and WhatsApp links use installed apps. Location sharing is optional and stops when this window loses focus.' }) },
      { label: 'App updates', click: () => void showUpdates() },
    ] },
  ]));
}

async function showUpdates(quiet = false) {
  if (updates) {
    const state = await updates.check(true);
    if (quiet) return { opened: false };
    const ready = state.status === 'downloaded';
    const message = ready ? `Spectra CRM ${state.version} is ready to install`
      : state.status === 'current' ? `Desktop ${app.getVersion()} is up to date`
      : state.status === 'error' ? 'Could not check for app updates'
      : 'CRM update is downloading in the background';
    const result = await dialog.showMessageBox(win, { type: 'info', title: 'Spectra CRM updates', message,
      detail: ready ? 'Save your current work, then restart to install. You can also keep working; the update installs automatically when you choose Quit Spectra CRM. Your login profile is retained.'
        : 'Installed Windows apps check automatically on launch, after reconnecting and every four hours. Updates download in the background and install when you choose Quit Spectra CRM. Closing the window keeps CRM running in the tray. Check your internet connection if an update is waiting to retry.',
      buttons: ready ? ['Restart and install', 'Keep working'] : ['OK'], defaultId: ready ? 1 : 0, cancelId: ready ? 1 : 0 });
    if (ready && result.response === 0) updates.restart();
    return { opened: true, update: updates.state() };
  }
  if (!app.isPackaged) {
    if (!quiet) await dialog.showMessageBox(win, { type: 'info', title: 'Spectra CRM updates', message: 'Automatic updates are available in the installed Windows app.' });
    return { opened: !quiet };
  }
  try {
    const response = await fetch(`${ORIGIN}/downloads/desktop-release.json`, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!response.ok) throw new Error('Update manifest unavailable');
    const release = await response.json();
    const valid = /^\d+\.\d+\.\d+$/.test(release.versionName || '') && (release.url === `${ORIGIN}/downloads/desktop/Spectra-CRM-Desktop-${release.versionName}-x64-Setup.exe` || /^https:\/\/github\.com\/spectrapackmachines-cloud\/Spectrapack-Machines\/releases\/download\/[\w.-]+\/Spectra-CRM-Desktop-[\d.]+-x64-Setup\.exe$/.test(release.url || ''));
    if (!valid) throw new Error('Invalid update manifest');
    const newer = release.versionName.split('.').reduce((result, value, index) => result || Math.sign(Number(value) - Number(app.getVersion().split('.')[index])), 0) > 0;
    if (quiet && !newer) return { opened: false };
    const result = await dialog.showMessageBox(win, { type: 'info', title: 'Spectra CRM updates', message: newer ? `Spectra CRM ${release.versionName} is available` : `Desktop ${app.getVersion()} is up to date`, detail: `${release.notes || 'CRM screens update automatically.'}\n\nInstall the Setup once to enable automatic Windows updates. Portable apps require a manual download. Your login profile is retained.`, buttons: newer ? ['Download update', 'Later'] : ['OK'], defaultId: 0, cancelId: newer ? 1 : 0 });
    if (newer && result.response === 0) await shell.openExternal(release.url);
  } catch {
    if (!quiet) await dialog.showMessageBox(win, { type: 'info', title: 'Spectra CRM updates', message: `Desktop version ${app.getVersion()}`, detail: 'Could not check for updates. Check your internet connection and try again. CRM screens update automatically from the live website.' });
  }
  return { opened: true };
}

async function createWindow() {
  settingsPath = join(app.getPath('userData'), 'desktop-settings.json');
  try { settings = JSON.parse(readFileSync(settingsPath, 'utf8')); } catch { settings = {}; }
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) settings = {};
  if (!/^[a-f0-9-]{36}$/i.test(settings.deviceId || '')) settings.deviceId = randomUUID();
  if (typeof settings.alerts !== 'boolean') settings.alerts = true;
  save();
  crmSession = session.fromPartition('persist:spectra-crm');
  await prepareCrmSession(crmSession, settings, app.getVersion(), save);
  // Native foreground location uses the explicit dialog above, not web permissions.
  crmSession.setPermissionCheckHandler((contents, permission, origin) =>
    permission === 'clipboard-sanitized-write' && contents === win?.webContents && trustedUrl(origin) && win.isFocused());
  crmSession.setPermissionRequestHandler((contents, permission, callback, details) =>
    callback(permission === 'clipboard-sanitized-write' && contents === win?.webContents && trustedUrl(details.requestingUrl) && win.isFocused()));
  const area = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    title: 'Spectra CRM', icon, width: Math.min(1440, area.width), height: Math.min(960, area.height),
    minWidth: Math.min(1000, area.width), minHeight: Math.min(700, area.height),
    backgroundColor: '#f4f6fa', show: false,
    webPreferences: { session: crmSession, preload: join(__dirname, 'preload.cjs'), nodeIntegration: false,
      contextIsolation: true, sandbox: true, webSecurity: true, webviewTag: false, navigateOnDragDrop: false,
      backgroundThrottling: false, devTools: !app.isPackaged, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.webContents.setUserAgent(`${win.webContents.getUserAgent()} SpectraDesktop/${app.getVersion()}`);
  win.on('page-title-updated', event => { event.preventDefault(); win.setTitle('Spectra CRM'); });
  win.on('ready-to-show', () => { if (!process.argv.includes('--background')) showWindow(); });
  win.on('close', event => { if (!quitting) { event.preventDefault(); win.hide(); sendState(); } });
  win.on('session-end', () => updates?.sessionEnding());
  for (const event of ['focus', 'blur', 'show', 'hide', 'minimize', 'restore']) win.on(event, () => { syncLocation(); sendState(); });
  win.webContents.on('did-start-navigation', (_event, url, inPlace, mainFrame) => {
    if (mainFrame && !inPlace) {
      updates?.cancelInstall();
      locationWanted = false; pauseLocation(); clearTimeout(connectionTimer);
      if (trustedUrl(url)) connectionTimer = setTimeout(() => {
        win.webContents.stop(); void win.loadFile(join(__dirname, 'offline.html')).catch(() => undefined);
      }, 25000);
    }
  });
  win.webContents.on('will-attach-webview', event => event.preventDefault());
  const guard = (event, url, userNavigation = false) => {
    if (trustedUrl(url)) return;
    event.preventDefault();
    // Redirects are never handed to the OS; user-initiated links may use safe protocols.
    if (userNavigation) void openExternal(url);
  };
  win.webContents.on('will-navigate', (event, url) => guard(event, url, true));
  win.webContents.on('will-redirect', (event, url) => guard(event, url));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (trustedUrl(url) && /^\/admin(?:\/|$)/.test(new URL(url).pathname)) load(url);
    else void openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('did-navigate', (_event, url) => {
    if (trustedUrl(url) && new URL(url).pathname.startsWith('/admin/login')) resetAccount();
    sendState();
  });
  win.webContents.on('did-finish-load', () => { clearTimeout(connectionTimer); sendState(); void poll(); });
  win.webContents.on('did-fail-load', (_event, code, _description, url, mainFrame) => {
    if (mainFrame && code !== -3 && trustedUrl(url)) void win.loadFile(join(__dirname, 'offline.html'));
  });
  win.webContents.on('render-process-gone', () => { resetAccount(); void win.loadFile(join(__dirname, 'offline.html')); });
  // Invalidate in-flight notifications as soon as login cookies change or logout begins.
  crmSession.cookies.on('changed', (_event, cookie, cause, removed) => {
    // NextAuth rotates the cookie on session reads; replacement is not logout.
    if (removed && cause !== 'overwrite' && /next-auth\.session-token/.test(cookie.name)) resetAccount();
  });
  crmSession.webRequest.onBeforeRequest({ urls: [`${ORIGIN}/api/auth/signout*`] }, (_details, callback) => { resetAccount(); callback({}); });
  crmSession.on('will-download', async (event, item, contents) => {
    const url = item.getURL();
    if (contents !== win.webContents || (!trustedUrl(url) && !url.startsWith(`blob:${ORIGIN}/`))) { event.preventDefault(); return; }
    item.setSaveDialogOptions({ title: 'Save CRM export', defaultPath: join(app.getPath('downloads'), safeFilename(item.getFilename())) });
    item.on('done', (_event, state) => {
      if (state === 'completed') notify('CRM file saved', 'Your export has been saved to the location you selected.', () => shell.showItemInFolder(item.getSavePath()));
      else if (state === 'interrupted') void dialog.showMessageBox(win, { type: 'error', message: 'Download interrupted. Check your connection and export again.' });
    });
  });
  ipcMain.handle('crm:ready', event => { if (trustedSender(event)) sendState(); });
  ipcMain.handle('crm:external', (event, url) => trustedSender(event) ? openExternal(url) : { opened: false });
  ipcMain.handle('crm:alerts', (event, enabled) => { if (!trustedSender(event) || typeof enabled !== 'boolean') return { enabled: false }; setAlerts(enabled); return { enabled: settings.alerts }; });
  ipcMain.handle('crm:location', (event, enabled) => trustedSender(event) && typeof enabled === 'boolean' ? setLocation(enabled) : { location: 'off' });
  ipcMain.handle('crm:update', event => trustedSender(event) ? showUpdates() : { opened: false });
  ipcMain.handle('crm:install-update', async event => {
    if (!trustedSender(event) || !win.isFocused() || !win.isVisible() || !updates) return {opened:false};
    return {opened:true, started:await updates.install(), update:updates.state()};
  });
  ipcMain.handle('crm:cancel-update', event => {
    if (!trustedSender(event) || !updates) return {opened:false};
    updates.cancelInstall(); return {opened:true, update:updates.state()};
  });
  ipcMain.handle('crm:test-alarm',event=>{if(!trustedSender(event))return {opened:false};alarms?.add({id:`test:${Date.now()}`,leadId:'',followUp:new Date().toISOString(),userId:activeUser});return {opened:true};});
  tray = new Tray(nativeImage.createFromPath(icon)); tray.on('double-click', showWindow); refreshTray();
  installMenu(); load();
  alarms=createAlarms({BrowserWindow,ipcMain,icon,onOpen:event=>{if(event.userId!==activeUser)return;showWindow();load(`${ORIGIN}/admin/leads${event.leadId?`?lead=${encodeURIComponent(event.leadId)}`:''}`);},validate:async event=>{if(event.userId!==activeUser||!settings.alerts)return false;const data=await fetchWorkspace(fetchJson);return data?.viewer.userId===activeUser&&data.leads.some(l=>l.id===event.leadId&&l.assignedTo===activeUser&&l.nextFollowUpAt===event.followUp&&!['won','lost','spam'].includes(l.status));}});
  if (supportsAutoUpdate(app)) {
    updates=createUpdates({updater:require('electron-updater').autoUpdater,
      onState:()=>{refreshTray();sendState();},
      onReady:state=>notify('Spectra CRM update ready',`Version ${state.version} has downloaded. Use Quit Spectra CRM to install, or click to restart after saving your work.`,()=>{showWindow();void showUpdates();})});
    updates.start();refreshTray();sendState();
  } else if (app.isPackaged) setTimeout(() => void showUpdates(true), 10000).unref();
  if (!process.argv.includes('--background')) showWindow();
  timer = setInterval(() => void poll(), 30000);
  powerMonitor.on('resume', () => {void poll();updates?.resume();});
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWindow);
  app.on('before-quit', () => { quitting = true; generation++; updates?.stop(); pauseLocation(); clearInterval(timer); clearTimeout(connectionTimer); clearNotices(); });
  app.on('window-all-closed', () => { if (quitting) app.quit(); });
  app.whenReady().then(createWindow).catch(error => { dialog.showErrorBox('Spectra CRM could not start', error.message); app.quit(); });
}
