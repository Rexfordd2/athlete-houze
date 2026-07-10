import path from "node:path";
import { fileURLToPath } from "node:url";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

export interface ServiceConfig {
  host: string;
  port: number;
  serviceToken: string;
  engineRoot: string;
  workRoot: string;
  pythonCommand: string;
  repoRoot: string;
  version: string;
  buildSha: string | null;
  buildTime: string | null;
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function resolveRepoRoot(): string {
  return path.resolve(moduleDir, "../../..");
}

export function resolveEngineRoot(repoRoot: string): string {
  const configured = process.env.FOOTBALL_CONTACT_ENGINE_ROOT?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.join(repoRoot, "tools", "football-contact-engine");
}

export function resolveWorkRoot(repoRoot: string): string {
  const configured = process.env.RECRUITING_ENGINE_WORK_ROOT?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.join(repoRoot, "services", "recruiting-engine", ".work");
}

export function resolveServiceBuildInfo(): {
  version: string;
  buildSha: string | null;
  buildTime: string | null;
} {
  return {
    version:
      process.env.RECRUITING_ENGINE_VERSION?.trim() ||
      process.env.npm_package_version?.trim() ||
      "0.1.0",
    buildSha: process.env.RECRUITING_ENGINE_BUILD_SHA?.trim() || null,
    buildTime: process.env.RECRUITING_ENGINE_BUILD_TIME?.trim() || null,
  };
}

/**
 * Public health payload — never includes tokens, work paths, or engine roots.
 */
export function buildHealthResponse(config?: {
  version?: string;
  buildSha?: string | null;
  buildTime?: string | null;
}) {
  const info = config
    ? {
        version: config.version ?? "0.1.0",
        buildSha: config.buildSha ?? null,
        buildTime: config.buildTime ?? null,
      }
    : resolveServiceBuildInfo();

  return {
    status: "ok" as const,
    service: "recruiting-engine",
    version: info.version,
    build: {
      sha: info.buildSha,
      time: info.buildTime,
    },
  };
}

export function loadServiceConfig(): ServiceConfig {
  const repoRoot = resolveRepoRoot();
  const port = Number.parseInt(process.env.RECRUITING_ENGINE_PORT ?? "8787", 10);
  const build = resolveServiceBuildInfo();

  return {
    host: process.env.RECRUITING_ENGINE_HOST ?? "0.0.0.0",
    port: Number.isFinite(port) ? port : 8787,
    serviceToken: requireEnv("RECRUITING_ENGINE_SERVICE_TOKEN"),
    engineRoot: resolveEngineRoot(repoRoot),
    workRoot: resolveWorkRoot(repoRoot),
    pythonCommand: process.env.RECRUITING_ENGINE_PYTHON ?? "python",
    repoRoot,
    version: build.version,
    buildSha: build.buildSha,
    buildTime: build.buildTime,
  };
}
