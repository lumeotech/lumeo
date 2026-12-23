import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "**/@spicenet-io/spiceflow-core/dist/index.*js": { loaders: ["./scripts/spice-public-rpc.cjs"] },
    },
  },
  reactStrictMode: true,
  // A small site-wide policy: no plugins, no <base> from injected markup, no MIME sniffing. /api/compute/output sets its
  // own stricter one (default-src 'none'; sandbox), so it is left out here.
  async headers() {
    return [{
      source: "/:path((?!api/compute/output).*)",
      headers: [
        { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }];
  },
  // /t/<slug>: a browser (a page load, or the router asking for the page with an rsc header) gets the faux terminal
  // (src/app/t); curl and scripts get the text (src/app/api/t).
  async rewrites() {
    return { beforeFiles: [{ source: "/t/:slug", missing: [{ type: "header", key: "accept", value: ".*text/html.*" }, { type: "header", key: "rsc" }], destination: "/api/t/:slug" }], afterFiles: [], fallback: [] };
  },
  // One address: www goes to the bare domain.
  async redirects() {
    return [{ source: "/:path*", has: [{ type: "host", value: "www.lumeo.technology" }], destination: "https://lumeo.technology/:path*", permanent: true }];
  },
};

export default nextConfig;
