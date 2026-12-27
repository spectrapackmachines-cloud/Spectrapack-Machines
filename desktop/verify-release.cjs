// Validate generated update metadata before publishing the matching release.
const assert = require('node:assert/strict');
const {readFileSync, writeFileSync, statSync, mkdirSync} = require('node:fs');
const {join} = require('node:path');
const {createHash} = require('node:crypto');
const {load, dump} = require('js-yaml');
const {extractFile} = require('@electron/asar');
const version = require('./package.json').version;
const output = join(__dirname, '..', 'artifacts', 'desktop');
const setup = `Spectra-CRM-Desktop-${version}-x64-Setup.exe`;
const portable = `Spectra-CRM-Desktop-${version}-x64-Portable.exe`;
const metadata = load(readFileSync(join(output, 'latest.yml'), 'utf8'));
assert.equal(metadata.version, version);
assert.equal(metadata.path, setup);
assert.equal(metadata.files.length, 1);
assert.equal(metadata.files[0].url, setup);
const installer = readFileSync(join(output, setup));
const sha512 = createHash('sha512').update(installer).digest('base64');
assert.equal(metadata.sha512, sha512);
assert.equal(metadata.files[0].sha512, sha512);
assert.equal(metadata.files[0].size, installer.length);
assert.ok(statSync(join(output, `${setup}.blockmap`)).size > 0);
const config = load(readFileSync(join(output, 'win-unpacked', 'resources', 'app-update.yml'), 'utf8'));
assert.equal(config.provider, 'generic');
assert.equal(config.url, 'https://spectrapackmachines.com/downloads/desktop/');
const asar = join(output, 'win-unpacked', 'resources', 'app.asar');
for (const filename of ['main.cjs', 'updates.cjs', 'notifications.cjs', 'preload.cjs', 'refresh.cjs', 'policy.cjs', 'icon.ico', 'icon.png']) {
  assert.deepEqual(extractFile(asar, filename), readFileSync(join(__dirname, filename)), `${filename} differs from packaged source`);
}
assert.equal(JSON.parse(extractFile(asar, 'package.json')).version, version);
assert.equal(JSON.parse(extractFile(asar, join('node_modules','electron-updater','package.json'))).version, '6.8.11');
for (const filename of process.argv.includes('--installer-only') ? [setup] : [setup, portable]) {
  const hash = createHash('sha256').update(readFileSync(join(output, filename))).digest('hex');
  writeFileSync(join(output, `${filename}.sha256`), `${hash}  ${filename}\n`);
  console.log(`${filename}: ${hash}`);
}
// The feed and installer are served together from persistent VPS downloads.
const download = `https://spectrapackmachines.com/downloads/desktop/${setup}`;
const websiteFeed = join(__dirname, '..', 'public', 'downloads', 'desktop');
mkdirSync(websiteFeed, {recursive:true});
writeFileSync(join(websiteFeed, 'latest.yml'), dump({...metadata, path:setup, files:metadata.files.map(file=>({...file,url:setup}))}));
writeFileSync(join(websiteFeed, '..', 'desktop-release.json'), JSON.stringify({versionName:version,url:download,sha256:createHash('sha256').update(installer).digest('hex'),notes:'Update and restart downloads, verifies, installs and reopens CRM automatically. Your login and data stay saved.'},null,2)+'\n');
console.log(`PASS: desktop ${version} update manifest, installer checksums, feed and packaged sources.`);
