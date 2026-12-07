const withPWA = require("next-pwa")({
  dest: "public",
  register: true,
  skipWaiting: true,
  disable: true,
  runtimeCaching: [
    {
      urlPattern: /^https?.*\/api\/v1\/dashboard\/.*$/,
      handler: "NetworkFirst",
      options: {
        cacheName: "api-dashboard",
        networkTimeoutSeconds: 5,
        expiration: { maxEntries: 20, maxAgeSeconds: 60 * 5 },
      },
    },
    {
      urlPattern: /^https?.*\.(?:png|jpg|jpeg|svg|webp)$/,
      handler: "CacheFirst",
      options: {
        cacheName: "images",
        expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 7 },
      },
    },
  ],
});

const apiTarget = process.env.NEXT_PUBLIC_API_URL || (
  process.env.NODE_ENV === "development"
    ? "https://truck-parking-system-htio.onrender.com"
    : "http://localhost:8000"
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiTarget.replace(/\/$/, "")}/api/v1/:path*`,
      },
    ];
  },
};

module.exports = withPWA(nextConfig);
