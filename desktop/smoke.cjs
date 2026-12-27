const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const result = spawnSync(require('electron'), [join(__dirname, 'tests', process.argv.includes('--packaged') ? 'packaged-runtime.cjs' : 'runtime.cjs')], { env, stdio: 'inherit', timeout: 60000, windowsHide: true });
if (result.error) throw result.error;
process.exitCode = result.status || 0;
