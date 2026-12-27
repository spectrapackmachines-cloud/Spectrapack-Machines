const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('src/lib/app-updates.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const exported = {exports:{}};
vm.runInNewContext(`(function(module,exports){${code}\n})`, {})(exported,exported.exports);
const {compareAppVersions,readAppRelease,nativeAppIdentity,needsWindowsSetup} = exported.exports;
assert.equal(needsWindowsSetup({platform:'desktop'}),true);
assert.equal(needsWindowsSetup({platform:'desktop',update:{status:'manual'}}),true);
assert.equal(needsWindowsSetup({platform:'desktop',update:{status:'current'}}),false);
assert.equal(needsWindowsSetup({platform:'desktop',directUpdate:true}),false);
assert.equal(needsWindowsSetup({platform:'android'}),false);
assert.equal(compareAppVersions('1.10.0','1.9.9'),1);
assert.equal(compareAppVersions('1.4.2','1.4.2'),0);
assert.equal(compareAppVersions('1.4.1','1.4.2'),-1);
assert.equal(compareAppVersions('invalid','1.4.2'),null);
assert.equal(nativeAppIdentity(undefined,'Mozilla/5.0 Chrome'),null);
assert.equal(nativeAppIdentity(undefined,'Mozilla SpectraDesktop/1.4.1').platform,'desktop');
assert.equal(nativeAppIdentity(undefined,'Mozilla SpectraCRM/1.6.1').platform,'android');
for (const platform of ['android','desktop']) {
  const manifest = JSON.parse(fs.readFileSync(`public/downloads/${platform}-release.json`,'utf8').replace(/^\uFEFF/,''));
  const release = {...manifest,platform,id:`${platform}-${manifest.versionName}`};
  assert.ok(readAppRelease(release,platform),`Valid ${platform} release required`);
  for (const url of ['https://attacker.invalid/update.exe',release.url+'?redirect=1',release.url.replace('https:','http:'),release.url.replace('spectrapackmachines.com','spectrapackmachines.com.evil.invalid')]) {
    if (url !== release.url) assert.equal(readAppRelease({...release,url},platform),null);
  }
  assert.equal(readAppRelease({...release,sha256:'bad'},platform),null);
  assert.equal(readAppRelease({...release,versionName:'0.0'},platform),null);
  if (platform === 'android') for (const versionCode of [0,-1,1.5,'10',undefined]) assert.equal(readAppRelease({...release,versionCode},platform),null);
}
console.log('PASS: update ordering, native app targeting, trusted URLs, version codes and installer checksum contracts.');
