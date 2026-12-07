import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // One address: www goes to the bare domain.
  async redirects() {
    return [{ source: "/:path*", has: [{ type: "host", value: "www.lumeo.technology" }], destination: "https://lumeo.technology/:path*", permanent: true }];
  },
};

export default nextConfig;
