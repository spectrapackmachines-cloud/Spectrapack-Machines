/** Preserve missing metrics: an unavailable balance/reach must never become zero. */
export function optionalMetric(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error('Invalid provider metric.');
  const result = Number(value);
  if (!Number.isFinite(result) || result < 0) throw new Error('Invalid provider metric.');
  return result;
}
export function requiredMetric(value: unknown): number {
  const result = optionalMetric(value);
  if (result === null) throw new Error('Provider omitted a required metric.');
  return result;
}
export function currencyDivisor(currency: string): number {
  // Meta's documented offsets differ from ISO decimals (e.g. COP, HUF, BHD).
  // https://developers.facebook.com/docs/marketing-api/currencies/
  const whole = new Set(['CLP','COP','CRC','HUF','ISK','IDR','JPY','KRW','PYG','TWD','VND']);
  const hundred = new Set('DZD ARS AUD BHD BDT BOB BGN BRL GBP CAD CNY HRK CZK DKK EGP EUR GTQ HNL HKD INR ILS JOD KES LVL LTL MOP MYR MXN NZD NIO NGN NOK PKR PEN PHP PLN QAR RON RUB SAR RSD SGD SKK ZAR SEK CHF THB TRY AED UAH USD UYU VEF FBZ VES'.split(' '));
  if (whole.has(currency)) return 1;
  if (hundred.has(currency)) return 100;
  throw new Error('Unsupported Meta billing currency offset.');
}
export function reportPeriod(timezone: string, days = 28, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (name: string) => parts.find(item => item.type === name)!.value;
  const until = `${part('year')}-${part('month')}-${part('day')}`;
  const since = new Date(Date.parse(until) - (days - 1) * 86400000).toISOString().slice(0, 10);
  return { since, until };
}
export function googleReach(metrics: { uniqueUsers?: unknown; uniqueUsersInfo?: { reachMetricStates?: string[] } }) {
  const states = metrics.uniqueUsersInfo?.reachMetricStates || [];
  const blocked = states.some(state => ['PRIVACY_SUPPRESSION', 'QUALITY_SUPPRESSION', 'DATE_RANGE_BEYOND_RETENTION'].includes(state));
  return { reach: blocked ? null : optionalMetric(metrics.uniqueUsers), reachNote: states.length ? states.join(', ').replace(/_/g, ' ') : 'Unique reach across supported campaign types. Search campaigns may not report reach.' };
}
