// Enabled only after cutover: docker compose --profile live up -d worker.
if (!process.env.CRON_SECRET) throw new Error('CRON_SECRET is required.');
const origin = process.env.WORKER_SITE_URL || 'http://web:3000';
const last = new Map();
const active = new Set();
async function dispatch(route, bucket) {
  if (active.has(route) || last.get(route) === bucket) return;
  active.add(route);
  last.set(route, bucket);
  try {
    const response = await fetch(origin + route, {
      method: 'GET', headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
      signal: AbortSignal.timeout(90000),
    });
    await response.arrayBuffer();
    console.log(JSON.stringify({ at: new Date().toISOString(), route, status: response.status }));
  } catch {
    console.error(JSON.stringify({ at: new Date().toISOString(), route, status: 'failed' }));
  } finally { active.delete(route); }
}
function tick() {
  const now = Date.now();
  void dispatch('/api/cron/lead-notifications', Math.floor(now / 60000));
  void dispatch('/api/cron/lead-sync', Math.floor(now / 300000));
  const date = new Date(now);
  if (date.getUTCHours() > 2 || (date.getUTCHours() === 2 && date.getUTCMinutes() >= 15)) {
    void dispatch('/api/cron/ads-sync', date.toISOString().slice(0, 10));
  }
}
tick();
const timer = setInterval(tick, 5000);
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { clearInterval(timer); process.exit(0); });
