import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.chesscomfiles.com",
      },
    ],
  },
  poweredByHeader: false,
};

export default nextConfig;
