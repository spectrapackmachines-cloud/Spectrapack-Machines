import assert from 'node:assert/strict';
import { leadNotificationSource, shouldEmailLeadNotification } from '../src/lib/lead-notification-source';

assert.equal(leadNotificationSource({ source: 'contact' }).channel, 'Direct');
assert.equal(leadNotificationSource({ source: 'contact', gclid: 'test-click' }).channel, 'Google Ads');
assert.equal(leadNotificationSource({ source: 'contact', utm_source: 'facebook', utm_medium: 'paid_social' }).channel, 'Meta Ads');
assert.equal(leadNotificationSource({ source: 'meta-lead-ad' }).channel, 'Meta Ads');
assert.equal(leadNotificationSource({ source: 'google-ads-lead-form' }).channel, 'Google Ads');
assert.equal(leadNotificationSource({ source: 'contact', referrer: 'www.google.com' }).channel, 'Google organic search');
const campaign = leadNotificationSource({ source: 'meta-lead-ad', utm_source: 'meta', utm_medium: 'paid_social', utm_campaign: 'campaign-123', utm_content: 'form-456' });
assert.equal(campaign.capture, 'Facebook/Instagram Instant Form');
assert.equal(campaign.campaign, 'campaign-123');
assert.equal(campaign.ad, 'form-456');
assert.equal(leadNotificationSource({ attribution: { firstTouch: { gclid: 'old-paid-click' }, lastTouch: { referrer: 'www.google.com' } } }).channel, 'Google organic search');
console.log('Lead email source classification checks passed.');

for (const row of [
  { source: 'contact' },
  { source: 'product-enquiry' },
  { source: 'contact', gclid: 'google-click' },
  { source: 'contact', gbraid: 'google-braid' },
  { source: 'contact', wbraid: 'google-braid' },
  { source: 'google-ads-lead-form', origin: 'import' },
  { source: 'contact', utm_source: 'google', utm_medium: 'cpc' },
  { source: 'contact', referrer: 'www.google.co.in' },
  { source: 'contact', attribution: { firstTouch: { utmSource: 'meta', utmMedium: 'paid_social' }, lastTouch: { referrer: 'www.google.com' } } },
]) assert.equal(shouldEmailLeadNotification(row), true, JSON.stringify(row));

for (const row of [
  { source: 'meta-lead-ad' },
  { source: 'meta-lead-ad', gclid: 'stale-google-click' },
  { source: 'contact', utm_source: 'facebook', utm_medium: 'paid_social' },
  { source: 'contact', utm_source: 'instagram', utm_medium: 'cpc' },
  { source: 'contact', attribution: { firstTouch: { gclid: 'old-google-click' }, lastTouch: { utmSource: 'meta', utmMedium: 'paid_social' } } },
  { source: 'staff-manual' },
  { source: 'contact', origin: 'manual' },
  { source: 'google-ads-lead-form', origin: 'manual' },
  { source: 'contact', origin: 'import', created_by: 'staff-id' },
  { source: 'contact', origin: 'import', createdBy: 'staff-id' },
  { source: 'staff-import', gclid: 'google-click' },
  { source: 'contact', utm_source: 'bing', utm_medium: 'cpc' },
  { source: 'contact', referrer: 'facebook.com' },
]) assert.equal(shouldEmailLeadNotification(row), false, JSON.stringify(row));
console.log('Google/direct email alerts enabled; Meta, manual and staff imports suppressed.');
