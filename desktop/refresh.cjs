// Clear only cached web resources on an app upgrade. Keep the persistent
// session's cookies, account state and local storage intact.
async function prepareCrmSession(crmSession, settings, version, persist) {
  if (settings.webCodeVersion === version) return false;
  try {
    await crmSession.clearCache();
    settings.webCodeVersion = version;
    persist();
    return true;
  } catch {
    // Cache availability must not prevent sign-in or normal CRM use. A failed
    // clear leaves the stored version unchanged so the next launch retries.
    return false;
  }
}
module.exports = { prepareCrmSession };
