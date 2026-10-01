import { describe, expect, it } from "vitest";
import {
  assertLiveClerkPair,
  assertLivePublishableForBuild,
  classifyClerkKey,
  parseEnvFile,
  productionBuildChildEnv,
  resolveProductionClerkInputs,
} from "./load-production-release-env";

describe("production release Clerk env", () => {
  it("classifies live vs test keys without needing values beyond the prefix", () => {
    expect(classifyClerkKey("pk_live_abc")).toBe("pk_live");
    expect(classifyClerkKey("pk_test_abc")).toBe("pk_test");
    expect(classifyClerkKey("sk_live_abc")).toBe("sk_live");
    expect(classifyClerkKey("sk_test_abc")).toBe("sk_test");
    expect(classifyClerkKey("")).toBe("empty");
  });

  it("ignores ambient pk_test when resolving production inputs", () => {
    const inputs = resolveProductionClerkInputs(
      {},
      { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_ambient", CLERK_SECRET_KEY: "sk_test_ambient" },
    );
    expect(inputs.publishableClass).toBe("empty");
    expect(inputs.secretClass).toBe("empty");
    expect(() => assertLivePublishableForBuild(inputs)).toThrow(/pk_live_/);
  });

  it("prefers the gitignored release file live pair over ambient test keys", () => {
    const inputs = resolveProductionClerkInputs(
      {
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_fromfile",
        CLERK_SECRET_KEY: "sk_live_fromfile",
      },
      { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_ambient", CLERK_SECRET_KEY: "sk_test_ambient" },
    );
    expect(inputs.publishableClass).toBe("pk_live");
    expect(inputs.secretClass).toBe("sk_live");
    expect(() => assertLiveClerkPair(inputs)).not.toThrow();
  });

  it("refuses test-class pairs", () => {
    expect(() =>
      assertLiveClerkPair({
        publishableKey: "pk_test_x",
        secretKey: "sk_test_x",
        publishableClass: "pk_test",
        secretClass: "sk_test",
      }),
    ).toThrow(/pk_test_/);
  });

  it("strips the secret and DATABASE_URL from the production build child env", () => {
    const env = productionBuildChildEnv(
      {
        publishableKey: "pk_live_fromfile",
        secretKey: "sk_live_fromfile",
        publishableClass: "pk_live",
        secretClass: "sk_live",
      },
      {
        CLERK_SECRET_KEY: "sk_live_fromfile",
        DATABASE_URL: "postgresql://example/neondb",
        NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_should_not_win",
      },
    );
    expect(env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY).toBe("pk_live_fromfile");
    expect(env.CLERK_SECRET_KEY).toBeUndefined();
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.NEXT_PUBLIC_CLERK_SIGN_IN_URL).toBe("/sign-in");
  });

  it("parses the release env file without treating comments as values", () => {
    const parsed = parseEnvFile(
      "# NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_comment\nNEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_real\n",
    );
    expect(parsed.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY).toBe("pk_live_real");
  });
});
