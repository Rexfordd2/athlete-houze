const DEMO_MUTATION_SAFE_ERRORS = [
  "Action not found",
  "Action is already completed",
  "Action requires human review approval before completion",
  "Invalid status",
  "Invalid completion payload",
  "Invalid payload",
  "Unknown agent",
  "status is required",
  "Invalid request body",
  "Demo mutations are disabled in production",
  "Recruiting board builds are not available in this environment",
  "Recruiting board updates are not available in this environment",
  "Recruiting builds are not configured yet. Please try again later.",
] as const;

export class DemoMutationBlockedError extends Error {
  constructor() {
    super("Demo mutations are disabled in production");
    this.name = "DemoMutationBlockedError";
  }
}

export class DevHealthBlockedError extends Error {
  constructor() {
    super("Developer health diagnostics are disabled in production");
    this.name = "DevHealthBlockedError";
  }
}

export class RecruitingBoardDevSeedBlockedError extends Error {
  constructor() {
    super("Recruiting board dev seed is disabled in production");
    this.name = "RecruitingBoardDevSeedBlockedError";
  }
}

export class RecruitingBoardBuildBlockedError extends Error {
  constructor(
    message = "Recruiting board builds are not available in this environment",
  ) {
    super(message);
    this.name = "RecruitingBoardBuildBlockedError";
  }
}

export class RecruitingBoardBuildConfigError extends Error {
  constructor(
    message = "Recruiting builds are not configured yet. Please try again later.",
  ) {
    super(message);
    this.name = "RecruitingBoardBuildConfigError";
  }
}

export class RecruitingBoardMutationBlockedError extends Error {
  constructor(
    message = "Recruiting board updates are not available in this environment",
  ) {
    super(message);
    this.name = "RecruitingBoardMutationBlockedError";
  }
}

export class DemoResetBlockedError extends Error {
  constructor() {
    super("Demo reset is disabled in this environment");
    this.name = "DemoResetBlockedError";
  }
}

export class OperatorUiBlockedError extends Error {
  constructor() {
    super("Operator UI is disabled in this environment");
    this.name = "OperatorUiBlockedError";
  }
}

export class AthleteIdNotAllowedError extends Error {
  constructor() {
    super("Athlete id is not allowlisted for mutations in this environment");
    this.name = "AthleteIdNotAllowedError";
  }
}

export class ParseExistingBlockedError extends Error {
  constructor() {
    super("Parse-existing is disabled in this environment");
    this.name = "ParseExistingBlockedError";
  }
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function isDemoMutationsEnabled(): boolean {
  if (
    process.env.APP_ENV === "preview" ||
    process.env.APP_ENV === "preview_readonly" ||
    process.env.APP_ENV === "demo_readonly"
  ) {
    return false;
  }
  if (process.env.APP_ENV === "demo_writable") {
    return process.env.ENABLE_DEMO_MUTATIONS === "true";
  }
  return !isProduction() || process.env.ENABLE_DEMO_MUTATIONS === "true";
}

export function isDemoResetEnabled(): boolean {
  if (!isDemoMutationsEnabled()) {
    return false;
  }
  return process.env.ENABLE_DEMO_RESET === "true";
}

export function isDevHealthEnabled(): boolean {
  return !isProduction() || process.env.ENABLE_DEV_HEALTH === "true";
}

/**
 * Founder / GTM / pilot / deployment surfaces.
 * Production default: off unless ENABLE_OPERATOR_UI=true or a valid OPERATOR_ACCESS_TOKEN is presented.
 * Development default: on (unless APP_ENV readonly).
 *
 * Cookie-less soft gate — not a full auth replacement.
 */
export function isOperatorUiEnabled(opts?: {
  token?: string | null;
  headerToken?: string | null;
}): boolean {
  if (isReadonlyDemoAppEnv()) return false;
  if (process.env.ENABLE_OPERATOR_UI === "true") return true;
  if (process.env.ENABLE_OPERATOR_UI === "false") {
    return operatorAccessTokenMatches(opts?.token, opts?.headerToken);
  }
  if (!isProduction()) return true;
  return operatorAccessTokenMatches(opts?.token, opts?.headerToken);
}

/**
 * Credential check only — never treats ENABLE_OPERATOR_UI as authorization.
 * Use for privileged queue reads and operator mutations.
 */
export function operatorAccessTokenMatches(
  queryToken?: string | null,
  headerToken?: string | null,
): boolean {
  const expected = process.env.OPERATOR_ACCESS_TOKEN?.trim();
  if (!expected) return false;
  const provided = (queryToken ?? headerToken ?? "").trim();
  if (!provided || provided.length !== expected.length) return false;
  // Constant-time-ish compare without importing crypto in edge-light paths.
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) {
    mismatch |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return mismatch === 0;
}

export function assertOperatorCredentialPresented(opts?: {
  token?: string | null;
  headerToken?: string | null;
}): void {
  if (!operatorAccessTokenMatches(opts?.token, opts?.headerToken)) {
    throw new OperatorUiBlockedError();
  }
}

/** Parse on-disk engine packages — blocked in production / readonly unless explicitly enabled. */
export function isParseExistingEnabled(): boolean {
  if (isReadonlyDemoAppEnv()) return false;
  if (process.env.ENABLE_PARSE_EXISTING === "true") return true;
  if (process.env.ENABLE_PARSE_EXISTING === "false") return false;
  return !isProduction();
}

/**
 * Soft ownership: mutations may only target allowlisted athlete IDs until real auth ships.
 * ALLOWED_ATHLETE_IDS=comma-separated UUIDs; always includes DEMO_ATHLETE_ID.
 */
export function getAllowedAthleteIds(
  env: NodeJS.ProcessEnv = process.env,
): readonly string[] {
  const demo =
    env.DEMO_ATHLETE_ID?.trim() ||
    "00000000-0000-4000-8000-000000000001";
  const extra = (env.ALLOWED_ATHLETE_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set([demo, ...extra]));
}

export function isAthleteIdAllowed(
  athleteId: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const id = athleteId.trim();
  if (!id) return false;
  return getAllowedAthleteIds(env).includes(id);
}

export function isRecruitingBoardDevSeedEnabled(): boolean {
  return !isProduction() || process.env.ENABLE_RECRUITING_BOARD_DEV_SEED === "true";
}

/**
 * Strict readonly demo aliases — force-disable Recruiting Board builds and
 * demo mutations. Plain `APP_ENV=preview` is the isolated football-beta Worker
 * marker and must still allow real external+db board builds (demo mutations stay
 * off via ENABLE_DEMO_MUTATIONS / other kill switches).
 */
function isReadonlyDemoAppEnv(): boolean {
  return (
    process.env.APP_ENV === "preview_readonly" ||
    process.env.APP_ENV === "demo_readonly"
  );
}

/**
 * Production external Recruiting Board builds require durable DB storage +
 * external engine credentials. Independent of ENABLE_DEMO_MUTATIONS.
 */
export function isRecruitingBoardProductionBuildConfigReady(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const storeRaw = (
    env.RECRUITING_BOARD_SESSION_STORE ??
    env.RECRUITING_BOARD_STORAGE ??
    ""
  )
    .trim()
    .toLowerCase();
  const isJson =
    storeRaw === "json" || storeRaw === "filesystem" || storeRaw === "fs";
  if (isJson) return false;

  const storeOk =
    storeRaw === "db" ||
    storeRaw === "drizzle" ||
    storeRaw === "postgres" ||
    storeRaw === "postgresql" ||
    (storeRaw === "" && env.NODE_ENV === "production");
  if (!storeOk) return false;

  const mode = (env.RECRUITING_ENGINE_MODE ?? "").trim().toLowerCase();
  if (mode !== "external") return false;

  return Boolean(
    env.DATABASE_URL?.trim() &&
      env.RECRUITING_ENGINE_SERVICE_URL?.trim() &&
      env.RECRUITING_ENGINE_SERVICE_TOKEN?.trim(),
  );
}

export function isRecruitingBoardBuildsEnabled(): boolean {
  if (isReadonlyDemoAppEnv()) return false;
  if (process.env.ENABLE_RECRUITING_BOARD_BUILDS === "false") return false;
  // Isolated preview Worker uses production-like Node + external+db config.
  if (process.env.APP_ENV === "preview") {
    return isRecruitingBoardProductionBuildConfigReady();
  }
  if (!isProduction()) return true;
  return isRecruitingBoardProductionBuildConfigReady();
}

/** Athlete verify / tracker / status updates — not gated by ENABLE_DEMO_MUTATIONS. */
export function isRecruitingBoardAthleteMutationsEnabled(): boolean {
  if (isReadonlyDemoAppEnv()) return false;
  if (!isProduction()) return true;
  return (
    isRecruitingBoardProductionBuildConfigReady() ||
    process.env.ENABLE_DEMO_MUTATIONS === "true"
  );
}

export function assertDemoMutationsAllowed(): void {
  if (!isDemoMutationsEnabled()) {
    throw new DemoMutationBlockedError();
  }
}

export function assertRecruitingBoardBuildsAllowed(): void {
  if (isReadonlyDemoAppEnv() || process.env.ENABLE_RECRUITING_BOARD_BUILDS === "false") {
    throw new RecruitingBoardBuildBlockedError();
  }
  if (process.env.APP_ENV === "preview") {
    if (!isRecruitingBoardProductionBuildConfigReady()) {
      throw new RecruitingBoardBuildConfigError();
    }
    return;
  }
  if (!isProduction()) return;
  if (!isRecruitingBoardProductionBuildConfigReady()) {
    throw new RecruitingBoardBuildConfigError();
  }
}

export function assertRecruitingBoardAthleteMutationsAllowed(): void {
  if (!isRecruitingBoardAthleteMutationsEnabled()) {
    throw new RecruitingBoardMutationBlockedError();
  }
}

export function assertDemoResetAllowed(): void {
  if (!isDemoResetEnabled()) {
    throw new DemoResetBlockedError();
  }
}

export function assertDevHealthEnabled(): void {
  if (!isDevHealthEnabled()) {
    throw new DevHealthBlockedError();
  }
}

export function assertRecruitingBoardDevSeedEnabled(): void {
  if (!isRecruitingBoardDevSeedEnabled()) {
    throw new RecruitingBoardDevSeedBlockedError();
  }
}

export function assertOperatorUiEnabled(opts?: {
  token?: string | null;
  headerToken?: string | null;
}): void {
  if (!isOperatorUiEnabled(opts)) {
    throw new OperatorUiBlockedError();
  }
}

export function assertParseExistingEnabled(): void {
  if (!isParseExistingEnabled()) {
    throw new ParseExistingBlockedError();
  }
}

export function assertAthleteIdAllowed(athleteId: string): void {
  if (!isAthleteIdAllowed(athleteId)) {
    throw new AthleteIdNotAllowedError();
  }
}

export function redactEnvVarNames(values: readonly string[]): string[] {
  if (!isProduction()) {
    return [...values];
  }
  return values.map(() => "[redacted]");
}

export function redactProductionError(
  error: unknown,
  fallback = "Operation failed",
): string {
  if (!isProduction()) {
    return error instanceof Error ? error.message : String(error);
  }

  const message = error instanceof Error ? error.message : fallback;
  if (DEMO_MUTATION_SAFE_ERRORS.some((safe) => message === safe)) {
    return message;
  }

  // Production responses use an allowlist. Driver strings can expose SQL,
  // table/column names, claim keys, internal ids, configuration names, or
  // wrapped causes even when they do not contain the word "database".
  return fallback;
}

/** Spec alias — redact errors returned to clients in production. */
export const redactErrorForClient = redactProductionError;

/** Spec alias — redact env variable names in client-facing status output. */
export function redactEnvStatusForClient(envStatus: {
  missing: readonly string[];
}): string[] {
  return redactEnvVarNames(envStatus.missing);
}

/** Spec alias */
export const assertDemoMutationAllowed = assertDemoMutationsAllowed;
/** Spec alias */
export const isDemoMutationAllowed = isDemoMutationsEnabled;
/** Spec alias */
export const isDevHealthAllowed = isDevHealthEnabled;