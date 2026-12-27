import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import {
  attributionFromRow,
  classifyAttribution,
  normalizeLeadAttribution,
  type AttributionDetails,
} from '../src/lib/lead-attribution';
import { buildCrmInsights, CRM_SOURCE_LABELS, crmSource, crmSourceLabel } from '../src/lib/crm-presentation';
import { leadNotificationSource, shouldEmailLeadNotification } from '../src/lib/lead-notification-source';

const touch = (overrides: Partial<AttributionDetails> = {}): AttributionDetails => ({
  landingPath: '/contact', referrer: '', utmSource: '', utmMedium: '',
  utmCampaign: '', utmTerm: '', utmContent: '', gclid: '', gbraid: '', wbraid: '', msclkid: '',
  ...overrides,
});
const paidTouch = touch({ utmSource: 'chatgpt', utmMedium: 'cpc', utmCampaign: 'packaging-enquiries' });
const organicTouch = touch({ referrer: 'chatgpt.com' });

for (const utmSource of ['chatgpt', 'chatgpt.com', 'chat.openai.com', 'openai', 'ads.openai.com']) {
  for (const utmMedium of ['cpc', 'ppc', 'paid', 'paidsearch', 'paid-search', 'paid_social', 'paid-social', 'paidsocial', 'display', 'cpm']) {
    assert.equal(classifyAttribution(touch({ utmSource, utmMedium })), 'chatgpt-ads', `${utmSource}/${utmMedium}`);
  }
}
assert.equal(normalizeLeadAttribution({ utm_source: ' ChatGPT.com ', utm_medium: ' CPC ' }).channel, 'chatgpt-ads');
for (const utmSource of ['chatgpt', 'chatgpt.com', 'chat.openai.com', 'openai']) {
  assert.equal(classifyAttribution(touch({ utmSource, utmMedium: 'referral' })), 'chatgpt-referral');
}
for (const referrer of ['chatgpt.com', 'chat.openai.com', 'www.chatgpt.com']) {
  assert.equal(classifyAttribution(touch({ referrer })), 'chatgpt-referral');
}
// A referrer alone does not establish a paid campaign or an OpenAI ad charge.
assert.equal(classifyAttribution(touch({ referrer: 'chatgpt.com', utmMedium: 'cpc' })), 'paid-search');
assert.equal(classifyAttribution(touch({ referrer: 'openai.com' })), 'referral');
for (const referrer of ['chatgpt.com.evil.example', 'evilchat.openai.com', 'notchatgpt.com']) {
  assert.equal(classifyAttribution(touch({ referrer })), 'referral');
}
assert.equal(classifyAttribution(touch({ utmSource: 'chatgpt.com.evil.example', utmMedium: 'cpc' })), 'paid-search');
for (const utmSource of ['perplexity', 'perplexity.ai', 'claude', 'claude.ai', 'gemini', 'copilot']) {
  assert.equal(classifyAttribution(touch({ utmSource })), 'ai-referral');
}
for (const referrer of ['perplexity.ai', 'claude.ai', 'copilot.microsoft.com']) {
  assert.equal(classifyAttribution(touch({ referrer })), 'ai-referral');
}
assert.equal(classifyAttribution(touch({ referrer: 'gemini.google.com' })), 'google-organic', 'Preserve existing Google-host classification');
assert.equal(classifyAttribution(touch({ utmSource: 'perplexity', utmMedium: 'cpc' })), 'paid-search');
assert.equal(classifyAttribution(touch({ utmSource: 'google', utmMedium: 'cpc' })), 'google-ads');
assert.equal(classifyAttribution(touch({ utmSource: 'meta', utmMedium: 'paid_social' })), 'meta-ads');
assert.equal(classifyAttribution(touch({ utmSource: 'bing', utmMedium: 'cpc' })), 'microsoft-ads');
assert.equal(classifyAttribution(touch({ ...paidTouch, gclid: 'existing-google-click' })), 'google-ads');
assert.equal(classifyAttribution(touch()), 'direct');

const lastOrganic = normalizeLeadAttribution({
  firstTouch: touch({ gclid: 'first-google-click' }), lastTouch: organicTouch,
});
assert.equal(lastOrganic.channel, 'chatgpt-referral');
assert.equal(lastOrganic.gclid, '', 'First-touch click IDs must not leak into last-touch attribution');
assert.equal(lastOrganic.firstTouch?.gclid, 'first-google-click');
const lastPaid = normalizeLeadAttribution({
  first_landing_page: '/products', first_referrer_host: 'chatgpt.com',
  last_landing_page: '/contact?utm_source=chatgpt', last_utm_source: 'chatgpt.com',
  last_utm_medium: 'cpc', last_utm_campaign: 'packaging-enquiries',
});
assert.equal(lastPaid.channel, 'chatgpt-ads');
assert.equal(lastPaid.firstTouch?.referrer, 'chatgpt.com');
assert.equal(lastPaid.lastTouch?.utmCampaign, 'packaging-enquiries');
assert.equal(lastPaid.landingPath, '/contact');
assert.equal(normalizeLeadAttribution({ firstTouch: paidTouch }).channel, 'chatgpt-ads');
assert.equal(normalizeLeadAttribution({ firstTouch: paidTouch, lastTouch: touch() }).channel, 'direct');
assert.equal(attributionFromRow({ attribution: { ...organicTouch, channel: 'ai-referral' } }).channel, 'chatgpt-referral');
assert.equal(attributionFromRow({ attribution: { ...paidTouch, channel: 'paid-search' } }).channel, 'chatgpt-ads');
assert.equal(attributionFromRow({ utm_source: 'chat.openai.com', utm_medium: 'cpm' }).channel, 'chatgpt-ads');

const legacyPaid = { source: 'contact-form', attribution: { ...paidTouch, channel: 'paid-search' } };
const legacyOrganic = { source: 'contact-form', attribution: { ...organicTouch, channel: 'ai-referral' } };
assert.equal(crmSource(legacyPaid), 'chatgpt-ads');
assert.equal(crmSource(legacyOrganic), 'chatgpt-referral');
assert.equal(crmSourceLabel(legacyPaid), 'ChatGPT Ads');
assert.equal(crmSourceLabel(legacyOrganic), 'ChatGPT (organic)');
assert.equal(crmSource({ source: 'contact-form', attribution: { channel: 'ai-referral' } }), 'ai-referral');
assert.equal(crmSource({ source: 'contact-form', attribution: {
  ...normalizeLeadAttribution({ firstTouch: paidTouch, lastTouch: organicTouch }), channel: 'ai-referral',
} }), 'chatgpt-referral');
assert.equal(crmSource({ ...legacyPaid, source: 'meta-lead-ad' }), 'meta-ads');
assert.equal(crmSource({ ...legacyPaid, source: 'google-ads-lead-form' }), 'google-ads');
assert.equal(crmSource({ ...legacyPaid, source: 'staff-referral' }), 'staff-referral');
assert.equal(CRM_SOURCE_LABELS['chatgpt-ads'], 'ChatGPT Ads');
assert.equal(CRM_SOURCE_LABELS['chatgpt-referral'], 'ChatGPT (organic)');

// Exercise the real browser capture module through navigation and JSON transport.
// Keep this offline: no production lead or notification is created.
const storage = new Map<string, string>();
const browserWindow = {
  location: {
    host: 'spectrapackmachines.com', pathname: '/contact',
    search: '?utm_source=chatgpt&utm_medium=cpc&utm_campaign=chatgpt_packaging_trial&utm_content=test-ad',
  },
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
    removeItem: (key: string) => { storage.delete(key); },
  },
};
const browserModule = { exports: {} as Record<string, (...args: unknown[]) => unknown> };
runInNewContext(ts.transpileModule(readFileSync('src/lib/attribution.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, {
  exports: browserModule.exports, module: browserModule,
  window: browserWindow, document: { referrer: 'https://chatgpt.com/' }, URL, URLSearchParams,
});
browserModule.exports.captureAttribution();
assert.equal(storage.size, 0, 'No persistent attribution storage without analytics consent');
browserWindow.location.pathname = '/products';
browserWindow.location.search = '';
browserModule.exports.captureAttribution();
const transmitted = JSON.parse(JSON.stringify(browserModule.exports.getAttributionPayload()));
const savedAttribution = normalizeLeadAttribution(transmitted);
const savedRow = { source: 'contact', attribution: savedAttribution };
assert.equal(savedAttribution.utmCampaign, 'chatgpt_packaging_trial');
assert.equal(savedAttribution.utmContent, 'test-ad');
assert.equal(savedAttribution.landingPath, '/contact');
assert.equal(crmSourceLabel({ source: savedRow.source, attribution: attributionFromRow(savedRow) }), 'ChatGPT Ads');
assert.equal(leadNotificationSource(savedRow).channel, 'ChatGPT Ads');
assert.equal(leadNotificationSource({ source: 'contact', attribution: organicTouch }).channel, 'ChatGPT (organic)');
assert.equal(shouldEmailLeadNotification(savedRow), false, 'Preserve the existing Google/direct-only email policy');

const now = new Date('2026-12-17T06:30:00.000Z');
const summary = { message: '', machineInterest: '', createdAt: now.toISOString() };
const insights = buildCrmInsights([
  { ...summary, ...legacyPaid }, { ...summary, ...legacyOrganic },
  { ...summary, source: 'contact-form', attribution: normalizeLeadAttribution({ utmSource: 'claude' }) },
], now);
assert.equal(insights.total, 3);
assert.equal(insights.today, 3);
assert.deepEqual(new Map(insights.sources.map(entry => [entry.source, [entry.label, entry.total, entry.today]])), new Map([
  ['chatgpt-ads', ['ChatGPT Ads', 1, 1]],
  ['chatgpt-referral', ['ChatGPT (organic)', 1, 1]],
  ['ai-referral', ['AI referral', 1, 1]],
]));

console.log('Passed: paid/organic ChatGPT attribution, first/last touches, legacy CRM labels and insight groups, other providers and native imports unchanged.');
