const CHECK_INTERVAL = 4 * 60 * 60 * 1000;
const RETRY_INTERVAL = 15 * 60 * 1000;

// Only the installed NSIS app can replace itself. Portable/development runs keep
// the manual Setup flow and never download an installer in the background.
function supportsAutoUpdate(app, platform = process.platform, env = process.env) {
  return platform === 'win32' && app.isPackaged && !env.PORTABLE_EXECUTABLE_FILE;
}

function createUpdates({ updater, onState = () => {}, onReady = () => {}, now = Date.now,
  setTimer = setTimeout, clearTimer = clearTimeout }) {
  let state = { status: 'idle', version: '', percent: 0 };
  let timer, pending, started = false, stopped = false, lastCheck = -Infinity;
  let installRequested = false, installing = false;
  const announced = new Set();
  const snapshot = () => ({ ...state, installRequested });
  function change(patch) {
    if (stopped) return;
    state = { ...state, ...patch };
    onState(snapshot());
  }
  function schedule(delay) {
    clearTimer(timer);
    if (!started || stopped || state.status === 'downloaded') return;
    timer = setTimer(() => { void check(); }, delay);
    timer?.unref?.();
  }

  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.autoRunAppAfterInstall = true;
  updater.allowPrerelease = false;
  updater.allowDowngrade = false;
  updater.disableWebInstaller = true;
  // A missing old blockmap must not prevent updating an existing installation.
  // electron-updater falls back to a full download and validates its SHA-512.
  updater.on('checking-for-update', () => change({ status: 'checking', percent: 0 }));
  updater.on('update-available', info => change({ status: 'downloading', version: info.version, percent: 0 }));
  updater.on('download-progress', info => {
    const percent = Number.isFinite(info.percent) ? Math.max(0, Math.min(100, Math.floor(info.percent))) : 0;
    if (percent !== state.percent) change({ status: 'downloading', percent });
  });
  updater.on('update-not-available', () => { installRequested = false; change({ status: 'current', version: '', percent: 0 }); });
  updater.on('update-downloaded', info => {
    if (stopped) return;
    clearTimer(timer);
    change({ status: 'downloaded', version: info.version, percent: 100 });
    const first = !announced.has(info.version); announced.add(info.version);
    if (installRequested) restart();
    else if (first && !installing) onReady(snapshot());
  });
  // Never expose server/installer paths to the renderer or interrupt CRM work.
  // Keep this error listener during shutdown in case a download is still ending.
  updater.on('error', () => { installRequested = false; change({ status: 'error', percent: 0 }); schedule(RETRY_INTERVAL); });

  function check(force = false) {
    if (stopped) return Promise.resolve(snapshot());
    if (pending) return pending;
    if (state.status === 'downloaded' || state.status === 'downloading') return Promise.resolve(snapshot());
    if (!force && now() - lastCheck < 60000) return Promise.resolve(snapshot());
    clearTimer(timer);
    lastCheck = now();
    change({ status: 'checking', percent: 0 });
    pending = Promise.resolve().then(async () => {
      try {
        const result = await updater.checkForUpdates();
        // Attach immediately: an automatic download rejection must not become an
        // unhandled promise rejection when Wi-Fi disconnects during transfer.
        if (result?.downloadPromise) void result.downloadPromise.catch(() => {
          installRequested = false;
          change({ status: 'error', percent: 0 }); schedule(RETRY_INTERVAL);
        });
      } catch { installRequested = false; change({ status: 'error', percent: 0 }); }
      finally { pending = null; schedule(state.status === 'error' ? RETRY_INTERVAL : CHECK_INTERVAL); }
      return snapshot();
    });
    return pending;
  }

  function cancelInstall() { installRequested = false; change({}); }
  function restart() {
    if (stopped || installing || state.status !== 'downloaded') return false;
    installing = true; installRequested = false;
    try { updater.quitAndInstall(true, true); return true; }
    catch { installing = false; change({ status: 'error', percent: 0 }); return false; }
  }
  return {
    state: snapshot,
    check,
    async install() {
      if (stopped || installing) return false;
      installRequested = true; change({});
      if (state.status === 'downloaded') return restart();
      const result = await check(true);
      if (result.status === 'current' || result.status === 'error') { cancelInstall(); return false; }
      return true;
    },
    cancelInstall,
    start() { if (!started && !stopped) { started = true; schedule(10000); } },
    resume() { if (started && !stopped) void check(); },
    // Windows can terminate a detached installer during shutdown/logoff. Keep
    // the validated cached update for the next normal application quit instead.
    sessionEnding() { cancelInstall(); updater.autoInstallOnAppQuit = false; },
    restart,
    stop() { installRequested = false; stopped = true; clearTimer(timer); },
  };
}

function updateLabel(state) {
  if (state?.status === 'downloaded') return `Update ${state.version} ready — restart to install`;
  if (state?.status === 'downloading') return `Downloading CRM update… ${state.percent}%`;
  if (state?.status === 'checking') return 'Checking for app updates…';
  if (state?.status === 'error') return 'App update will retry when online';
  return 'App updates are automatic';
}

module.exports = { createUpdates, supportsAutoUpdate, updateLabel, CHECK_INTERVAL, RETRY_INTERVAL };
