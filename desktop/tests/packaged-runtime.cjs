// Import the updater from the built ASAR using Electron's real ASAR filesystem,
// without loading the production CRM, signing in, downloading or installing.
const {app} = require('electron');
const {join} = require('node:path');
const assert = require('node:assert/strict');
app.whenReady().then(() => {
  try {
    const archive=join(__dirname,'..','..','artifacts','desktop','win-unpacked','resources','app.asar');
    const {autoUpdater}=require(join(archive,'node_modules','electron-updater'));
    assert.equal(typeof autoUpdater.checkForUpdates,'function');
    assert.equal(typeof autoUpdater.quitAndInstall,'function');
    assert.equal(typeof autoUpdater.on,'function');
    assert.equal(require(join(archive,'node_modules','electron-updater','package.json')).version,'6.8.11');
    const {createUpdates}=require(join(archive,'updates.cjs'));
    assert.equal(typeof createUpdates,'function');
    console.log('PASS: real Electron imports packaged electron-updater and its dependencies from the built ASAR; no update request or installation performed.');
    app.exit(0);
  } catch(error) { console.error(error);app.exit(1); }
});
setTimeout(()=>{console.error('Packaged import timed out');app.exit(1);},15000).unref();
