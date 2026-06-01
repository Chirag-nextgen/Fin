/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@fin/shared'],
  experimental: { serverActions: { allowedOrigins: ['localhost:3000'] } },
  images: { domains: ['avatars.githubusercontent.com', 'ui-avatars.com'] },
};
module.exports = nextConfig;
