import * as fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import dotenv from "dotenv";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PREVIEW_INPUT_KEYS, PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE,
  readSavedPreviewSettings, saveLocalPreviewSettings, serializeLocalEnv,
} from "./local-preview-settings";
import { loadPreviewEnv } from "./load-preview-env";

const failure = vi.hoisted(() => ({ destination: "" }));
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    renameSync: (source: fs.PathLike, destination: fs.PathLike) => {
      if (String(destination) === failure.destination) {
        failure.destination = "";
        throw new Error("simulated sharing violation");
      }
      actual.renameSync(source, destination);
    },
  };
});

const directories: string[] = [];
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ah-local-settings-"));
  directories.push(root);
  return root;
}
afterEach(() => {
  failure.destination = "";
  for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

describe("local preview settings persistence", () => {
  it("saves shared settings to both files and keeps the Clerk secret out of the preview build file", () => {
    const root = fixture();
    saveLocalPreviewSettings({ DATABASE_URL: "postgresql://fixture:pass@preview.test/fixture", NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_fixture", CLERK_SECRET_KEY: "sk_test_fixture" }, root);
    const saved = readSavedPreviewSettings(root);
    expect(saved.preview.DATABASE_URL).toBe(saved.testing.DATABASE_URL);
    expect(saved.preview.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY).toBe("pk_test_fixture");
    expect(saved.testing.CLERK_SECRET_KEY).toBe("sk_test_fixture");
    expect(saved.preview).not.toHaveProperty("CLERK_SECRET_KEY");
    expect(saved.preview.NEXT_PUBLIC_DEMO_MODE).toBe("false");
    expect(saved.preview).not.toHaveProperty("PREVIEW_DATABASE_ASSERTION");
    if (process.platform !== "win32") {
      for (const file of [PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE]) {
        expect(fs.statSync(path.join(root, file)).mode & 0o777).toBe(0o600);
      }
    }
  });

  it("preserves existing variables and blank inputs when only one credential changes", () => {
    const root = fixture();
    fs.writeFileSync(path.join(root, PREVIEW_SETTINGS_FILE), "CUSTOM_FLAG=keep\nCLOUDFLARE_API_TOKEN='old-fixture'\n");
    saveLocalPreviewSettings({ DATABASE_URL: "fixture-db", E2E_USER_A_EMAIL: "fixture-a@example.test" }, root);
    saveLocalPreviewSettings({ CLOUDFLARE_API_TOKEN: "", E2E_USER_A_EMAIL: "fixture-new@example.test" }, root);
    const saved = readSavedPreviewSettings(root);
    expect(saved.preview.CUSTOM_FLAG).toBe("keep");
    expect(saved.preview.CLOUDFLARE_API_TOKEN).toBe("old-fixture");
    expect(saved.testing.DATABASE_URL).toBe("fixture-db");
    expect(saved.testing.E2E_USER_A_EMAIL).toBe("fixture-new@example.test");
    saveLocalPreviewSettings({ CLOUDFLARE_API_TOKEN: "new-fixture" }, root);
    expect(readSavedPreviewSettings(root).preview.CLOUDFLARE_API_TOKEN).toBe("new-fixture");
  });

  it("migrates existing legacy test settings without deleting the legacy file", () => {
    const root = fixture();
    const legacy = path.join(root, ".env.clerk.testing.local");
    fs.writeFileSync(legacy, "CLERK_SECRET_KEY=sk_test_legacy\nE2E_USER_A_EMAIL=legacy@example.test\n");
    saveLocalPreviewSettings({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_new" }, root);
    expect(readSavedPreviewSettings(root).testing.CLERK_SECRET_KEY).toBe("sk_test_legacy");
    expect(fs.existsSync(legacy)).toBe(true);
  });

  it("round-trips punctuation, whitespace, literal backslashes, and multiline existing variables", () => {
    const values = {
      DATABASE_URL: "postgresql://fixture:p$#='word'@preview.test/db?x=a=b&z=1",
      TOKEN: String.raw`a\n\r$#=token`,
      OTHER: 'both \' and " quotes',
      SPACES: "  keep spaces  ",
      MULTILINE: "first\nsecond\n",
    };
    expect(dotenv.parse(serializeLocalEnv(values))).toEqual(values);
  });

  it("rejects an unrepresentable value before either saved file changes", () => {
    const root = fixture();
    saveLocalPreviewSettings({ CLOUDFLARE_API_TOKEN: "keep-fixture" }, root);
    const before = [PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE].map((file) => fs.readFileSync(path.join(root, file), "utf8"));
    expect(() => saveLocalPreviewSettings({ CLOUDFLARE_API_TOKEN: "all'\"`#quotes" }, root)).toThrow(/cannot be saved losslessly/);
    expect([PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE].map((file) => fs.readFileSync(path.join(root, file), "utf8"))).toEqual(before);
  });

  it("restores the first file if replacing the second file fails", () => {
    const root = fixture();
    saveLocalPreviewSettings({ DATABASE_URL: "old-fixture-db" }, root);
    const before = [PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE].map((file) => fs.readFileSync(path.join(root, file), "utf8"));
    failure.destination = path.join(root, TEST_SETTINGS_FILE);
    expect(() => saveLocalPreviewSettings({ DATABASE_URL: "new-fixture-db" }, root)).toThrow(/previous files were preserved/);
    expect([PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE].map((file) => fs.readFileSync(path.join(root, file), "utf8"))).toEqual(before);
    for (const dir of [root, path.join(root, "e2e")]) {
      expect(fs.readdirSync(dir).some((name) => name.endsWith(".tmp"))).toBe(false);
    }
  });

  it.skipIf(process.platform === "win32")("refuses a symlink instead of copying settings from outside the checkout", () => {
    const root = fixture();
    const outside = path.join(fixture(), "outside.env");
    fs.writeFileSync(outside, "CLOUDFLARE_API_TOKEN=outside-fixture\n");
    fs.symlinkSync(outside, path.join(root, PREVIEW_SETTINGS_FILE));
    expect(() => saveLocalPreviewSettings({}, root)).toThrow(/regular file/);
    expect(fs.readFileSync(outside, "utf8")).toBe("CLOUDFLARE_API_TOKEN=outside-fixture\n");
  });

  it("loads explicit saved preview values over stale shell settings", () => {
    const root = fixture();
    saveLocalPreviewSettings({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_saved" }, root);
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_stale_shell");
    const original = { ...process.env };
    try {
      expect(loadPreviewEnv({ cwd: root }).loaded).toBe(true);
      expect(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY).toBe("pk_test_saved");
    } finally {
      for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key];
      Object.assign(process.env, original);
    }
  });
});

/** Exercise real files across fresh processes, without any real credentials. */
describe("save command and test loader", () => {
  function commandFixture() {
    const root = fixture();
    const project = process.cwd();
    for (const file of ["scripts/save-preview-env.ts", "src/lib/deployment/local-preview-settings.ts", "src/lib/deployment/load-preview-env.ts", "e2e/helpers/clerk-testing-env.ts"]) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.copyFileSync(path.join(project, file), path.join(root, file));
    }
    fs.symlinkSync(path.join(project, "node_modules"), path.join(root, "node_modules"), process.platform === "win32" ? "junction" : "dir");
    fs.writeFileSync(path.join(root, ".gitignore"), ".env*\nnode_modules/\n");
    fs.writeFileSync(path.join(root, "package.json"), '{"private":true}');
    const git = spawnSync("git", ["init", "-q"], {
      cwd: root,
      encoding: "utf8",
      timeout: 15_000,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    expect(git.status).toBe(0);
    return root;
  }
  function run(root: string, file: string, args: string[] = [], values: Record<string, string> = {}) {
    return spawnSync(process.execPath, ["--import", "tsx", path.join(root, file), ...args], {
      cwd: path.join(root, "e2e"),
      encoding: "utf8",
      timeout: 25_000,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        NODE_ENV: process.env.NODE_ENV ?? "test",
        ...values,
      },
    });
  }

  it("saves from supplied environment and reads it in a fresh process from a nested directory without echoing values", { timeout: 60_000 }, () => {
    const root = commandFixture();
    const values = { CLOUDFLARE_API_TOKEN: "SENTINEL_CF_TOKEN_$#", CLERK_SECRET_KEY: "sk_test_SENTINEL_SECRET", DATABASE_URL: "postgresql://fixture:sentinel@preview.test/db", NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_SENTINEL_PUBLIC" };
    const saved = run(root, "scripts/save-preview-env.ts", ["--from-env"], values);
    expect(saved.status, saved.stderr).toBe(0);
    expect(saved.stdout).toContain("Saved and read-back verified");
    const status = run(root, "scripts/save-preview-env.ts", ["--status"]);
    expect(status.status, status.stderr).toBe(0);
    expect(status.stdout).toContain("CLOUDFLARE_API_TOKEN: saved");
    for (const value of Object.values(values)) expect(saved.stdout + saved.stderr + status.stdout + status.stderr).not.toContain(value);
    expect(readSavedPreviewSettings(root).testing.CLERK_SECRET_KEY).toBe(values.CLERK_SECRET_KEY);

    fs.writeFileSync(path.join(root, "scripts/check-root.ts"), `import { loadPreviewEnv } from '../src/lib/deployment/load-preview-env';\nconst result=loadPreviewEnv(); if(!result.loaded || process.env.CLOUDFLARE_API_TOKEN !== ${JSON.stringify(values.CLOUDFLARE_API_TOKEN)}) process.exit(1);`);
    expect(run(root, "scripts/check-root.ts").status).toBe(0);
  });

  it("does not overwrite tracked or unignored environment files", () => {
    const root = commandFixture();
    fs.writeFileSync(path.join(root, PREVIEW_SETTINGS_FILE), "CUSTOM=keep\n");
    spawnSync("git", ["add", "-f", PREVIEW_SETTINGS_FILE], { cwd: root });
    const blocked = run(root, "scripts/save-preview-env.ts", ["--from-env"], { DATABASE_URL: "SENTINEL_BLOCKED" });
    expect(blocked.status).toBe(1);
    expect(blocked.stderr).toContain("untracked and gitignored");
    expect(blocked.stderr).not.toContain("SENTINEL_BLOCKED");
    expect(fs.readFileSync(path.join(root, PREVIEW_SETTINGS_FILE), "utf8")).toBe("CUSTOM=keep\n");
  });

  it("fails an empty environment import without creating misleading saved files", () => {
    const root = commandFixture();
    const result = run(root, "scripts/save-preview-env.ts", ["--from-env"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("No supported environment values reached this process");
    expect(result.stdout).not.toContain("Saved and read-back verified");
    expect(result.stdout).toContain("CLOUDFLARE_API_TOKEN: missing from a required file; agent environment: absent");
    expect(fs.existsSync(path.join(root, PREVIEW_SETTINGS_FILE))).toBe(false);
    expect(fs.existsSync(path.join(root, TEST_SETTINGS_FILE))).toBe(false);
  });

  it("preserves saved inputs byte-for-byte when the next process receives no injected values", () => {
    const root = commandFixture();
    saveLocalPreviewSettings({ CLOUDFLARE_API_TOKEN: "SENTINEL_KEEP" }, root);
    const before = [PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE].map((file) => fs.readFileSync(path.join(root, file), "utf8"));
    const result = run(root, "scripts/save-preview-env.ts", ["--from-env"]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("CLOUDFLARE_API_TOKEN: saved; agent environment: absent");
    expect([PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE].map((file) => fs.readFileSync(path.join(root, file), "utf8"))).toEqual(before);
    expect(result.stdout + result.stderr).not.toContain("SENTINEL_KEEP");
  });

  it("distinguishes a partial import from completed setup without exposing values", () => {
    const root = commandFixture();
    const result = run(root, "scripts/save-preview-env.ts", ["--from-env"], { CLOUDFLARE_API_TOKEN: "SENTINEL_PARTIAL" });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Imported and read-back verified 1 environment setting(s)");
    expect(result.stdout).toContain("Local setup incomplete");
    expect(result.stdout).toContain("CLOUDFLARE_API_TOKEN: saved; agent environment: present");
    expect(result.stdout + result.stderr).not.toContain("SENTINEL_PARTIAL");
  });

  it("reuses complete saved inputs in a fresh process without prompting or replacing them with stale exports", () => {
    const root = commandFixture();
    const values = Object.fromEntries(PREVIEW_INPUT_KEYS.map((key) => [key, `SENTINEL_${key}`]));
    saveLocalPreviewSettings(values, root);
    const before = [PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE].map((file) => fs.readFileSync(path.join(root, file), "utf8"));
    const result = run(root, "scripts/save-preview-env.ts", [], { CLOUDFLARE_API_TOKEN: "SENTINEL_STALE" });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("All requested inputs are already saved");
    expect(result.stdout).toContain("No values changed");
    expect([PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE].map((file) => fs.readFileSync(path.join(root, file), "utf8"))).toEqual(before);
    expect(result.stdout + result.stderr).not.toContain("SENTINEL_");
  });

  it("saves newly injected missing values before a noninteractive prompt stops, preserving earlier inputs", () => {
    const root = commandFixture();
    saveLocalPreviewSettings({ CLOUDFLARE_API_TOKEN: "SENTINEL_EARLIER" }, root);
    const result = run(root, "scripts/save-preview-env.ts", [], { DATABASE_URL: "SENTINEL_NEW_DB" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Interactive input required for:");
    expect(result.stderr).not.toContain("CLOUDFLARE_API_TOKEN,");
    const saved = readSavedPreviewSettings(root);
    expect(saved.preview.CLOUDFLARE_API_TOKEN).toBe("SENTINEL_EARLIER");
    expect(saved.preview.DATABASE_URL).toBe("SENTINEL_NEW_DB");
    expect(saved.testing.DATABASE_URL).toBe("SENTINEL_NEW_DB");
    expect(result.stdout + result.stderr).not.toContain("SENTINEL_");
  });

  it("loads saved test credentials over stale exports while keeping required acceptance mode", () => {
    const root = commandFixture();
    saveLocalPreviewSettings({ CLERK_SECRET_KEY: "sk_test_saved" }, root);
    fs.appendFileSync(path.join(root, TEST_SETTINGS_FILE), "AH_AUTHENTICATED_ACCEPTANCE=optional\n");
    fs.writeFileSync(path.join(root, "scripts/check-tests.ts"), `import { loadClerkTestingEnv } from '../e2e/helpers/clerk-testing-env';\nloadClerkTestingEnv(); if(process.env.CLERK_SECRET_KEY !== 'sk_test_saved' || process.env.AH_AUTHENTICATED_ACCEPTANCE !== 'required') process.exit(1);`);
    const result = run(root, "scripts/check-tests.ts", [], { CLERK_SECRET_KEY: "sk_test_old", AH_AUTHENTICATED_ACCEPTANCE: "required" });
    expect(result.status, result.stderr).toBe(0);
  });

  it("explains a .txt extension mistake without printing file contents", () => {
    const root = commandFixture();
    fs.writeFileSync(path.join(root, PREVIEW_SETTINGS_FILE + ".txt"), "SENTINEL_NOT_LOADED");
    const result = run(root, "scripts/save-preview-env.ts", ["--status"]);
    expect(result.stdout).toContain(".env.preview.local.txt is not loaded");
    expect(result.stdout).not.toContain("SENTINEL_NOT_LOADED");
  });
});
