/**
 * Gitignored production-release Clerk/build inputs.
 * Never prints key values. Refuses pk_test_ / sk_test_ for production builds.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const PRODUCTION_RELEASE_ENV_FILE = ".env.production.release.local";

export type ClerkKeyClass = "pk_live" | "pk_test" | "sk_live" | "sk_test" | "empty" | "unknown";

export function classifyClerkKey(value: string | undefined): ClerkKeyClass {
  const raw = value?.trim() ?? "";
  if (!raw) return "empty";
  if (raw.startsWith("pk_live_")) return "pk_live";
  if (raw.startsWith("pk_test_")) return "pk_test";
  if (raw.startsWith("sk_live_")) return "sk_live";
  if (raw.startsWith("sk_test_")) return "sk_test";
  return "unknown";
}

export function parseEnvFile(contents: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

export function loadProductionReleaseEnvFile(
  repoRoot = process.cwd(),
): Record<string, string> {
  const filePath = path.join(repoRoot, PRODUCTION_RELEASE_ENV_FILE);
  if (!existsSync(filePath)) return {};
  return parseEnvFile(readFileSync(filePath, "utf8"));
}

export interface ProductionClerkInputs {
  publishableKey: string;
  secretKey: string;
  publishableClass: ClerkKeyClass;
  secretClass: ClerkKeyClass;
}

export type EnvMap = Record<string, string | undefined>;

export function resolveProductionClerkInputs(
  fileEnv: Record<string, string>,
  processEnv: EnvMap = process.env,
): ProductionClerkInputs {
  const publishableKey = (
    fileEnv.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    (classifyClerkKey(processEnv.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) === "pk_live"
      ? processEnv.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
      : "") ||
    ""
  ).trim();
  const secretKey = (
    fileEnv.CLERK_SECRET_KEY ||
    (classifyClerkKey(processEnv.CLERK_SECRET_KEY) === "sk_live"
      ? processEnv.CLERK_SECRET_KEY
      : "") ||
    ""
  ).trim();
  return {
    publishableKey,
    secretKey,
    publishableClass: classifyClerkKey(publishableKey),
    secretClass: classifyClerkKey(secretKey),
  };
}

export function assertLiveClerkPair(inputs: ProductionClerkInputs): void {
  if (inputs.publishableClass === "pk_test") {
    throw new Error("REFUSE: production build cannot use pk_test_");
  }
  if (inputs.secretClass === "sk_test") {
    throw new Error("REFUSE: production runtime cannot use sk_test_");
  }
  if (inputs.publishableClass !== "pk_live") {
    throw new Error("REFUSE: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY must be pk_live_");
  }
  if (inputs.secretClass !== "sk_live") {
    throw new Error("REFUSE: CLERK_SECRET_KEY must be sk_live_");
  }
}

export function assertLivePublishableForBuild(inputs: ProductionClerkInputs): void {
  if (inputs.publishableClass === "pk_test") {
    throw new Error("REFUSE: production build cannot bake pk_test_");
  }
  if (inputs.publishableClass !== "pk_live") {
    throw new Error("REFUSE: production build requires pk_live_ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
  }
}

export const PRODUCTION_CLERK_PUBLIC_DEFAULTS = {
  NEXT_PUBLIC_CLERK_SIGN_IN_URL: "/sign-in",
  NEXT_PUBLIC_CLERK_SIGN_UP_URL: "/sign-up",
  NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL: "/dashboard/setup",
  NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL: "/dashboard/setup",
  NEXT_PUBLIC_SITE_URL: "https://athletehouze.com",
} as const;

/** Env for OpenNext production build: live publishable, no secret, no DB URL. */
export function productionBuildChildEnv(
  inputs: ProductionClerkInputs,
  processEnv: EnvMap = process.env,
): NodeJS.ProcessEnv {
  assertLivePublishableForBuild(inputs);
  const env = { ...processEnv } as NodeJS.ProcessEnv;
  delete env.CLERK_SECRET_KEY;
  delete env.DATABASE_URL;
  delete env.NEON_API_KEY;
  env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = inputs.publishableKey;
  for (const [key, value] of Object.entries(PRODUCTION_CLERK_PUBLIC_DEFAULTS)) {
    if (!env[key]?.trim()) env[key] = value;
  }
  return env;
}
