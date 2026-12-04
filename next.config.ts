import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const pages = process.env.STATIC_EXPORT === "1";
const repo = process.env.GITHUB_REPOSITORY?.split("/")[1];
// public/CNAME records the site's custom domain (gen.owenis.me). GitHub Pages keeps the
// routing in its own settings; this file also tells the build to serve from the domain's
// root instead of /<repo>. PAGES_BASE_PATH overrides both.
const customDomain = existsSync(path.join(process.cwd(), "public", "CNAME"));
const basePath = pages
  ? process.env.PAGES_BASE_PATH ?? (customDomain || !repo ? "" : `/${repo}`)
  : "";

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
