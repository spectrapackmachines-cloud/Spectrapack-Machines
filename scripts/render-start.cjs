const { spawn } = require('node:child_process');
const path = require('node:path');

// The custom domain is verified on Render. Keep authentication on the configured
// public site origin; RENDER_AUTH_ORIGIN remains available as an explicit override.
const authOrigin = process.env.RENDER_AUTH_ORIGIN || process.env.SITE_ORIGIN || process.env.RENDER_EXTERNAL_URL;
if (authOrigin) {
  process.env.NEXTAUTH_URL = authOrigin;
  process.env.AUTH_URL = authOrigin;
}
// Leave space for native image buffers and the runtime outside the JS heap.
process.env.MALLOC_ARENA_MAX ||= '2';
process.env.UV_THREADPOOL_SIZE ||= '2';
const child = spawn(process.execPath, ['--max-old-space-size=256', '--require', path.join(__dirname, 'render-preload.cjs'), require.resolve('next/dist/bin/next'), 'start', '-H', '0.0.0.0', '-p', process.env.PORT || '10000'], { stdio: 'inherit', env: process.env });
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal));
child.on('error', () => { console.error('Next.js could not start'); process.exitCode = 1; });
child.on('exit', code => process.exit(code ?? 1));
