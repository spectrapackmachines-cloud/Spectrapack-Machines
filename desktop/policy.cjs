const ORIGIN = 'https://spectrapackmachines.com';
const HOME = `${ORIGIN}/admin/leads`;

function trustedUrl(raw) {
  try {
    const url = new URL(raw);
    return url.origin === ORIGIN && !url.username && !url.password;
  } catch { return false; }
}

function externalUrl(raw) {
  try {
    const url = new URL(raw);
    if (url.username || url.password || /[\r\n\x00]/.test(raw)) return false;
    return ['https:', 'mailto:', 'tel:'].includes(url.protocol)
      || (url.protocol === 'whatsapp:' && url.hostname === 'send');
  } catch { return false; }
}

function safeFilename(name) {
  const safe = String(name || 'CRM-download').split(/[\\/]/).pop()
    .replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').slice(0, 180);
  return !safe || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(safe) ? `CRM-${safe || 'download'}` : safe;
}

module.exports = { ORIGIN, HOME, trustedUrl, externalUrl, safeFilename };
