import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Vercel Hobby image optimization quota is exhausted, so /_next/image
    // returns 402. Serve the original Supabase files directly.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "djujvrasvdnqyimdhuac.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};

export default nextConfig;
