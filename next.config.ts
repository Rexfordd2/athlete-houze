import type { NextConfig } from "next";
import path from "path";
import { PRIVATE_NO_STORE_HEADERS } from "./src/lib/http/private-no-store";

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

const AUTHENTICATED_NO_STORE_HEADERS = Object.entries(
  PRIVATE_NO_STORE_HEADERS,
).map(([key, value]) => ({ key, value }));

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
  /*
   * The operator-only engine workspace must never ship in a Worker bundle.
   *
   * `tools/` is tracked in git — it is not machine-local — so tracing exclusion
   * is the first of three layers, not the whole defense:
   *
   *   1. this exclusion keeps the tree out of the traced module graph,
   *   2. `scrubForbiddenArtifactPaths` removes it from `.open-next` during
   *      `npm run build:sites`, and
   *   3. `scanArtifactForForbiddenPaths` fails the build or deploy if anything
   *      forbidden survived.
   *
   * `src/lib/deployment/artifact-guard.ts` owns layers 2 and 3. No runtime code
   * under `src/` imports from `tools/`; only `scripts/build-public-college-catalog.ts`
   * reads one CSV, at build time.
   */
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
      {
        source: "/onboarding",
        destination: "/dashboard/setup",
        permanent: false,
      },
      {
        source: "/intake",
        destination: "/dashboard/setup",
        permanent: false,
      },
      {
        source: "/setup",
        destination: "/dashboard/setup",
        permanent: false,
      },
      {
        source: "/dashboard/onboarding",
        destination: "/dashboard/setup",
        permanent: false,
      },
      {
        source: "/dashboard/intake",
        destination: "/dashboard/setup",
        permanent: false,
      },
      {
        source: "/welcome",
        destination: "/dashboard/setup",
        permanent: false,
      },
      {
        source: "/get-started",
        destination: "/dashboard/setup",
        permanent: false,
      },
      {
        source: "/account/onboarding",
        destination: "/dashboard/setup",
        permanent: false,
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
        headers: [...NOINDEX_HEADERS, ...AUTHENTICATED_NO_STORE_HEADERS],
      },
      {
        source: "/api/ownership/:path*",
        headers: AUTHENTICATED_NO_STORE_HEADERS,
      },
      {
        source: "/api/athletes/:path*",
        headers: AUTHENTICATED_NO_STORE_HEADERS,
      },
      {
        source: "/api/athlete-context",
        headers: AUTHENTICATED_NO_STORE_HEADERS,
      },
      {
        source: "/api/orchestration/:path*",
        headers: AUTHENTICATED_NO_STORE_HEADERS,
      },
      {
        source: "/api/autopilot-actions/:path*",
        headers: AUTHENTICATED_NO_STORE_HEADERS,
      },
      {
        source: "/api/agents/:path*",
        headers: AUTHENTICATED_NO_STORE_HEADERS,
      },
      {
        source: "/api/passport/:path*",
        headers: AUTHENTICATED_NO_STORE_HEADERS,
      },
      {
        source: "/passport/share/:path*",
        headers: [...NOINDEX_HEADERS, ...AUTHENTICATED_NO_STORE_HEADERS],
      },
    ];
  },
};

export default nextConfig;
