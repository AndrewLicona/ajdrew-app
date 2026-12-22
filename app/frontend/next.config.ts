import { resolve } from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "http",
        hostname: "localhost",
      },
    ],
  },
  reactStrictMode: true,
  // La imagen Docker no repite la revisión de tipos: ya la hace GitHub Actions en cada push.
  typescript: { ignoreBuildErrors: process.env.SKIP_TYPECHECK === "true" },
  output: "standalone",
  outputFileTracingRoot: resolve(__dirname, "../.."),
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.INTERNAL_API_URL || "http://localhost:3000/api"}/:path*`,
      },
    ];
  },
};

export default nextConfig;