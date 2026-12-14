import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Standalone output is needed in the Linux container; Windows local builds
  // fail on symlink permissions while tracing, so enable it only when asked.
  ...(process.env.NEXT_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  // Static export for GitHub Pages: /derivative.ge/tools/ is served from the
  // same project site as the existing landing page.
  ...(process.env.NEXT_PAGES === '1'
    ? {
        output: 'export' as const,
        basePath: '/derivative.ge',
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {}),
  reactStrictMode: true,
  devIndicators: false,
  transpilePackages: ['@derivative/core', '@derivative/db'],
  experimental: {
    typedRoutes: true,
  },
};

export default nextConfig;
