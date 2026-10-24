import path from "node:path";
import { access, constants } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

export interface ServiceConfig {
  host: string;
  port: number;
  serviceToken: string;
  engineRoot: string;
  workRoot: string;
  dataDir: string;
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

export function resolveWorkRoot(repoRoot: string, dataDir: string): string {
  const configured = process.env.RECRUITING_ENGINE_WORK_ROOT?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  // Prefer work scratch under the durable data volume when present.
  return path.join(dataDir, "work");
}

export function resolveDataDir(repoRoot: string): string {
  const configured = process.env.RECRUITING_ENGINE_DATA_DIR?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.join(repoRoot, "services", "recruiting-engine", ".local-data");
}

export function resolveListenPort(): number {
  // Render and most PaaS inject PORT; keep RECRUITING_ENGINE_PORT for local/docker.
  const raw =
    process.env.PORT?.trim() ||
    process.env.RECRUITING_ENGINE_PORT?.trim() ||
    "8787";
  const port = Number.parseInt(raw, 10);
  return Number.isFinite(port) ? port : 8787;
}

const FULL_GIT_SHA = /^[0-9a-f]{40}$/;

/** A release identity is a full Git commit. Placeholders such as "unknown" are absent. */
export function normalizeBuildSha(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toLowerCase() ?? "";
  return FULL_GIT_SHA.test(trimmed) ? trimmed : null;
}

export function resolveServiceBuildInfo(
  env: NodeJS.ProcessEnv = process.env,
): {
  version: string;
  buildSha: string | null;
  buildTime: string | null;
} {
  const buildTime = env.RECRUITING_ENGINE_BUILD_TIME?.trim() || null;
  return {
    version:
      env.RECRUITING_ENGINE_VERSION?.trim() ||
      env.npm_package_version?.trim() ||
      "0.1.0",
    buildSha:
      normalizeBuildSha(env.RECRUITING_ENGINE_BUILD_SHA) ??
      normalizeBuildSha(env.RENDER_GIT_COMMIT),
    buildTime: buildTime && buildTime.toLowerCase() !== "unknown" ? buildTime : null,
  };
}

/**
 * Public health payload — never includes tokens, work paths, or engine roots.
 */
export function buildHealthResponse(config?: {
  version?: string;
  buildSha?: string | null;
  buildTime?: string | null;
  ready?: boolean;
}) {
  const info = config
    ? {
        version: config.version ?? "0.1.0",
        buildSha: config.buildSha ?? null,
        buildTime: config.buildTime ?? null,
      }
    : resolveServiceBuildInfo();

  return {
    status: config?.ready === false ? ("degraded" as const) : ("ok" as const),
    service: "recruiting-engine",
    version: info.version,
    build: {
      sha: normalizeBuildSha(info.buildSha),
      time:
        info.buildTime && info.buildTime.toLowerCase() !== "unknown"
          ? info.buildTime
          : null,
    },
  };
}

export async function assertRuntimeReady(config: ServiceConfig): Promise<{
  ready: boolean;
  reason?: string;
}> {
  try {
    await access(config.engineRoot, constants.R_OK);
  } catch {
    return { ready: false, reason: "engine_root_unavailable" };
  }
  try {
    await access(path.join(config.engineRoot, "run.py"), constants.R_OK);
  } catch {
    return { ready: false, reason: "engine_entrypoint_unavailable" };
  }
  try {
    // Data dir must exist or be creatable by the process owner.
    const { mkdir } = await import("node:fs/promises");
    await mkdir(config.dataDir, { recursive: true });
    await access(config.dataDir, constants.W_OK);
  } catch {
    return { ready: false, reason: "data_dir_unavailable" };
  }
  return { ready: true };
}

export function loadServiceConfig(): ServiceConfig {
  const repoRoot = resolveRepoRoot();
  const dataDir = resolveDataDir(repoRoot);
  const build = resolveServiceBuildInfo();

  return {
    host: process.env.RECRUITING_ENGINE_HOST ?? "0.0.0.0",
    port: resolveListenPort(),
    serviceToken: requireEnv("RECRUITING_ENGINE_SERVICE_TOKEN"),
    engineRoot: resolveEngineRoot(repoRoot),
    workRoot: resolveWorkRoot(repoRoot, dataDir),
    dataDir,
    pythonCommand: process.env.RECRUITING_ENGINE_PYTHON ?? "python",
    repoRoot,
    version: build.version,
    buildSha: build.buildSha,
    buildTime: build.buildTime,
  };
}
