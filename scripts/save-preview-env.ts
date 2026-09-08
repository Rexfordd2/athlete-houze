#!/usr/bin/env tsx
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import {
  LocalPreviewSettingsError,
  PREVIEW_INPUT_KEYS, PREVIEW_REPOSITORY_ROOT, PREVIEW_SETTINGS_FILE,
  PREVIEW_SETTINGS_KEYS, TEST_SETTINGS_FILE, TEST_SETTINGS_KEYS,
  readSavedPreviewSettings, saveLocalPreviewSettings,
} from "../src/lib/deployment/local-preview-settings";

const root = PREVIEW_REPOSITORY_ROOT;

function assertIgnoredFiles() {
  for (const file of [PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE]) {
    const tracked = spawnSync("git", ["ls-files", "--error-unmatch", "--", file], { cwd: root });
    const ignored = spawnSync("git", ["check-ignore", "--no-index", "-q", "--", file], { cwd: root });
    if (tracked.status === 0 || ignored.status !== 0) {
      throw new LocalPreviewSettingsError(`Refusing to save: ${file} must be untracked and gitignored.`);
    }
  }
}

function status() {
  const saved = readSavedPreviewSettings(root);
  console.log(`Preview file: ${saved.previewExists ? "saved" : "missing"}`);
  console.log(`Test file: ${saved.testingExists ? "saved" : "missing"}`);
  for (const key of PREVIEW_INPUT_KEYS) {
    const locations = [
      ...(PREVIEW_SETTINGS_KEYS.includes(key as typeof PREVIEW_SETTINGS_KEYS[number]) ? [saved.preview] : []),
      ...(TEST_SETTINGS_KEYS.includes(key as typeof TEST_SETTINGS_KEYS[number]) ? [saved.testing] : []),
    ];
    const present = locations.every((values) => Boolean(values[key]?.trim()));
    const consistent = new Set(locations.map((values) => values[key])).size <= 1;
    console.log(`${key}: ${present ? consistent ? "saved" : "saved values differ between files" : "missing from a required file"}`);
  }
  for (const file of [PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE]) {
    if (!existsSync(path.join(root, file)) && existsSync(path.join(root, file + ".txt"))) {
      console.log(`${file}.txt is not loaded; remove the .txt extension or use preview:env:save.`);
    }
  }
  console.log("Local persistence only; this does not verify credentials or deploy the Worker.");
}

async function collectInputs(): Promise<Record<string, string>> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new LocalPreviewSettingsError("Run preview:env:save in your local interactive terminal, or use --from-env for securely supplied environment variables.");
  }
  const saved = readSavedPreviewSettings(root);
  console.log("Inputs are hidden. Paste values only. Enter keeps saved values; Ctrl+C cancels without saving.");
  console.log("Only enter confirmed_non_production after verifying the database is isolated from production.");
  const muted = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true, historySize: 0 });
  rl.on("SIGINT", () => rl.close());
  const inputs: Record<string, string> = {};
  try {
    for (const key of PREVIEW_INPUT_KEYS) {
      const hasSaved = Boolean(saved.preview[key] || saved.testing[key]);
      process.stdout.write(`${key} [${hasSaved ? "saved; Enter keeps" : "empty; Enter skips"}]: `);
      const answer = await new Promise<string>((resolve, reject) => {
        const onClose = () => reject(new LocalPreviewSettingsError("Cancelled; nothing was saved."));
        rl.once("close", onClose);
        rl.question("", (value) => { rl.removeListener("close", onClose); resolve(value); });
      });
      process.stdout.write("\n");
      if (answer.trim()) inputs[key] = answer.trim();
    }
  } finally {
    rl.close();
    muted.destroy();
  }
  return inputs;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some((arg) => !["--status", "--from-env", "--help"].includes(arg))) {
    throw new LocalPreviewSettingsError("Usage: npm run preview:env:save [-- --from-env | --status | --help]. Never pass credential values as command arguments.");
  }
  if (args[0] === "--help") {
    console.log("preview:env:save prompts privately and saves both local files. --from-env saves allowlisted environment values. --status lists presence only.");
    return;
  }
  if (args[0] === "--status") { status(); return; }
  assertIgnoredFiles();
  const inputs = args[0] === "--from-env"
    ? Object.fromEntries([...new Set([...PREVIEW_SETTINGS_KEYS, ...TEST_SETTINGS_KEYS])]
      .filter((key) => process.env[key]?.trim()).map((key) => [key, process.env[key]!]))
    : await collectInputs();
  saveLocalPreviewSettings(inputs, root);
  console.log(`Saved and read-back verified: ${PREVIEW_SETTINGS_FILE} and ${TEST_SETTINGS_FILE}.`);
  console.log("Existing variables were preserved. New or replaced files use mode 0600 where supported.");
  status();
}

void main().catch((error) => {
  console.error(error instanceof LocalPreviewSettingsError
    ? error.message : "Could not save local settings. Check directory and file permissions; credential values were not printed.");
  process.exitCode = 1;
});
