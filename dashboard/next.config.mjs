import { fileURLToPath } from "node:url";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The app imports JSON and ABIs from ../shared.
  turbopack: { root: fileURLToPath(new URL("..", import.meta.url)) },
  // Lets a verification build run beside `next dev` without clobbering it.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
