import type { NextConfig } from "next";

// Static export => the whole UI is plain HTML/JS served for free from any static host
// (Cloudflare Pages, GitHub Pages, Netlify...). The only server code lives in /functions
// (Cloudflare Pages Functions, free 100k req/day) and is OPTIONAL: the app falls back to
// calling the free LLM APIs directly from the browser if /api/analyze is not deployed.
// When the site lives in a sub-folder (GitHub Pages: https://USER.github.io/REPO/), build with
// NEXT_PUBLIC_BASE_PATH=/REPO so every page, script and link is prefixed correctly.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
