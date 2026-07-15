import type { NextConfig } from "next";
import path from "path";

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
];

const NOINDEX_HEADERS = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  ...SECURITY_HEADERS,
];

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Privacy-sensitive local engine workspace must never ship in Worker bundles.
  // tools/ is machine-local (.git/info/exclude) and must stay out of Cloudflare packages.
  outputFileTracingExcludes: {
    "*": [
      "./tools/**/*",
      "./tools/football-contact-engine/**/*",
    ],
  },
  async redirects() {
    return [
      {
        source: "/investor-package",
        destination: "/investors",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/demo",
        headers: NOINDEX_HEADERS,
      },
      {
        source: "/ecosystem-demo",
        headers: NOINDEX_HEADERS,
      },
      {
        source: "/investors",
        headers: NOINDEX_HEADERS,
      },
      {
        source: "/investor-package",
        headers: NOINDEX_HEADERS,
      },
      {
        source: "/dashboard/:path*",
        headers: NOINDEX_HEADERS,
      },
      {
        source: "/passport/share/:path*",
        headers: NOINDEX_HEADERS,
      },
    ];
  },
};

export default nextConfig;
