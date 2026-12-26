import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Invitation links carry a secret: keep them out of the dev request log (API_DESIGN §50).
  logging: {
    incomingRequests: {
      ignore: [/\/(invite|join|gallery)\//, /\/api\/public\/(invitations|member-invitations|galleries)\//],
    },
  },
  // No page may be shown inside another site's frame (clickjacking, review finding #3).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
