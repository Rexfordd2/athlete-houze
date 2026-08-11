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

function shouldExcludeOpenAiSdk(): boolean {
  const provider = process.env.AI_PROVIDER?.trim().toLowerCase();
  const appEnv = process.env.APP_ENV?.trim().toLowerCase();
  // Preview Workers AI builds must not ship the OpenAI SDK (bundle size).
  return provider === "workers_ai" || appEnv === "preview";
}

const nextConfig: NextConfig = {
  // Keep browser source maps off in production builds.
  productionBrowserSourceMaps: false,
  turbopack: {
    root: path.resolve(__dirname),
  },
  // Privacy-sensitive local engine workspace must never ship in Worker bundles.
  // tools/ is machine-local (.git/info/exclude) and must stay out of Cloudflare packages.
  outputFileTracingExcludes: {
    "*": [
      "./tools/**/*",
      "./tools/football-contact-engine/**/*",
      "./scripts/**/*",
      "./e2e/**/*",
      "./test-results/**/*",
    ],
  },
  webpack: (config, { isServer, dev }) => {
    if (isServer && shouldExcludeOpenAiSdk()) {
      const openaiProvider = path.resolve(__dirname, "src/lib/ai/openai-provider.ts");
      const openaiStub = path.resolve(__dirname, "src/lib/ai/openai-provider.stub.ts");
      config.resolve = config.resolve ?? {};
      config.resolve.alias = {
        ...(config.resolve.alias as Record<string, unknown> | undefined),
        // Exclude OpenAI SDK from the Workers AI preview graph.
        openai: false,
        [openaiProvider]: openaiStub,
      };
    }
    if (isServer && !dev) {
      config.devtool = false;
    }
    return config;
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
