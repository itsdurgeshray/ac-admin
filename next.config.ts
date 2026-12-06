import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: { root: path.join(__dirname) },
  outputFileTracingRoot: path.join(__dirname),
  /* The static design system reference */
  async rewrites() {
    return [{ source: '/design-system', destination: '/design-system/index.html' }];
  },
  async redirects() {
    return [{ source: '/', destination: '/admin', permanent: false }];
  },
};

export default nextConfig;
