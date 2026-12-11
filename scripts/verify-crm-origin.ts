import assert from 'node:assert/strict';
import { isTrustedCrmRequest } from '../src/lib/crm-policy';

const publicOrigin = 'https://spectrapackmachines.com';
const request = (origin: string | null = publicOrigin, fetchSite: string | null = 'same-origin') => {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (origin !== null) headers.set('Origin', origin);
  if (fetchSite !== null) headers.set('Sec-Fetch-Site', fetchSite);
  return headers;
};

for (const internalOrigin of ['http://localhost:10000', 'http://0.0.0.0:10000', 'http://spectrapackmachines.com']) {
  assert.equal(isTrustedCrmRequest(request(), internalOrigin), false, 'Reproduce the proxy origin mismatch');
  assert.equal(isTrustedCrmRequest(request(), internalOrigin, publicOrigin), true, 'Accept the configured HTTPS origin behind the proxy');
  assert.equal(isTrustedCrmRequest(request(publicOrigin, null), internalOrigin, publicOrigin), true, 'WebViews without Fetch Metadata still supply a valid Origin');
  for (const origin of ['https://evil.example', 'https://spectrapackmachines.com.evil.example', 'https://www.spectrapackmachines.com', 'http://spectrapackmachines.com', 'null', 'file:///tmp/attack', 'https://user@spectrapackmachines.com']) {
    const headers = request(origin);
    headers.set('X-Forwarded-Host', 'spectrapackmachines.com');
    headers.set('X-Forwarded-Proto', 'https');
    assert.equal(isTrustedCrmRequest(headers, internalOrigin, publicOrigin), false, `Reject untrusted origin ${origin}`);
  }
  for (const fetchSite of ['cross-site', 'same-site']) {
    assert.equal(isTrustedCrmRequest(request(publicOrigin, fetchSite), internalOrigin, publicOrigin), false);
  }
  const wrongType = request(); wrongType.set('Content-Type', 'text/plain');
  assert.equal(isTrustedCrmRequest(wrongType, internalOrigin, publicOrigin), false);
  assert.equal(isTrustedCrmRequest(request(null, null), internalOrigin, publicOrigin), false);
  assert.equal(isTrustedCrmRequest(request(null), internalOrigin, publicOrigin), true);
}

const localOrigin = 'http://localhost:3013';
assert.equal(isTrustedCrmRequest(request(localOrigin), localOrigin), true, 'Local development uses its own port');
assert.equal(isTrustedCrmRequest(request(), localOrigin), false);
console.log('Passed: HTTPS proxy requests, WebView origin checks, local development, foreign origins, forwarding spoofing, Fetch Metadata and JSON enforcement.');
