import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  PREVIEW_ENV_FILENAME,
  PREVIEW_REQUIRED_CLERK_PUBLIC_VARS,
  clerkSecretKeyNotRequiredForPreviewBuild,
  isEnvVarPresent,
  previewClerkPublicEnvReady,
  validatePreviewClerkPublicEnv,
} from "./load-preview-env";
import { packageScriptsSelectProductionConfig } from "./preview-environment";

const root = process.cwd();

describe("preview env loader + Clerk public vars", () => {
  it("requires the five current Clerk public variable names (not deprecated AFTER_*)", () => {
    expect([...PREVIEW_REQUIRED_CLERK_PUBLIC_VARS]).toEqual([
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
      "NEXT_PUBLIC_CLERK_SIGN_IN_URL",
      "NEXT_PUBLIC_CLERK_SIGN_UP_URL",
      "NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL",
      "NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL",
    ]);
    expect(PREVIEW_REQUIRED_CLERK_PUBLIC_VARS).not.toContain(
      "NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL",
    );
    expect(PREVIEW_REQUIRED_CLERK_PUBLIC_VARS).not.toContain(
      "NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL",
    );
  });

  it("presence checks are fail-closed when vars are missing", () => {
    const checks = validatePreviewClerkPublicEnv({});
    expect(checks.every((c) => c.status === "fail")).toBe(true);
    expect(previewClerkPublicEnvReady({})).toBe(false);
  });

  it("presence checks pass when all five vars are non-empty", () => {
    const env = Object.fromEntries(
      PREVIEW_REQUIRED_CLERK_PUBLIC_VARS.map((k) => [k, "set"]),
    );
    expect(previewClerkPublicEnvReady(env)).toBe(true);
    expect(
      validatePreviewClerkPublicEnv(env).every((c) => c.status === "pass"),
    ).toBe(true);
  });

  it("does not require CLERK_SECRET_KEY at preview build/preflight", () => {
    const check = clerkSecretKeyNotRequiredForPreviewBuild();
    expect(check.status).toBe("pass");
    expect(isEnvVarPresent({}, "CLERK_SECRET_KEY")).toBe(false);
  });

  it("preview scripts load via run-with-preview-env wrapper", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf8"),
    ) as { scripts?: Record<string, string> };
    for (const key of [
      "build:sites:preview",
      "predeploy:preview",
      "deploy:sites:preview",
      "smoke:preview",
    ] as const) {
      expect(pkg.scripts?.[key]).toContain("run-with-preview-env");
    }
    expect(pkg.scripts?.["build:sites:preview"]).toContain("build-sites-preview");
    expect(pkg.scripts?.["predeploy:preview"]).toContain("predeploy-preview-check");
  });

  it("ordinary production build/deploy scripts do not load preview env", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf8"),
    ) as { scripts?: Record<string, string> };
    expect(packageScriptsSelectProductionConfig(pkg)).toBe(true);
    expect(pkg.scripts?.build).toBe("next build --webpack");
    expect(pkg.scripts?.build).not.toContain("run-with-preview-env");
    expect(pkg.scripts?.build).not.toContain(PREVIEW_ENV_FILENAME);
    expect(pkg.scripts?.["deploy:sites"]).toContain("scripts/deploy-sites.ts");
    expect(pkg.scripts?.["deploy:sites"]).not.toContain("run-with-preview-env");
    expect(pkg.scripts?.["deploy:sites"]).not.toContain(PREVIEW_ENV_FILENAME);

    // The production wrapper adds the tools/ scrub only; it must not pull in
    // preview env loading the way the preview scripts do.
    const deployScript = readFileSync(
      path.join(root, "scripts/deploy-sites.ts"),
      "utf8",
    );
    const buildScript = readFileSync(
      path.join(root, "scripts/build-sites.ts"),
      "utf8",
    );
    for (const script of [deployScript, buildScript]) {
      expect(script).not.toContain("loadPreviewEnv");
      expect(script).not.toContain(PREVIEW_ENV_FILENAME);
    }
  });

  it("build-sites-preview and predeploy reference loadPreviewEnv / Clerk checks", () => {
    const build = readFileSync(
      path.join(root, "scripts/build-sites-preview.ts"),
      "utf8",
    );
    const predeploy = readFileSync(
      path.join(root, "scripts/predeploy-preview-check.ts"),
      "utf8",
    );
    const wrapper = readFileSync(
      path.join(root, "scripts/run-with-preview-env.ts"),
      "utf8",
    );
    expect(build).toContain("loadPreviewEnv");
    expect(build).toContain("previewClerkPublicEnvReady");
    expect(predeploy).toContain("validatePreviewClerkPublicEnv");
    expect(predeploy).toContain("loadPreviewEnv");
    expect(wrapper).toContain(PREVIEW_ENV_FILENAME);
    expect(wrapper).toContain("validatePreviewClerkPublicEnv");
    expect(wrapper).not.toContain("CLERK_SECRET_KEY is required");
  });

  it("environment files remain ignored by .gitignore", () => {
    const gitignore = readFileSync(path.join(root, ".gitignore"), "utf8");
    expect(gitignore).toMatch(/^\.env\*/m);
  });

  it("CLERK_SECRET_KEY is absent from tracked client configuration sources", () => {
    const clientSources = [
      "src/components/auth/AppClerkProvider.tsx",
      "src/components/auth/AuthCheckSignOut.tsx",
      "src/app/layout.tsx",
      "src/app/sign-in/[[...sign-in]]/page.tsx",
      "src/app/sign-up/[[...sign-up]]/page.tsx",
      "wrangler.preview.jsonc",
      "wrangler.jsonc",
    ];
    for (const rel of clientSources) {
      const source = readFileSync(path.join(root, rel), "utf8");
      expect(source).not.toMatch(/CLERK_SECRET_KEY\s*=/);
      if (rel.includes("components/auth") || rel.includes("app/")) {
        expect(source).not.toContain("process.env.CLERK_SECRET_KEY");
      }
    }
  });
});
