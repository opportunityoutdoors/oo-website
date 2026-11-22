import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev server only. Lets another machine on John's Tailscale network open `npm run dev`.
  // Without it Next blocks its own scripts for any host but localhost, so nothing hydrates.
  // Set DEV_ORIGINS in .env.local, comma separated. Production ignores this setting.
  allowedDevOrigins: process.env.DEV_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
      },
    ],
  },
};

export default nextConfig;
