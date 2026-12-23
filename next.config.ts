import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Dev only: lets phones and laptops on the office network (192.168.x.x) open the dev server
  allowedDevOrigins: ['192.168.*.*'],
  // Chromium and Playwright stay outside the bundle so the PDF route can load them at runtime
  serverExternalPackages: ['@sparticuz/chromium', 'playwright-core'],
  // The PDF route reads the logo, fonts and Chromium's compressed binary from disk. Next's file
  // tracing can't detect them, so list them or the PDF fails on Vercel with a 500.
  outputFileTracingIncludes: {
    '/api/report-pdf': ['./public/fonts/**', './public/logo-dark.svg', './node_modules/@sparticuz/chromium/bin/**'],
  },
};

export default nextConfig;
