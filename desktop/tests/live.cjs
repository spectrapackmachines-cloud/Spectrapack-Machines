const { app } = require('electron');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const profile = join(__dirname, '..', '..', '.tmp', 'desktop-live-check', String(process.pid));
mkdirSync(profile, { recursive: true }); app.setPath('userData', profile);
app.once('browser-window-created', (_event, win) => {
  win.webContents.on('did-finish-load', async () => {
    try {
      const result = await win.webContents.executeJavaScript('({title:document.title,heading:document.querySelector("h1")?.textContent,native:typeof window.SpectraCRM?.request,platform:window.SpectraCRM?.state.platform})');
      const report = { url: win.webContents.getURL(), visible: win.isVisible(), ...result };
      console.log(JSON.stringify(report)); writeFileSync(join(profile, 'result.json'), JSON.stringify(report, null, 2));
    } catch (error) { console.error(error.message); }
  });
});
require('../main.cjs');
setTimeout(() => app.quit(), 180000).unref();
