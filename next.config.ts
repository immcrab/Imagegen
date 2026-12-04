import type { NextConfig } from "next";

const pages = process.env.STATIC_EXPORT === "1";
const basePath = pages ? process.env.PAGES_BASE_PATH || "/Imagegen" : "";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "mjm9vy9zfv-3000.agent37.app",
    "pv-21c61978be98-agent37-62b8a132-2bac-4ccc-802d-0257179bd78b.freebuff.site",
  ],
  reactStrictMode: true,
  ...(pages
    ? {
        output: "export" as const,
        basePath,
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {}),
};

export default nextConfig;
