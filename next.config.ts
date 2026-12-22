import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Dev only: lets phones and laptops on the office network (192.168.x.x) open the dev server
  allowedDevOrigins: ['192.168.*.*'],
  // Chromium and Playwright stay outside the bundle so the PDF route can load them at runtime
  serverExternalPackages: ['@sparticuz/chromium', 'playwright-core'],
  // The PDF route reads the logo and fonts from disk, so ship them with the function
  outputFileTracingIncludes: {
    '/api/report-pdf': ['./public/fonts/**', './public/logo-dark.svg'],
  },
};

export default nextConfig;
