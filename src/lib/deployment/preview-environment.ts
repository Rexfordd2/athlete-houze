import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export const PRODUCTION_WORKER_NAME = "athlete-houze";
export const PREVIEW_WORKER_NAME = "athlete-houze-football-beta-preview";
export const PRODUCTION_WRANGLER_CONFIG = "wrangler.jsonc";
export const PREVIEW_WRANGLER_CONFIG = "wrangler.preview.jsonc";
export const PREVIEW_APP_ENV = "preview";

/**
 * Production Neon pooled hostname (fingerprint only; no credentials).
 * Must identify production, never the football-beta preview host family.
 */
export const PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT =
  "ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech";

/** Documented workers.dev pattern for this Cloudflare account. */
export const PREVIEW_WORKERS_DEV_URL_PATTERN =
  "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev";

export const PRODUCTION_HOSTS = [
  "athletehouze.com",
  "www.athletehouze.com",
] as const;

/** Sole branded custom domain allowed on the isolated preview Worker. */
export const PREVIEW_ALLOWED_CUSTOM_DOMAINS = [
  "beta.athletehouze.com",
] as const;

export function isProductionApexHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return (
    host === "athletehouze.com" || host === "www.athletehouze.com"
  );
}

/** True when a site URL points at production apex/www (not beta subdomain). */
export function isForbiddenProductionSiteUrl(siteUrl: string): boolean {
  try {
    return isProductionApexHostname(new URL(siteUrl).hostname);
  } catch {
    return true;
  }
}

/** Required secrets/names for preview deploy (values never logged). */
export const PREVIEW_REQUIRED_SECRETS = [
  "DATABASE_URL",
  "DEMO_ATHLETE_ID",
  "RECRUITING_ENGINE_SERVICE_URL",
  "RECRUITING_ENGINE_SERVICE_TOKEN",
] as const;

export const PREVIEW_REQUIRED_NON_SECRETS = [
  "APP_ENV",
  "RECRUITING_BOARD_SESSION_STORE",
  "PREVIEW_DATABASE_ASSERTION",
] as const;

export type PreviewCheckStatus = "pass" | "fail";

export interface PreviewCheckResult {
  key: string;
  status: PreviewCheckStatus;
  detail: string;
}

export interface ParsedWranglerConfig {
  name?: string;
  workers_dev?: boolean;
  routes?: Array<{ pattern?: string; custom_domain?: boolean } | string>;
  vars?: Record<string, string | undefined>;
  assets?: { directory?: string; binding?: string };
  ai?: { binding?: string };
  main?: string;
}

/** Strip JSONC comments and trailing commas for structured checks. */
export function parseJsoncObject(source: string): unknown {
  const withoutBlock = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const withoutLine = withoutBlock.replace(/^\s*\/\/.*$/gm, "");
  const withoutTrailingCommas = withoutLine.replace(/,(\s*[}\]])/g, "$1");
  return JSON.parse(withoutTrailingCommas) as unknown;
}

export function loadWranglerConfig(filePath: string): ParsedWranglerConfig {
  const raw = readFileSync(filePath, "utf8");
  const parsed = parseJsoncObject(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Invalid Wrangler config object: ${filePath}`);
  }
  return parsed as ParsedWranglerConfig;
}

export function routePatterns(config: ParsedWranglerConfig): string[] {
  if (!config.routes?.length) return [];
  return config.routes.map((route) =>
    typeof route === "string" ? route : (route.pattern ?? ""),
  );
}

/**
 * True when config text mentions production apex/www hosts.
 * Intentionally ignores `beta.athletehouze.com` (preview branded domain).
 */
export function configMentionsProductionHost(source: string): boolean {
  const lower = source.toLowerCase();
  // Match apex / www, but not the beta subdomain.
  return /(?<!beta\.)athletehouze\.com/.test(lower);
}

export function previewCustomDomainPolicy(
  preview: ParsedWranglerConfig,
  previewSource: string,
): PreviewCheckResult {
  const previewRoutes = routePatterns(preview);
  const allowed = new Set(
    PREVIEW_ALLOWED_CUSTOM_DOMAINS.map((d) => d.toLowerCase()),
  );
  const forbidden = previewRoutes.filter(
    (pattern) => !allowed.has(pattern.toLowerCase()),
  );
  const hasProdHostMention = configMentionsProductionHost(previewSource);
  const onlyAllowed =
    previewRoutes.length > 0 &&
    forbidden.length === 0 &&
    previewRoutes.every((pattern) => allowed.has(pattern.toLowerCase()));
  const none = previewRoutes.length === 0 && !hasProdHostMention;

  if (none) {
    return {
      key: "preview_custom_domain_policy",
      status: "pass",
      detail: "no routes / custom domains in preview config",
    };
  }
  if (onlyAllowed && !hasProdHostMention) {
    return {
      key: "preview_custom_domain_policy",
      status: "pass",
      detail: `preview custom domain(s): ${previewRoutes.join(", ")}`,
    };
  }
  return {
    key: "preview_custom_domain_policy",
    status: "fail",
    detail: hasProdHostMention
      ? "preview config mentions production apex/www hosts"
      : `preview routes must be empty or only ${PREVIEW_ALLOWED_CUSTOM_DOMAINS.join(", ")}; got: ${previewRoutes.join(", ") || "(none)"}`,
  };
}

export function databaseHostFingerprint(databaseUrl: string): string | null {
  try {
    const normalized = databaseUrl.replace(/^postgresql:/i, "http:");
    const host = new URL(normalized).hostname.toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

/**
 * Production DB detection uses operator-supplied non-secret fingerprint metadata
 * (hostname), never a committed connection string.
 */
export function isClassifiedProductionDatabase(
  databaseUrl: string,
  productionHostFingerprint: string | undefined,
): boolean {
  const fingerprint = productionHostFingerprint?.trim().toLowerCase();
  if (!fingerprint) return false;
  const host = databaseHostFingerprint(databaseUrl);
  if (!host) return false;
  return host === fingerprint || host.endsWith(`.${fingerprint}`);
}

export function previewDatabaseAssertionAccepted(
  assertion: string | undefined,
): boolean {
  return assertion?.trim() === "confirmed_non_production";
}

export function packageScriptsSelectPreviewConfig(packageJson: {
  scripts?: Record<string, string>;
}): boolean {
  const build = packageJson.scripts?.["build:sites:preview"] ?? "";
  const deploy = packageJson.scripts?.["deploy:sites:preview"] ?? "";
  const predeploy = packageJson.scripts?.["predeploy:preview"] ?? "";
  return (
    build.includes("build-sites-preview") &&
    deploy.includes("deploy-sites-preview") &&
    predeploy.includes("predeploy-preview-check")
  );
}

/**
 * Production scripts may invoke OpenNext directly or through the
 * `scripts/build-sites.ts` / `scripts/deploy-sites.ts` wrappers that add the
 * tools/ privacy scrub. Either form is accepted; selecting the preview
 * Wrangler config from a production script never is.
 */
export function packageScriptsSelectProductionConfig(
  packageJson: { scripts?: Record<string, string> },
): boolean {
  const deploy = packageJson.scripts?.["deploy:sites"] ?? "";
  const build = packageJson.scripts?.["build:sites"] ?? "";
  const deploySelectsProduction =
    deploy.includes("opennextjs-cloudflare deploy") ||
    deploy.includes("scripts/deploy-sites.ts");
  const buildSelectsProduction =
    build.includes("opennextjs-cloudflare build") ||
    build.includes("scripts/build-sites.ts");
  return (
    deploySelectsProduction &&
    !deploy.includes(PREVIEW_WRANGLER_CONFIG) &&
    buildSelectsProduction &&
    !build.includes(PREVIEW_WRANGLER_CONFIG)
  );
}

export function findBundledToolsPath(repoRoot: string): string | null {
  const openNextRoot = path.join(repoRoot, ".open-next");
  if (!existsSync(openNextRoot)) return null;
  return findToolsPathUnder(openNextRoot);
}

/** Removes any tools/ tree accidentally traced into .open-next (defense in depth). */
export function scrubToolsFromOpenNextBundle(repoRoot: string): string[] {
  const removed: string[] = [];
  let leak = findBundledToolsPath(repoRoot);
  while (leak) {
    rmSync(leak, { recursive: true, force: true });
    removed.push(leak);
    leak = findBundledToolsPath(repoRoot);
  }
  return removed;
}

export function toolsDirWouldBePackaged(repoRoot: string): PreviewCheckResult {
  const previewConfigPath = path.join(repoRoot, PREVIEW_WRANGLER_CONFIG);
  if (!existsSync(previewConfigPath)) {
    return {
      key: "tools_packaging",
      status: "fail",
      detail: `${PREVIEW_WRANGLER_CONFIG} missing`,
    };
  }
  const source = readFileSync(previewConfigPath, "utf8");
  if (source.includes("tools/football-contact-engine")) {
    return {
      key: "tools_packaging",
      status: "fail",
      detail: "preview Wrangler config references tools/",
    };
  }

  const config = loadWranglerConfig(previewConfigPath);
  const assetsDir = config.assets?.directory ?? "";
  if (assetsDir.includes("tools")) {
    return {
      key: "tools_packaging",
      status: "fail",
      detail: "assets.directory points at tools/",
    };
  }

  const openNextRoot = path.join(repoRoot, ".open-next");
  if (existsSync(openNextRoot)) {
    const leak = findToolsPathUnder(openNextRoot);
    if (leak) {
      return {
        key: "tools_packaging",
        status: "fail",
        detail: `tools/ path present under .open-next: ${path.relative(repoRoot, leak)}`,
      };
    }
  }

  return {
    key: "tools_packaging",
    status: "pass",
    detail: "preview package inputs do not include tools/",
  };
}

function findToolsPathUnder(root: string, depth = 0): string | null {
  if (depth > 12) return null;
  let entries: string[];
  try {
    entries = readdirSync(root);
  } catch {
    return null;
  }
  for (const entry of entries) {
    const full = path.join(root, entry);
    if (entry === "tools") {
      const engine = path.join(full, "football-contact-engine");
      if (existsSync(engine)) return engine;
      return full;
    }
    if (entry === "football-contact-engine") {
      return full;
    }
    try {
      if (statSync(full).isDirectory()) {
        // Skip huge vendor trees for speed; tools never nest under node_modules here.
        if (entry === "node_modules" || entry === ".git") continue;
        const nested = findToolsPathUnder(full, depth + 1);
        if (nested) return nested;
      }
    } catch {
      // ignore unreadable entries
    }
  }
  return null;
}

export function gitWorkingTreeClean(repoRoot: string): PreviewCheckResult {
  const result = spawnSync("git", ["status", "--porcelain"], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    return {
      key: "git_clean",
      status: "fail",
      detail: "unable to read git status",
    };
  }
  const dirty = (result.stdout ?? "").trim();
  if (dirty) {
    return {
      key: "git_clean",
      status: "fail",
      detail: "working tree is dirty",
    };
  }
  return { key: "git_clean", status: "pass", detail: "working tree clean" };
}

export function gitHeadMatchesRemoteTip(
  repoRoot: string,
  branch?: string,
): PreviewCheckResult {
  const local = spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const remoteRef = branch ? `origin/${branch}` : "@{u}";
  const remote = spawnSync("git", ["rev-parse", remoteRef], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (local.status !== 0 || remote.status !== 0) {
    return {
      key: "git_remote_match",
      status: "fail",
      detail: branch
        ? `unable to resolve HEAD or origin/${branch}`
        : "unable to resolve HEAD or the current branch upstream (@{u})",
    };
  }
  const localSha = (local.stdout ?? "").trim();
  const remoteSha = (remote.stdout ?? "").trim();
  if (!localSha || !remoteSha || localSha !== remoteSha) {
    return {
      key: "git_remote_match",
      status: "fail",
      detail: `local HEAD does not match ${remoteRef}`,
    };
  }
  return {
    key: "git_remote_match",
    status: "pass",
    detail: `HEAD matches ${remoteRef}`,
  };
}

export function validatePreviewWranglerIsolation(
  preview: ParsedWranglerConfig,
  production: ParsedWranglerConfig,
  previewSource: string,
): PreviewCheckResult[] {
  const checks: PreviewCheckResult[] = [];

  const previewName = String(preview.name ?? "");
  const productionName = String(production.name ?? "");
  checks.push({
    key: "preview_worker_name",
    status:
      previewName === PREVIEW_WORKER_NAME && previewName !== productionName
        ? "pass"
        : "fail",
    detail: `preview name=${preview.name ?? "(missing)"}`,
  });

  checks.push({
    key: "production_worker_unchanged",
    status:
      production.name === PRODUCTION_WORKER_NAME ? "pass" : "fail",
    detail: `production name=${production.name ?? "(missing)"}`,
  });

  checks.push(previewCustomDomainPolicy(preview, previewSource));

  const productionRoutes = routePatterns(production);
  checks.push({
    key: "production_routes_preserved",
    status:
      productionRoutes.includes("athletehouze.com") &&
      productionRoutes.includes("www.athletehouze.com")
        ? "pass"
        : "fail",
    detail: `production routes=${productionRoutes.join(", ") || "(none)"}`,
  });

  checks.push({
    key: "preview_workers_dev",
    status: preview.workers_dev === true ? "pass" : "fail",
    detail: `workers_dev=${String(preview.workers_dev)}`,
  });

  const appEnv = preview.vars?.APP_ENV;
  checks.push({
    key: "preview_app_env",
    status: appEnv === PREVIEW_APP_ENV ? "pass" : "fail",
    detail: `APP_ENV=${appEnv ?? "(missing)"}`,
  });

  checks.push({
    key: "preview_not_production_app_env",
    status: appEnv !== "production" ? "pass" : "fail",
    detail: `APP_ENV must not be production (got ${appEnv ?? "missing"})`,
  });

  checks.push({
    key: "preview_session_store_db",
    status:
      preview.vars?.RECRUITING_BOARD_SESSION_STORE === "db"
        ? "pass"
        : "fail",
    detail: `RECRUITING_BOARD_SESSION_STORE=${preview.vars?.RECRUITING_BOARD_SESSION_STORE ?? "(missing)"}`,
  });

  checks.push({
    key: "preview_workers_ai_binding",
    status: preview.ai?.binding === "AI" ? "pass" : "fail",
    detail: `preview ai.binding=${preview.ai?.binding ?? "(missing)"}`,
  });

  checks.push({
    key: "preview_ai_provider_workers_ai",
    status: preview.vars?.AI_PROVIDER === "workers_ai" ? "pass" : "fail",
    detail: `AI_PROVIDER=${preview.vars?.AI_PROVIDER ?? "(missing)"}`,
  });

  checks.push({
    key: "production_no_workers_ai_binding",
    status: production.ai?.binding ? "fail" : "pass",
    detail: production.ai?.binding
      ? `production unexpectedly declares ai.binding=${production.ai.binding}`
      : "production has no Workers AI binding",
  });

  return checks;
}

export function validatePreviewRuntimeEnv(
  env: Record<string, string | undefined>,
): PreviewCheckResult[] {
  const checks: PreviewCheckResult[] = [];
  const appEnv = env.APP_ENV?.trim();

  checks.push({
    key: "runtime_app_env",
    status:
      appEnv === PREVIEW_APP_ENV || appEnv === "preview_readonly"
        ? "pass"
        : "fail",
    detail: `shell APP_ENV=${appEnv ?? "(missing)"} — set APP_ENV=preview for preview deploy guards`,
  });

  checks.push({
    key: "runtime_not_production_app_env",
    status: appEnv !== "production" ? "pass" : "fail",
    detail: "APP_ENV must not be production for preview deploy",
  });

  const dbUrl = env.DATABASE_URL?.trim();
  checks.push({
    key: "database_url_present",
    status: dbUrl ? "pass" : "fail",
    detail: dbUrl ? "DATABASE_URL is set" : "DATABASE_URL is missing",
  });

  const assertion = env.PREVIEW_DATABASE_ASSERTION?.trim();
  checks.push({
    key: "preview_database_assertion",
    status: previewDatabaseAssertionAccepted(assertion) ? "pass" : "fail",
    detail: previewDatabaseAssertionAccepted(assertion)
      ? "PREVIEW_DATABASE_ASSERTION=confirmed_non_production"
      : "PREVIEW_DATABASE_ASSERTION must be confirmed_non_production",
  });

  if (dbUrl) {
    const prodFingerprint = env.PRODUCTION_DATABASE_HOST_FINGERPRINT;
    const isProd = isClassifiedProductionDatabase(dbUrl, prodFingerprint);
    checks.push({
      key: "database_not_production",
      status: isProd ? "fail" : "pass",
      detail: isProd
        ? "DATABASE_URL host matches PRODUCTION_DATABASE_HOST_FINGERPRINT"
        : prodFingerprint?.trim()
          ? "DATABASE_URL host does not match production fingerprint"
          : "no PRODUCTION_DATABASE_HOST_FINGERPRINT set; relying on PREVIEW_DATABASE_ASSERTION + operator verification",
    });
  }

  for (const key of PREVIEW_REQUIRED_SECRETS) {
    if (key === "DATABASE_URL") continue;
    checks.push({
      key: `secret_${key}`,
      status: env[key]?.trim() ? "pass" : "fail",
      detail: env[key]?.trim() ? `${key} is set` : `${key} is missing`,
    });
  }

  const store = env.RECRUITING_BOARD_SESSION_STORE?.trim().toLowerCase();
  checks.push({
    key: "session_store_db",
    status: store === "db" ? "pass" : "fail",
    detail: store
      ? `RECRUITING_BOARD_SESSION_STORE=${store}`
      : "RECRUITING_BOARD_SESSION_STORE missing (preview requires db)",
  });

  return checks;
}

export function summarizeChecks(checks: PreviewCheckResult[]): {
  passed: number;
  failed: number;
  failedKeys: string[];
} {
  const failedKeys = checks.filter((c) => c.status === "fail").map((c) => c.key);
  return {
    passed: checks.filter((c) => c.status === "pass").length,
    failed: failedKeys.length,
    failedKeys,
  };
}
