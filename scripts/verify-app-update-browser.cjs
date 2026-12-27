const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const {build}=require('esbuild');
const toolsRoot=process.env.CRM_BROWSER_TOOLS || path.resolve('../../.tmp/lead-temperature-browser/node_modules');
const {chromium}=require(path.join(toolsRoot,'playwright'));
const root=process.cwd(),output=path.resolve('.tmp/app-update-browser');
const manifests=Object.fromEntries(['desktop','android'].map(platform=>{const value=require(`../public/downloads/${platform}-release.json`);return [platform,{...value,id:`${platform}-${value.versionName}`,platform}];}));
async function main(){
  await fs.mkdir(output,{recursive:true});
  await fs.writeFile(path.join(output,'fixture.tsx'),`import React from 'react';import{createRoot}from'react-dom/client';import Notice from '${path.join(root,'src/components/admin/AppUpdateNotice').replaceAll('\\','/')}';import '${path.join(root,'src/app/globals.css').replaceAll('\\','/')}';const root=createRoot(document.getElementById('root'));window.__render=()=>root.render(<Notice/>);window.__render();`);
  await build({entryPoints:[path.join(output,'fixture.tsx')],outfile:path.join(output,'fixture.js'),bundle:true,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"development"'},alias:{'@':path.join(root,'src')},plugins:[{name:'fixture-session',setup(builder){
    builder.onResolve({filter:/^(next-auth\/react|next\/navigation)$/},args=>({path:args.path,namespace:'fixture'}));
    builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='next-auth/react'?`export const useSession=()=>window.__session;`:`export const usePathname=()=>location.pathname;`,loader:'js'}));
  }}],logLevel:'silent'});
  const server=http.createServer(async(req,res)=>{
    if(req.url==='/favicon.ico'){res.writeHead(204);return res.end();}
    const asset=['/fixture.js','/fixture.css'].includes(req.url)?req.url.slice(1):null;
    res.setHeader('Content-Type',asset?asset.endsWith('.css')?'text/css':'application/javascript':'text/html');
    res.end(asset?await fs.readFile(path.join(output,asset)):'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>App update fixture</title><link rel="stylesheet" href="/fixture.css"></head><body><main><h1>CRM workspace</h1><button id="background-action">Continue CRM work</button></main><div id="root"></div><script src="/fixture.js"></script></body></html>');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[],results=[];
  async function fixture({platform='desktop',version=platform==='desktop'?'1.3.0':'1.5.1',legacy=false,native=true,directUpdate=false,infoOnly=false,rejectDirect=false,forged=false,offline=false,storageBlocked=false}={}){
    const context=await browser.newContext({viewport:{width:1440,height:1000},userAgent:platform==='browser'?'Mozilla Windows Chrome':`Mozilla ${platform==='desktop'?'SpectraDesktop':'SpectraCRM'}/${version}`});
    await context.addInitScript(({platform,version,legacy,native,directUpdate,infoOnly,rejectDirect,storageBlocked})=>{
      window.__session={status:'authenticated',data:{user:{id:'fixture-staff',role:'staff'}}};
      window.__requests=[];window.__opened=[];
      window.open=url=>{window.__opened.push(url);return null;};
      if(native&&platform!=='browser')window.SpectraCRM={state:{platform,version,directUpdate,deviceId:'fixture-device',foreground:true,notifications:false,location:'off',update:{status:'idle',version:'',percent:0}},request:async input=>{window.__requests.push(input);if(input.type==='install_update'&&rejectDirect)throw Error('Unsupported phone action.');if(input.type==='check_update'&&legacy)throw Error('Old client');if(input.type==='cancel_update'){window.SpectraCRM.state.update.installRequested=false;window.dispatchEvent(new Event('spectra-native-state'));}return {opened:true};}};
      if(infoOnly && window.SpectraCRM)delete window.SpectraCRM.state.update;
      if(storageBlocked)Object.defineProperty(window,'localStorage',{get(){throw Error('Fixture storage denied');}});
    },{platform,version,legacy,native,directUpdate,infoOnly,rejectDirect,storageBlocked});
    const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error'&&!/Failed to load resource|ERR_FAILED/.test(message.text()))errors.push(message.text());});
    let requests=0;
    await page.route('**/api/crm/release',async route=>{requests++;await route.fulfill({status:offline&&requests===1?503:200,contentType:'application/json',body:JSON.stringify({releases:forged?{...manifests,desktop:{...manifests.desktop,url:'https://attacker.invalid/update.exe'}}:manifests})});});
    await page.goto(origin+'/admin/leads');
    return {context,page,requests:()=>requests,notice:page.getByRole('dialog',{name:/Spectra CRM/})};
  }
  try{
    const desktop=await fixture();await desktop.notice.waitFor();
    await desktop.page.getByRole('button',{name:'Update now',exact:true}).click();
    assert.equal((await desktop.page.evaluate(()=>window.__requests))[0].type,'check_update');
    await desktop.page.evaluate(()=>{window.SpectraCRM.state.update={status:'downloading',percent:41,version:'1.4.0'};window.dispatchEvent(new Event('spectra-native-state'));});
    await desktop.page.getByRole('progressbar').waitFor();assert.equal(await desktop.page.getByRole('progressbar').getAttribute('value'),'41');
    assert.equal(await desktop.page.getByRole('button',{name:'Downloading…',exact:true}).isDisabled(),true);
    await desktop.page.evaluate(()=>{window.SpectraCRM.state.update={status:'downloaded',percent:100,version:'1.4.0'};window.dispatchEvent(new Event('spectra-native-state'));});
    await desktop.page.getByRole('button',{name:'Restart and install',exact:true}).focus();
    await desktop.page.keyboard.press('Tab');assert.equal(await desktop.page.getByRole('button',{name:'Remind me later',exact:true}).evaluate(element=>element===document.activeElement),true);
    await desktop.page.keyboard.press('Shift+Tab');await desktop.page.keyboard.press('Enter');
    for(const width of [320,768,1024,1440]){
      await desktop.page.setViewportSize({width,height:1000});
      const box=await desktop.notice.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1,`Popup fits ${width}px`);
      assert.ok(await desktop.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await desktop.page.screenshot({path:path.join(output,'windows-update.png')});
    await desktop.page.keyboard.press('Escape');await desktop.notice.waitFor({state:'detached'});
    await desktop.page.reload();await desktop.page.waitForTimeout(200);assert.equal(await desktop.notice.count(),0);
    await desktop.page.evaluate(()=>{window.__session={status:'authenticated',data:{user:{id:'second-user',role:'admin'}}};window.__render();});
    await desktop.notice.waitFor();
    await desktop.page.evaluate(()=>{window.__session={status:'unauthenticated',data:null};window.__render();});await desktop.notice.waitFor({state:'detached'});
    await desktop.context.close();results.push('Windows: check/update, download progress, restart, keyboard access, all four widths, per-user snooze and logout');

    const old=await fixture({version:'1.2.2',legacy:true});await old.notice.waitFor();await old.page.getByRole('button',{name:'Update now',exact:true}).click();
    await old.page.waitForFunction(()=>window.__requests.length===2);
    const oldRequests=await old.page.evaluate(()=>window.__requests);assert.equal(oldRequests[1].type,'open_external');assert.equal(oldRequests[1].url,manifests.desktop.url);await old.context.close();
    results.push('Older Windows clients: official Setup fallback through their existing bridge');

    const portable=await fixture({version:'1.0.0',infoOnly:true});await portable.notice.waitFor();
    const setup=portable.page.getByRole('button',{name:'Download Windows Setup',exact:true});await setup.click();
    assert.deepEqual((await portable.page.evaluate(()=>window.__requests)).map(input=>input.type),['open_external']);
    assert.equal((await portable.page.evaluate(()=>window.__requests))[0].url,manifests.desktop.url);
    assert.equal(await setup.isEnabled(),true);
    await portable.page.getByRole('status').filter({hasText:'Quit the old portable app'}).waitFor();
    await portable.context.close();results.push('Windows 1.0.0 opens the Setup directly instead of waiting on its informational check_update dialog');

    const android=await fixture({platform:'android'});await android.notice.waitFor();
    assert.equal(await android.page.getByRole('link',{name:'Download Android APK directly'}).getAttribute('href'),manifests.android.url);
    await android.page.getByRole('button',{name:'Update now',exact:true}).click();assert.equal((await android.page.evaluate(()=>window.__requests))[0].type,'check_update');
    await android.page.setViewportSize({width:320,height:800});await android.page.screenshot({path:path.join(output,'android-update.png')});await android.context.close();
    results.push('Android: correct APK/version and existing native download/install prompt');

    for(const options of [{platform:'desktop',version:manifests.desktop.versionName},{platform:'desktop',version:'1.10.0'},{platform:'android',version:manifests.android.versionName},{platform:'browser'},{forged:true}]){
      const current=await fixture(options);await current.page.waitForTimeout(250);assert.equal(await current.notice.count(),0,JSON.stringify(options));await current.context.close();
    }
    results.push('No unnecessary prompt for current/newer apps, ordinary browsers or forged download URLs');

    const recovery=await fixture({offline:true,storageBlocked:true});await recovery.page.waitForTimeout(200);assert.equal(await recovery.notice.count(),0);
    await recovery.page.evaluate(()=>window.dispatchEvent(new Event('online')));await recovery.notice.waitFor();
    await recovery.page.getByRole('button',{name:'Remind me later',exact:true}).click();await recovery.page.evaluate(()=>window.dispatchEvent(new Event('online')));await recovery.page.waitForTimeout(200);assert.equal(await recovery.notice.count(),0);await recovery.context.close();
    results.push('Reconnect retry and snooze work even when browser storage is blocked');
    const direct=await fixture({directUpdate:true});await direct.notice.waitFor();
    await direct.page.getByRole('button',{name:'Update and restart',exact:true}).click();
    assert.equal((await direct.page.evaluate(()=>window.__requests))[0].type,'install_update');
    assert.deepEqual(await direct.page.evaluate(()=>window.__opened),[]);
    await direct.page.evaluate(()=>{window.SpectraCRM.state.update={status:'downloading',percent:38,version:'1.4.1',installRequested:true};window.dispatchEvent(new Event('spectra-native-state'));});
    await direct.page.getByRole('button',{name:'Keep working',exact:true}).click();await direct.notice.waitFor({state:'detached'});
    assert.ok((await direct.page.evaluate(()=>window.__requests)).some(request=>request.type==='cancel_update'));await direct.context.close();
    const directPhone=await fixture({platform:'android',directUpdate:true});await directPhone.notice.waitFor();
    await directPhone.page.getByRole('button',{name:'Update now',exact:true}).click();
    assert.equal((await directPhone.page.evaluate(()=>window.__requests))[0].type,'install_update');
    assert.deepEqual(await directPhone.page.evaluate(()=>window.__opened),[]);await directPhone.context.close();
    results.push('Direct Windows/Android buttons invoke install_update without opening a browser; Keep working cancels the pending restart');
    const previousPhone=await fixture({platform:'android',version:'1.6.1',directUpdate:true,rejectDirect:true});
    await previousPhone.notice.waitFor();await previousPhone.page.getByRole('button',{name:'Update now',exact:true}).click();
    assert.deepEqual((await previousPhone.page.evaluate(()=>window.__requests)).map(input=>input.type),['install_update','check_update']);
    assert.deepEqual(await previousPhone.page.evaluate(()=>window.__opened),[]);
    await previousPhone.page.getByRole('status').filter({hasText:'Follow this version'}).waitFor();
    await previousPhone.context.close();results.push('Android 1.6.1 bridge rejection falls back to its working in-app updater without an external browser');
    assert.deepEqual(errors,[],'No browser runtime or console errors');
    await fs.writeFile(path.join(output,'results.json'),JSON.stringify({at:new Date().toISOString(),results,errors},null,2));
    for(const result of results)console.log('PASS '+result);
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1});
