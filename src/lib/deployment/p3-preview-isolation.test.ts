import { describe, expect, it } from "vitest";
import {
  P3_DATABASE_ASSERTION,
  P3_HMAC_PROVENANCE,
  clerkFrontendApiFromPublishableKey,
  enforceP3PlaywrightTarget,
  p3DatabaseTargetFailures,
  p3HostedHealthFailures,
  p3PlaywrightTargetFailures,
  p3PreviewEnvFailures,
  p3SecretFingerprint,
} from "./p3-preview-isolation";
import { PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT } from "./preview-environment";

const SENTINEL_PASSWORD = "sentinel-password-never-printed";
const P3_ENDPOINT = "ep-p3-synthetic-000000";
const P3_DIRECT = `postgresql://u:${SENTINEL_PASSWORD}@${P3_ENDPOINT}.c-9.us-east-1.aws.neon.tech/athlete_houze_p3?sslmode=require`;
const P3_POOLED = `postgresql://u:${SENTINEL_PASSWORD}@${P3_ENDPOINT}-pooler.c-9.us-east-1.aws.neon.tech/athlete_houze_p3?sslmode=require`;
const PRODUCTION_POOLED = `postgresql://u:${SENTINEL_PASSWORD}@${PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT}/neondb?sslmode=require`;
const PRODUCTION_DIRECT = `postgresql://u:${SENTINEL_PASSWORD}@ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require`;
const LEGACY_PREVIEW_DIRECT = `postgresql://u:${SENTINEL_PASSWORD}@ep-spring-base-atxgcqmq.c-9.us-east-1.aws.neon.tech/athlete_houze_football_beta_preview`;
const LEGACY_PREVIEW_POOLED = `postgresql://u:${SENTINEL_PASSWORD}@ep-spring-base-atxgcqmq-pooler.c-9.us-east-1.aws.neon.tech/athlete_houze_football_beta_preview`;
const SUPABASE_DB = `postgresql://postgres:${SENTINEL_PASSWORD}@db.puwjpnmlfwaxtrjtxxsj.supabase.co:5432/postgres`;
const LOOPBACK = `postgresql://p3a:${SENTINEL_PASSWORD}@127.0.0.1:55433/athlete_houze_p3a_rehearsal`;

const DEV_FRONTEND = "synthetic-fixture-00.clerk.accounts.dev";
const devPublishable = (host = DEV_FRONTEND) =>
  `pk_test_${Buffer.from(`${host}$`).toString("base64")}`;
const P3_SITE = "https://athlete-houze-git-cursor-p3-authenticated-ac-123abc-athleteledger.vercel.app";
const SHA = "458486be8bb8d7c66c3f9380d509a17fe3b07adc";
const HMAC = "synthetic-hmac-value-that-is-long-enough-000";

function p3Env(overrides: Record<string, string | undefined> = {}) {
  return {
    APP_ENV: "preview",
    PREVIEW_DATABASE_ASSERTION: "confirmed_non_production",
    PRODUCTION_DATABASE_HOST_FINGERPRINT: PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
    DATABASE_URL: P3_POOLED,
    P3_NEON_ENDPOINT_ID: P3_ENDPOINT,
    P3_DATABASE_ASSERTION,
    CLERK_SECRET_KEY: "sk_test_synthetic",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: devPublishable(),
    SITE_URL: P3_SITE,
    APP_REPORT_HMAC_SECRET: HMAC,
    P3_HMAC_PROVENANCE,
    ...overrides,
  };
}

const healthy = {
  appMode: "preview",
  dbConfigured: true,
  dbReachable: true,
  releaseSha: SHA,
  legalConfiguration: { ready: true },
  authenticatedWorkflowReady: true,
  launchReady: true,
};

function joined(list: string[]): string {
  return list.join("\n");
}

describe("P3 database target", () => {
  it("accepts an empty loopback database for the rehearsal", () => {
    expect(p3DatabaseTargetFailures(LOOPBACK, {}, "loopback")).toEqual([]);
  });

  it.each([
    ["production pooled", PRODUCTION_POOLED, "classified as production"],
    ["production direct", PRODUCTION_DIRECT, "classified as production"],
    ["legacy preview direct", LEGACY_PREVIEW_DIRECT, "frozen database endpoint"],
    ["legacy preview pooled", LEGACY_PREVIEW_POOLED, "frozen database endpoint"],
    ["Supabase database", SUPABASE_DB, "points at Supabase"],
  ])("refuses %s in every mode", (_label, url, expected) => {
    for (const mode of ["loopback", "p3-neon-schema", "p3-neon-runtime"] as const) {
      const text = joined(p3DatabaseTargetFailures(url, p3Env(), mode));
      expect(text).toContain(expected);
      expect(text).not.toContain(SENTINEL_PASSWORD);
    }
  });

  it("refuses a hosted database for the loopback rehearsal", () => {
    expect(joined(p3DatabaseTargetFailures(P3_DIRECT, p3Env(), "loopback"))).toContain(
      "requires a local database host",
    );
  });

  it("refuses the pooled host for schema preparation but not for the runtime", () => {
    expect(joined(p3DatabaseTargetFailures(P3_POOLED, p3Env(), "p3-neon-schema"))).toContain(
      "direct (unpooled) host",
    );
    expect(p3DatabaseTargetFailures(P3_POOLED, p3Env(), "p3-neon-runtime")).toEqual([]);
    expect(p3DatabaseTargetFailures(P3_DIRECT, p3Env(), "p3-neon-schema")).toEqual([]);
  });

  it("refuses a Neon endpoint the founder did not name", () => {
    expect(
      joined(p3DatabaseTargetFailures(P3_DIRECT, p3Env({ P3_NEON_ENDPOINT_ID: "ep-other-1" }), "p3-neon-schema")),
    ).toContain("does not match P3_NEON_ENDPOINT_ID");
    expect(
      joined(p3DatabaseTargetFailures(P3_DIRECT, p3Env({ P3_NEON_ENDPOINT_ID: undefined }), "p3-neon-schema")),
    ).toContain("P3_NEON_ENDPOINT_ID is missing");
  });

  it("refuses naming a frozen endpoint as the P3 endpoint", () => {
    const env = p3Env({ P3_NEON_ENDPOINT_ID: "ep-spring-base-atxgcqmq" });
    expect(joined(p3DatabaseTargetFailures(LEGACY_PREVIEW_DIRECT, env, "p3-neon-schema"))).toContain(
      "names a frozen endpoint",
    );
  });

  it("refuses a Neon target without the empty-database assertion", () => {
    expect(
      joined(p3DatabaseTargetFailures(P3_DIRECT, p3Env({ P3_DATABASE_ASSERTION: "confirmed_non_production" }), "p3-neon-schema")),
    ).toContain(`P3_DATABASE_ASSERTION is not ${P3_DATABASE_ASSERTION}`);
  });

  it("refuses missing and malformed URLs", () => {
    expect(joined(p3DatabaseTargetFailures(undefined, {}, "loopback"))).toContain("missing");
    expect(joined(p3DatabaseTargetFailures("not a url", {}, "loopback"))).toContain("could not be classified");
  });
});

describe("Clerk publishable key provenance", () => {
  it("decodes the frontend API host from a publishable key", () => {
    expect(clerkFrontendApiFromPublishableKey(devPublishable())).toBe(DEV_FRONTEND);
    expect(clerkFrontendApiFromPublishableKey("sk_test_x")).toBeNull();
    expect(clerkFrontendApiFromPublishableKey(undefined)).toBeNull();
  });
});

describe("P3 Athlete Houze Preview variables", () => {
  it("accepts a complete synthetic isolated configuration", () => {
    expect(p3PreviewEnvFailures(p3Env())).toEqual([]);
  });

  it.each([
    ["APP_ENV=production", { APP_ENV: "production" }, "APP_ENV is production"],
    ["APP_ENV unset (Vercel resolves production)", { APP_ENV: undefined }, "APP_ENV must be preview"],
    ["preview_readonly", { APP_ENV: "preview_readonly" }, "APP_ENV must be preview"],
    ["missing assertion", { PREVIEW_DATABASE_ASSERTION: undefined }, "PREVIEW_DATABASE_ASSERTION"],
    ["missing fingerprint", { PRODUCTION_DATABASE_HOST_FINGERPRINT: undefined }, "PRODUCTION_DATABASE_HOST_FINGERPRINT is missing"],
    ["production database", { DATABASE_URL: PRODUCTION_POOLED }, "classified as production"],
    ["legacy beta preview database", { DATABASE_URL: LEGACY_PREVIEW_POOLED }, "frozen database endpoint"],
    ["live Clerk secret", { CLERK_SECRET_KEY: "sk_live_synthetic" }, "CLERK_SECRET_KEY is not a test key"],
    ["live Clerk publishable", { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: `pk_live_${Buffer.from(`clerk.athletehouze.com$`).toString("base64")}` }, "not a test key"],
    ["test-prefixed key on a custom production domain", { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: devPublishable("clerk.athletehouze.com") }, "not a development instance"],
    ["mismatched alternate publishable key", { CLERK_PUBLISHABLE_KEY: devPublishable("other.clerk.accounts.dev") }, "CLERK_PUBLISHABLE_KEY differs"],
    ["production site", { SITE_URL: "https://athletehouze.com" }, "SITE_URL is the production site"],
    ["www production site", { SITE_URL: "https://www.athletehouze.com" }, "SITE_URL is the production site"],
    ["legacy workers.dev preview", { SITE_URL: "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev" }, "legacy football-beta preview"],
    ["legacy branded beta", { SITE_URL: "https://beta.athletehouze.com" }, "legacy football-beta preview"],
    ["other Vercel team", { SITE_URL: "https://athlete-houze-git-x-someoneelse.vercel.app" }, "not an athlete-houze Vercel preview"],
    ["Vanta preview origin", { SITE_URL: "https://vanta-git-cursor-p3-athleteledger.vercel.app" }, "not an athlete-houze Vercel preview"],
    ["http origin", { SITE_URL: P3_SITE.replace("https:", "http:") }, "https origin"],
    ["origin with path", { SITE_URL: `${P3_SITE}/dashboard` }, "https origin"],
    ["short HMAC", { APP_REPORT_HMAC_SECRET: "short" }, "APP_REPORT_HMAC_SECRET must be at least"],
    ["HMAC without fresh-provenance attestation", { P3_HMAC_PROVENANCE: undefined }, "P3_HMAC_PROVENANCE"],
    ["demo mutations", { ENABLE_DEMO_MUTATIONS: "true" }, "ENABLE_DEMO_MUTATIONS is enabled"],
    ["operator UI", { ENABLE_OPERATOR_UI: "1" }, "ENABLE_OPERATOR_UI is enabled"],
    ["public demo mode", { NEXT_PUBLIC_DEMO_MODE: "true" }, "NEXT_PUBLIC_DEMO_MODE is enabled"],
  ])("refuses %s", (_label, overrides, expected) => {
    const text = joined(p3PreviewEnvFailures(p3Env(overrides)));
    expect(text).toContain(expected);
    expect(text).not.toContain(SENTINEL_PASSWORD);
    expect(text).not.toContain(HMAC);
  });

  it("refuses the production Clerk frontend API when the founder names it", () => {
    expect(
      joined(p3PreviewEnvFailures(p3Env({ PRODUCTION_CLERK_FRONTEND_API: DEV_FRONTEND }))),
    ).toContain("belongs to the production instance");
  });
});

describe("P3 hosted health contract", () => {
  it("accepts a fully isolated, ready preview", () => {
    expect(p3HostedHealthFailures(healthy, SHA)).toEqual([]);
  });

  it("refuses the last observed Houze preview state", () => {
    const text = joined(
      p3HostedHealthFailures(
        {
          appMode: "production",
          dbConfigured: false,
          authenticatedWorkflowReady: false,
          launchReady: false,
          releaseSha: "deeadeea34cd6516a573b5f33a831263a07204fd",
        },
        SHA,
      ),
    );
    for (const expected of [
      "appMode is not preview",
      "dbConfigured is not true",
      "dbReachable is not true",
      "releaseSha does not match",
      "legalConfiguration.ready is not true",
      "authenticatedWorkflowReady is not true",
      "launchReady is not true",
    ]) {
      expect(text).toContain(expected);
    }
  });

  it("refuses a Vercel SSO body and a bare ok", () => {
    expect(joined(p3HostedHealthFailures("<html>Vercel Authentication</html>", SHA))).toContain(
      "not a JSON object",
    );
    expect(p3HostedHealthFailures({ ok: true, status: "healthy" }, SHA).length).toBeGreaterThan(5);
  });

  it("refuses an abbreviated expected SHA", () => {
    expect(joined(p3HostedHealthFailures(healthy, SHA.slice(0, 7)))).toContain(
      "expected release SHA is not a full commit SHA",
    );
  });
});

describe("P3 Playwright target", () => {
  const target = {
    PLAYWRIGHT_BASE_URL: P3_SITE,
    VERCEL_AUTOMATION_BYPASS_SECRET: "synthetic-bypass",
    P3_EXPECTED_RELEASE_SHA: SHA,
  };

  it("accepts the P3 Vercel preview with a bypass and full SHA", () => {
    expect(p3PlaywrightTargetFailures(target)).toEqual([]);
  });

  it("refuses production, the legacy preview, a missing bypass, and a short SHA", () => {
    expect(joined(p3PlaywrightTargetFailures({ ...target, PLAYWRIGHT_BASE_URL: "https://athletehouze.com" }))).toContain("production site");
    expect(joined(p3PlaywrightTargetFailures({ ...target, PLAYWRIGHT_BASE_URL: undefined }))).toContain("https origin");
    expect(joined(p3PlaywrightTargetFailures({ ...target, VERCEL_AUTOMATION_BYPASS_SECRET: "" }))).toContain("BYPASS_SECRET is missing");
    expect(joined(p3PlaywrightTargetFailures({ ...target, P3_EXPECTED_RELEASE_SHA: "458486b" }))).toContain("40-character");
  });

  it("enforces only on a required P3 run and never prints the bypass", () => {
    expect(() => enforceP3PlaywrightTarget({})).not.toThrow();
    expect(() =>
      enforceP3PlaywrightTarget({ AH_P3_ACCEPTANCE: "required", VERCEL_AUTOMATION_BYPASS_SECRET: "synthetic-bypass" }),
    ).toThrow(/PLAYWRIGHT_BASE_URL/);
    try {
      enforceP3PlaywrightTarget({ AH_P3_ACCEPTANCE: "required", VERCEL_AUTOMATION_BYPASS_SECRET: "synthetic-bypass" });
    } catch (error) {
      expect(String(error)).not.toContain("synthetic-bypass");
    }
  });
});

describe("P3 secret fingerprint", () => {
  it("is stable, short, and not the secret", () => {
    expect(p3SecretFingerprint(HMAC)).toBe(p3SecretFingerprint(` ${HMAC} `));
    expect(p3SecretFingerprint(HMAC)).toHaveLength(12);
    expect(p3SecretFingerprint(HMAC)).not.toContain(HMAC.slice(0, 8));
  });
});
