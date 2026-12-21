import type { NextConfig } from 'next';

// ZOOMLY_PREVIEW=1 builds the no-server preview: a static export with every API route left out
// (route handlers are named route.api.ts, and the preview only picks up .tsx files).
const preview = process.env.ZOOMLY_PREVIEW === '1';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  pageExtensions: preview ? ['tsx'] : ['tsx', 'api.ts'],
  env: { NEXT_PUBLIC_ZOOMLY_DEMO: preview ? '1' : '0' },
  ...(preview ? { output: 'export', distDir: 'dist-preview-build', assetPrefix: '.', images: { unoptimized: true } } : {}),
  serverExternalPackages: ['linkedom'],
};

export default config;
