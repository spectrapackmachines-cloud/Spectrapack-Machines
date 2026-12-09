const { spawn } = require('node:child_process');

// Keep authentication on the Render URL until the custom domain is cut over.
// Set RENDER_AUTH_ORIGIN to the custom domain after DNS and TLS are verified.
const authOrigin = process.env.RENDER_AUTH_ORIGIN || process.env.RENDER_EXTERNAL_URL;
if (authOrigin) {
  process.env.NEXTAUTH_URL = authOrigin;
  process.env.AUTH_URL = authOrigin;
}
const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-H', '0.0.0.0', '-p', process.env.PORT || '10000'], { stdio: 'inherit', env: process.env });
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal));
child.on('error', () => { console.error('Next.js could not start'); process.exitCode = 1; });
child.on('exit', code => process.exit(code ?? 1));
