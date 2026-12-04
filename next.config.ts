import type { NextConfig } from "next";

const pages = process.env.STATIC_EXPORT === "1";
const repo = process.env.GITHUB_REPOSITORY?.split("/")[1];
const basePath = pages ? process.env.PAGES_BASE_PATH || (repo ? `/${repo}` : "") : "";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["localhost", "127.0.0.1"],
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
