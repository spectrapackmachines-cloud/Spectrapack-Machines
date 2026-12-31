const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';

const siteAssetHostname = 'brtzazvawofpdyzahhda.supabase.co';
const remotePatterns = [
  {
    protocol: 'https',
    hostname: siteAssetHostname,
  },
];
let supabaseOrigin = '';

try {
  const parsedSupabaseUrl = new URL(supabaseUrl);
  if (parsedSupabaseUrl.hostname !== siteAssetHostname) {
    remotePatterns.push({
      protocol: 'https',
      hostname: parsedSupabaseUrl.hostname,
    });
  }
  supabaseOrigin = parsedSupabaseUrl.origin;
} catch {
  // Ignore invalid or missing Supabase URLs in local setups.
}

if (process.env.STORAGE_DRIVER === 'local') {
  try {
    const mediaOrigin = new URL(process.env.SITE_ORIGIN || 'https://spectrapackmachines.com');
    if (mediaOrigin.protocol === 'https:') {
      remotePatterns.push({
        protocol: 'https',
        hostname: mediaOrigin.hostname,
        pathname: '/media/site-assets/**',
      });
    }
  } catch {
    // Invalid deployment origins are rejected by the authentication configuration.
  }
}

const scriptSources = [
  'https://connect.facebook.net',
  "'self'",
  "'unsafe-inline'",
  ...(process.env.NODE_ENV === 'development' ? ["'unsafe-eval'"] : []),
  'https://www.googletagmanager.com',
  'https://www.google-analytics.com',
  'https://www.googleadservices.com',
  // Google Ads loads conversion scripts from these documented endpoints.
  'https://www.google.com',
  'https://googleads.g.doubleclick.net',
  'https://pagead2.googlesyndication.com',
  'https://bat.bing.net',
  'https://bat.bing.com',
  'https://challenges.cloudflare.com',
];
const connectSources = [
  'https://www.facebook.com',
  'https://connect.facebook.net',
  "'self'",
  supabaseOrigin,
  'https://www.google-analytics.com',
  'https://*.google-analytics.com',
  'https://*.analytics.google.com',
  'https://analytics.google.com',
  'https://*.googletagmanager.com',
  'https://www.googleadservices.com',
  'https://googleads.g.doubleclick.net',
  'https://ad.doubleclick.net',
  // GA4 advertising measurement endpoint observed in Tag Assistant.
  'https://stats.g.doubleclick.net',
  'https://www.google.com',
  'https://google.com',
  'https://www.google.co.in',
  'https://pagead2.googlesyndication.com',
  'https://bat.bing.net',
  'https://bat.bing.com',
  'https://challenges.cloudflare.com',
].filter(Boolean);
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src ${scriptSources.join(' ')}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src ${connectSources.join(' ')}`,
  "frame-src 'self' https://challenges.cloudflare.com https://www.googletagmanager.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    domains: ['images.unsplash.com', 'via.placeholder.com'],
    remotePatterns,
    // Reuse optimized Supabase images for a month so repeat page views do not
    // re-fetch the same source image from Storage every day.
    minimumCacheTTL: 2592000,
  },
  webpack: (config, { dev }) => {
    // OneDrive-backed workspaces on Windows can corrupt webpack's filesystem cache.
    if (dev) {
      config.cache = false;
    }

    return config;
  },
  async redirects() {
    return [
      // Legacy gallery keys were crawled as image URLs. Limit redirects to existing assets.
      ...[
        'products/semi-automatic-web-sealer-with-shrink-tunnel-bottles.png-0',
        'products/portable-shrink-tunnel.png-1',
        'products/pneumatic-vertical-sealing-machine-flame-proof.png-0',
        'hero/automatic-liquid-filling-line-cutout.png-0',
        'products/master-horizontal-band-sealer-updated.avif-1',
        'products/double-door-chamber-vacuum-machine-with-conveyor.png-1',
        'products/semi-automatic-web-sealer-with-shrink-tunnel-box.png-1',
        'products/shrink-tunnel-machine.png-0',
        'products/heavy-duty-table-top-vacuum-packaging-machines.png-0',
      ].map(key => ({ source: '/images/' + key, destination: '/images/' + key.slice(0, -2), permanent: true })),
      { source: '/products/category/conveyor-systems', destination: '/products/category/conveyors', permanent: true },
      { source: '/packaging-machines/international/saudi-arabia', destination: '/packaging-machines/international', permanent: true },
      { source: '/https\\:/spectrapackmachines.com/products/l-sealer-with-shrink-tunnel-machine', destination: '/products/l-sealer-with-shrink-tunnel-machine', permanent: true },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.spectrapackmachines.com' }],
        destination: 'https://spectrapackmachines.com/:path*',
        permanent: true,
      },
      {
        source: '/web-sealer-with-shrink-tunnel',
        destination: '/products/category/shrink-wrapping-machines',
        permanent: true,
      },
      {
        source: '/product-page/band-sealer-machines',
        destination: '/products/band-sealer-machine',
        permanent: true,
      },
      {
        source: '/products/double-door-chamber-vaccum-machine-with-conveyor',
        destination:
          '/products/double-door-chamber-vacuum-machine-with-conveyor',
        permanent: true,
      },
      {
        source: '/:city/double-door-chamber-vaccum-machine-with-conveyor',
        destination: '/:city/double-door-chamber-vacuum-machine-with-conveyor',
        permanent: true,
      },
      {
        source:
          '/products/pneumatic-vertical-sealing-machine-flame-proof-the-pneumatic-vertical-sea',
        destination: '/products/pneumatic-vertical-sealing-machine-flame-proof',
        permanent: true,
      },
      {
        source:
          '/:city/pneumatic-vertical-sealing-machine-flame-proof-the-pneumatic-vertical-sea',
        destination: '/:city/pneumatic-vertical-sealing-machine-flame-proof',
        permanent: true,
      },
      {
        source: '/products/category/double-door-chamber-vaccum-packing-machine',
        destination: '/products/category/vacuum-packaging-machines',
        permanent: true,
      },
      // Old product slugs that Search Console reports as 404 (Nov 2026).
      // Each one points to the live page for the same machine.
      { source: '/products/chamber-shrink-tunnel', destination: '/products/shrink-tunnel-machine', permanent: true },
      { source: '/products/l-sealer-with-shrink-tunnel-machine-indian', destination: '/products/l-sealer-with-shrink-tunnel-machine', permanent: true },
      { source: '/products/fully-automatic-l-sealer-with-shrink-tunnel-machine', destination: '/products/automatic-l-sealer-spalst-303', permanent: true },
      { source: '/products/category/shrink-tunnel-machine', destination: '/products/category/heavy-duty-shrink-tunnel-machines', permanent: true },
      { source: '/products/master-horizontal-band-sealer', destination: '/products/horizontal-band-sealer-master-model', permanent: true },
      { source: '/products/pallet-stretch-wrapping-machine', destination: '/products/pallet-stretch-wrapping', permanent: true },
      { source: '/products/heavy-duty-slate-chain-conveyor', destination: '/products/heavy-duty-slat-chain-conveyor', permanent: true },
      { source: '/products/u-type-slate-conveyor', destination: '/products/u-type-slat-conveyor', permanent: true },
      { source: '/:city/chamber-shrink-tunnel', destination: '/:city/shrink-tunnel-machine', permanent: true },
      { source: '/:city/l-sealer-with-shrink-tunnel-machine-indian', destination: '/:city/l-sealer-with-shrink-tunnel-machine', permanent: true },
      { source: '/:city/fully-automatic-l-sealer-with-shrink-tunnel-machine', destination: '/:city/automatic-l-sealer-spalst-303', permanent: true },
    ];
  },
  async headers() {
    return [
      // Bump the filename version when replacing a cached machine clip or poster.
      ...['/videos/machines/v2-:asset', '/images/machine-videos/v2-:asset'].map(source => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      })),
      {
        source: '/downloads/android-release.json',
        headers: [
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/downloads/:version(Spectra-CRM-[0-9.]+).apk',
        headers: [
          { key: 'Content-Type', value: 'application/vnd.android.package-archive' },
          { key: 'Content-Disposition', value: 'attachment; filename=":version.apk"' },
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-XSS-Protection', value: '1; mode=block' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        ],
      },
      {
        source: '/admin/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
