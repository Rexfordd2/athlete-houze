import * as fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";

/** Resolve local files from the checkout, never the terminal's current folder. */
export const PREVIEW_REPOSITORY_ROOT = path.resolve(__dirname, "../../..");
export const PREVIEW_SETTINGS_FILE = ".env.preview.local";
export const TEST_SETTINGS_FILE = "e2e/.env.clerk.testing.local";

const SHARED_KEYS = [
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "DATABASE_URL",
  "PRODUCTION_DATABASE_HOST_FINGERPRINT",
  "PREVIEW_DATABASE_ASSERTION",
] as const;

export const PREVIEW_SETTINGS_KEYS = [
  ...SHARED_KEYS,
  "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID",
  "DEMO_ATHLETE_ID", "RECRUITING_ENGINE_SERVICE_URL", "RECRUITING_ENGINE_SERVICE_TOKEN",
  "APP_ENV", "RECRUITING_BOARD_SESSION_STORE", "NEXT_PUBLIC_DEMO_MODE",
  "NEXT_PUBLIC_CLERK_SIGN_IN_URL", "NEXT_PUBLIC_CLERK_SIGN_UP_URL",
  "NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL",
  "NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL",
  "SITE_URL", "PREVIEW_SITE_URL", "NEXT_PUBLIC_SITE_URL",
] as const;

/** Only credentials/target settings may override stale shell values in tests. */
export const TEST_SETTINGS_KEYS = [
  ...SHARED_KEYS,
  "CLERK_SECRET_KEY", "CLERK_PUBLISHABLE_KEY",
  "E2E_USER_A_EMAIL", "E2E_USER_B_EMAIL", "E2E_USER_C_EMAIL",
  "CLERK_TEST_USER_A_EMAIL", "CLERK_TEST_USER_B_EMAIL", "CLERK_TEST_USER_C_EMAIL",
  "PLAYWRIGHT_BASE_URL",
  "VERCEL_AUTOMATION_BYPASS_SECRET",
] as const;

export const PREVIEW_INPUT_KEYS = [
  "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID",
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY",
  "DATABASE_URL", "PRODUCTION_DATABASE_HOST_FINGERPRINT",
  "PREVIEW_DATABASE_ASSERTION", "DEMO_ATHLETE_ID",
  "RECRUITING_ENGINE_SERVICE_URL", "RECRUITING_ENGINE_SERVICE_TOKEN",
  "E2E_USER_A_EMAIL", "E2E_USER_B_EMAIL", "E2E_USER_C_EMAIL",
] as const;

const PREVIEW_URL = "https://athlete-houze-football-beta-preview.athlete-houze.workers.dev";
const DEFAULTS = {
  APP_ENV: "preview",
  RECRUITING_BOARD_SESSION_STORE: "db",
  NEXT_PUBLIC_DEMO_MODE: "false",
  NEXT_PUBLIC_CLERK_SIGN_IN_URL: "/sign-in",
  NEXT_PUBLIC_CLERK_SIGN_UP_URL: "/sign-up",
  NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL: "/dashboard/setup",
  NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL: "/dashboard/setup",
  SITE_URL: PREVIEW_URL,
  PREVIEW_SITE_URL: PREVIEW_URL,
  NEXT_PUBLIC_SITE_URL: PREVIEW_URL,
};

export class LocalPreviewSettingsError extends Error {}

function readSnapshot(file: string): string | null {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new LocalPreviewSettingsError(`Use a regular file for ${path.basename(file)}.`);
    }
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    if (error instanceof LocalPreviewSettingsError) throw error;
    throw new LocalPreviewSettingsError(`Cannot read ${path.basename(file)}; check file permissions.`);
  }
}

export function readSavedPreviewSettings(root = PREVIEW_REPOSITORY_ROOT) {
  const preview = readSnapshot(path.join(root, PREVIEW_SETTINGS_FILE));
  const canonical = readSnapshot(path.join(root, TEST_SETTINGS_FILE));
  const testing = canonical ?? readSnapshot(path.join(root, ".env.clerk.testing.local"));
  return {
    preview: dotenv.parse(preview ?? ""),
    testing: dotenv.parse(testing ?? ""),
    previewExists: preview !== null,
    testingExists: testing !== null,
  };
}

/** Quote for dotenv, not for a shell. Verify literal characters survive parsing. */
export function serializeLocalEnv(values: Record<string, string>): string {
  const lines = ["# Local preview settings. Never commit or share this file."];
  for (const [key, value] of Object.entries(values)) {
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key) || value.includes("\0")) {
      throw new LocalPreviewSettingsError("An environment entry cannot be represented safely; no files were changed.");
    }
    let assignment: string | undefined;
    for (const quote of ["'", '"', "`", ""]) {
      if (quote && value.includes(quote)) continue;
      const candidate = `${key}=${quote}${value}${quote}\n`;
      if (dotenv.parse(candidate)[key] === value) {
        assignment = candidate.trimEnd();
        break;
      }
    }
    if (!assignment) {
      throw new LocalPreviewSettingsError(`${key} cannot be saved losslessly; no files were changed.`);
    }
    lines.push(assignment);
  }
  const result = lines.join("\n") + "\n";
  const parsed = dotenv.parse(result);
  if (Object.keys(parsed).length !== Object.keys(values).length ||
      Object.entries(values).some(([key, value]) => parsed[key] !== value)) {
    throw new LocalPreviewSettingsError("Environment round-trip verification failed; no files were changed.");
  }
  return result;
}

function stageFile(file: string, contents: string): string {
  const temporary = `${file}.${randomUUID()}.tmp`;
  let fd: number | undefined;
  try {
    fd = fs.openSync(temporary, "wx", 0o600);
    fs.writeFileSync(fd, contents, "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    if (fs.readFileSync(temporary, "utf8") !== contents) throw new Error("readback");
    return temporary;
  } catch {
    if (fd !== undefined) fs.closeSync(fd);
    fs.rmSync(temporary, { force: true });
    throw new LocalPreviewSettingsError(`Cannot write ${path.basename(file)}; check folder permissions.`);
  }
}

/** Blank input means keep. Shared credentials are updated in both files together. */
export function saveLocalPreviewSettings(
  inputs: Record<string, string | undefined>,
  root = PREVIEW_REPOSITORY_ROOT,
): void {
  const allowed = new Set<string>([...PREVIEW_SETTINGS_KEYS, ...TEST_SETTINGS_KEYS]);
  const updates: Record<string, string> = {};
  for (const [key, value] of Object.entries(inputs)) {
    if (!allowed.has(key)) throw new LocalPreviewSettingsError("Unknown setting; no files were changed.");
    if (value?.trim()) updates[key] = value;
  }
  const previewPath = path.join(root, PREVIEW_SETTINGS_FILE);
  const testingPath = path.join(root, TEST_SETTINGS_FILE);
  const originals = [readSnapshot(previewPath), readSnapshot(testingPath)];
  const saved = readSavedPreviewSettings(root);
  const pick = (keys: readonly string[]) => Object.fromEntries(
    Object.entries(updates).filter(([key]) => keys.includes(key)),
  );
  const contents = [
    serializeLocalEnv({ ...DEFAULTS, ...saved.preview, ...pick(PREVIEW_SETTINGS_KEYS) }),
    serializeLocalEnv({ PLAYWRIGHT_BASE_URL: PREVIEW_URL, ...saved.testing, ...pick(TEST_SETTINGS_KEYS) }),
  ];
  const parent = path.dirname(testingPath);
  if (fs.existsSync(parent) && fs.lstatSync(parent).isSymbolicLink()) {
    throw new LocalPreviewSettingsError("The e2e folder must not be a symbolic link.");
  }
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });

  const files = [previewPath, testingPath];
  const staged: string[] = [];
  const published: number[] = [];
  try {
    for (let i = 0; i < files.length; i++) staged.push(stageFile(files[i], contents[i]));
    for (let i = 0; i < files.length; i++) {
      if (readSnapshot(files[i]) !== originals[i]) {
        throw new Error("File changed while saving");
      }
      fs.renameSync(staged[i], files[i]);
      published.push(i);
    }
    for (let i = 0; i < files.length; i++) {
      if (fs.readFileSync(files[i], "utf8") !== contents[i]) throw new Error("readback");
    }
  } catch {
    let restored = true;
    for (const i of published.reverse()) {
      try {
        if (originals[i] === null) fs.rmSync(files[i], { force: true });
        else {
          const restore = stageFile(files[i], originals[i]!);
          staged.push(restore);
          fs.renameSync(restore, files[i]);
        }
      } catch { restored = false; }
    }
    throw new LocalPreviewSettingsError(restored
      ? "Save failed; previous files were preserved. Check file permissions and close other editors before retrying."
      : "Save was incomplete and could not be fully restored. Check both environment files locally before continuing.");
  } finally {
    for (const file of staged) fs.rmSync(file, { force: true });
  }
}
