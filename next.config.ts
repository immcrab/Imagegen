import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const pages = process.env.STATIC_EXPORT === "1";
const repo = process.env.GITHUB_REPOSITORY?.split("/")[1];
// A custom domain (declared in public/CNAME, e.g. gen.owenis.me) serves the export
// from the root, while a plain project page lives under /<repo>. PAGES_BASE_PATH
// overrides both.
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
