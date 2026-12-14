import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Standalone output is needed in the Linux container; Windows local builds
  // fail on symlink permissions while tracing, so enable it only when asked.
  ...(process.env.NEXT_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  reactStrictMode: true,
  devIndicators: false,
  transpilePackages: ['@derivative/core', '@derivative/db'],
  experimental: {
    typedRoutes: true,
  },
};

export default nextConfig;
