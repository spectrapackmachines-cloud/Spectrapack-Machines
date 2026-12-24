import assert from 'node:assert/strict';
import { MACHINE_CAMPAIGN, MACHINE_CAMPAIGN_ID } from '../src/lib/machine-blog-campaign';
import { CAMPAIGN_CONTROL_KEY, CAMPAIGN_FACEBOOK_PAGE, campaignReceiptKey, runMachineCampaign } from '../src/lib/machine-campaign-worker';

type Row = { key: string; value?: string; json_value: Record<string, unknown> };
function memoryDatabase(enabled = true) {
  const rows = new Map<string, Row>([[CAMPAIGN_CONTROL_KEY, { key: CAMPAIGN_CONTROL_KEY, json_value: { campaignId: MACHINE_CAMPAIGN_ID, facebookEnabled: enabled } }]]);
  const database = { from: () => {
    let operation = 'read'; let payload: any; const filters: Record<string, unknown> = {}; let keys: string[] | undefined; let prefix: string | undefined;
    const result = async () => {
      if (operation === 'insert') { if (rows.has(payload.key)) return { data: null, error: { code: '23505' } }; rows.set(payload.key, payload); return { data: null, error: null }; }
      if (operation === 'update') { const row = rows.get(String(filters.key)); if (row && row.value === filters.value) rows.set(row.key, { ...row, ...payload }); return { data: null, error: null }; }
      return { data: prefix ? Array.from(rows.values()).filter(row => row.key.startsWith(prefix!)) : keys ? Array.from(rows.values()).filter(row => keys!.includes(row.key)) : rows.get(String(filters.key)) || null, error: null };
    };
    const chain: any = { select: () => chain, eq: (key: string, value: unknown) => { filters[key] = value; return chain; }, like: (_: string, value: string) => { prefix = value.replace(/%$/, ''); return chain; }, limit: () => chain, in: (_: string, value: string[]) => { keys = value; return chain; }, maybeSingle: result, insert: (value: Row) => { operation = 'insert'; payload = value; return result(); }, update: (value: Row) => { operation = 'update'; payload = value; return chain; }, then: (resolve: any, reject: any) => result().then(resolve, reject) };
    return chain;
  } };
  return { rows, db: database as any };
}
async function main() {
  process.env.META_LEAD_PAGE_ID = CAMPAIGN_FACEBOOK_PAGE;
  process.env.META_LEADS_ACCESS_TOKEN = 'test-only-placeholder';
  let calls: number = 0; let posts: number = 0; let mode = 'accepted';
  const request: typeof fetch = async (input, init) => {
    calls++;
    const url = String(input);
    if (url.includes('?fields=')) return Response.json({ id: CAMPAIGN_FACEBOOK_PAGE, access_token: 'test-page-only' });
    if (url.endsWith('/feed')) {
      posts++;
      if (mode === 'timeout') throw new Error('ambiguous request timeout');
      if (mode === 'rejected') return Response.json({ error: { code: 190 } }, { status: 400 });
      assert.equal(init?.method, 'POST');
      return Response.json({ id: `${CAMPAIGN_FACEBOOK_PAGE}_test${posts}` });
    }
    if (mode === 'not-live') return new Response('', { status: 404 });
    return new Response(`datePublished ${url.split('/').at(-1)}`);
  };
  const first = Date.parse(MACHINE_CAMPAIGN[0].publishAt);
  const disabled = memoryDatabase(false);
  assert.equal((await runMachineCampaign(first, { db: disabled.db, fetchImpl: request })).enabled, false);
  assert.equal(calls, 0);
  const before = memoryDatabase();
  assert.equal((await runMachineCampaign(first - 1, { db: before.db, fetchImpl: request })).due, 0);
  assert.equal(posts, 0);
  const concurrent = memoryDatabase();
  await Promise.all(Array.from({ length: 4 }, () => runMachineCampaign(first, { db: concurrent.db, fetchImpl: request })));
  assert.equal(posts, 1, 'Concurrent runners must publish once');
  assert.equal(concurrent.rows.get(campaignReceiptKey(MACHINE_CAMPAIGN[0].slug))?.json_value.status, 'published');
  await runMachineCampaign(first, { db: concurrent.db, fetchImpl: request });
  assert.equal(posts, 1, 'A recorded delivery must not repeat');
  for (const failure of ['timeout', 'rejected']) {
    mode = failure; const database = memoryDatabase(); const startPosts: number = posts;
    assert.equal((await runMachineCampaign(first, { db: database.db, fetchImpl: request })).attention, 1);
    assert.equal((await runMachineCampaign(first, { db: database.db, fetchImpl: request })).attention, 1);
    assert.equal(posts, startPosts + 1, 'Unknown/rejected delivery must require review, not duplicate');
  }
  mode = 'not-live'; const hidden = memoryDatabase(); const startPosts = posts;
  await runMachineCampaign(first, { db: hidden.db, fetchImpl: request });
  assert.equal(posts, startPosts);
  assert.equal(hidden.rows.size, 1, 'A missing article must not be claimed');
  mode = 'accepted'; const backlog = memoryDatabase();
  assert.equal((await runMachineCampaign(Date.parse(MACHINE_CAMPAIGN.at(-1)!.publishAt), { db: backlog.db, fetchImpl: request })).published, 2, 'Catch-up capped at two posts per run');
  process.env.META_LEAD_PAGE_ID = 'different-page';
  await assert.rejects(runMachineCampaign(first, { db: memoryDatabase().db, fetchImpl: request }), /mismatch/);
  console.log(JSON.stringify({ checks: ['paused', 'future', 'concurrency', 'receipts', 'ambiguous timeout', 'provider rejection', 'not-live', 'backlog limit', 'page identity'], passed: true }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
