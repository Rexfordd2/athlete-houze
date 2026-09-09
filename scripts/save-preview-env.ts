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

type SavedSettings = ReturnType<typeof readSavedPreviewSettings>;
const allowedKeys = [...new Set([...PREVIEW_SETTINGS_KEYS, ...TEST_SETTINGS_KEYS])];

function savedLocations(key: string, saved: SavedSettings) {
  return [
    ...(PREVIEW_SETTINGS_KEYS.includes(key as typeof PREVIEW_SETTINGS_KEYS[number]) ? [saved.preview] : []),
    ...(TEST_SETTINGS_KEYS.includes(key as typeof TEST_SETTINGS_KEYS[number]) ? [saved.testing] : []),
  ];
}

function isSaved(key: string, saved: SavedSettings) {
  const locations = savedLocations(key, saved);
  return locations.length > 0 && locations.every((values) => Boolean(values[key]?.trim())) &&
    new Set(locations.map((values) => values[key])).size === 1;
}

function environmentInputs(saved?: SavedSettings): Record<string, string> {
  return Object.fromEntries(allowedKeys.filter((key) => process.env[key]?.trim() &&
    (!saved || savedLocations(key, saved).every((values) => !values[key]?.trim())))
    .map((key) => [key, process.env[key]!]));
}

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
  console.log(`Checkout: ${root}`);
  console.log(`Preview file: ${saved.previewExists ? "saved" : "missing"}`);
  console.log(`Test file: ${saved.testingExists ? "saved" : "missing"}`);
  for (const key of PREVIEW_INPUT_KEYS) {
    const locations = savedLocations(key, saved);
    const present = locations.every((values) => Boolean(values[key]?.trim()));
    const consistent = new Set(locations.map((values) => values[key])).size <= 1;
    console.log(`${key}: ${present ? consistent ? "saved" : "saved values differ between files" : "missing from a required file"}; agent environment: ${process.env[key]?.trim() ? "present" : "absent"}`);
  }
  for (const file of [PREVIEW_SETTINGS_FILE, TEST_SETTINGS_FILE]) {
    if (!existsSync(path.join(root, file)) && existsSync(path.join(root, file + ".txt"))) {
      console.log(`${file}.txt is not loaded; remove the .txt extension or use preview:env:save.`);
    }
  }
  const missing = PREVIEW_INPUT_KEYS.filter((key) => !isSaved(key, saved));
  if (missing.length) console.log(`Local setup incomplete: ${missing.length} input(s) still missing or inconsistent. Rerun preview:env:save to resume.`);
  else console.log("All requested inputs are saved locally; credential validity and preview acceptance are not yet verified.");
  console.log("Local persistence only; this does not verify credentials or deploy the Worker.");
}

async function collectInputs(edit: boolean): Promise<number> {
  let saved = readSavedPreviewSettings(root);
  const keys = PREVIEW_INPUT_KEYS.filter((key) => edit || !isSaved(key, saved));
  if (!keys.length) {
    console.log("All requested inputs are already saved. Use --edit only to change existing values.");
    return 0;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new LocalPreviewSettingsError(`Interactive input required for: ${keys.join(", ")}. Open this agent's Terminal and run npm run preview:env:save. Previously saved inputs are preserved.`);
  }
  console.log("Paste or type one value at its named prompt. The value stays hidden; [input received] confirms the terminal accepted it. Press Enter to save.");
  console.log("Each answer is saved immediately. Empty Enter keeps/skips; Ctrl+C stops and keeps earlier saved answers.");
  console.log("Only enter confirmed_non_production after verifying the database is isolated from production.");
  const muted = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true, historySize: 0 });
  rl.on("SIGINT", () => rl.close());
  let waitingForAnswer = false;
  let inputReceived = false;
  // Readline updates its buffer before this listener runs. A fixed status
  // acknowledges typing/paste without echoing the value or its length.
  const showInputFeedback = () => {
    if (!waitingForAnswer) return;
    const hasInput = rl.line.length > 0;
    if (hasInput === inputReceived) return;
    inputReceived = hasInput;
    process.stdout.write(hasInput
      ? "\n[input received] Value hidden. Press Enter to save.\n"
      : "\n[input cleared] Paste or type a value.\n");
  };
  process.stdin.on("keypress", showInputFeedback);
  let count = 0;
  try {
    for (const key of keys) {
      const hasSaved = Boolean(saved.preview[key] || saved.testing[key]);
      waitingForAnswer = true;
      inputReceived = false;
      process.stdout.write(`${key} [${hasSaved ? "saved; Enter keeps" : "empty; Enter skips"}]: `);
      const answer = await new Promise<string>((resolve, reject) => {
        const onClose = () => reject(new LocalPreviewSettingsError("Stopped. Earlier answers remain saved; rerun preview:env:save to resume missing inputs."));
        rl.once("close", onClose);
        rl.question("", (value) => {
          waitingForAnswer = false;
          rl.removeListener("close", onClose);
          resolve(value);
        });
      });
      process.stdout.write("\n");
      if (answer.trim()) {
        saveLocalPreviewSettings({ [key]: answer.trim() }, root);
        saved = readSavedPreviewSettings(root);
        count++;
        console.log(`${key}: saved and read-back verified.`);
      }
    }
  } finally {
    waitingForAnswer = false;
    process.stdin.removeListener("keypress", showInputFeedback);
    rl.close();
    muted.destroy();
  }
  return count;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some((arg) => !["--status", "--from-env", "--edit", "--help"].includes(arg))) {
    throw new LocalPreviewSettingsError("Usage: npm run preview:env:save [-- --from-env | --status | --edit | --help]. Never pass credential values as command arguments.");
  }
  if (args[0] === "--help") {
    console.log("preview:env:save imports missing environment values, then prompts for missing inputs and saves each answer immediately. --edit revisits saved values. --from-env explicitly imports environment values, including replacements. --status lists saved/injected presence only.");
    return;
  }
  if (args[0] === "--status") { status(); return; }
  assertIgnoredFiles();
  const fromEnv = args[0] === "--from-env";
  const inputs = environmentInputs(fromEnv ? undefined : readSavedPreviewSettings(root));
  let count = Object.keys(inputs).length;
  if (fromEnv && !count) {
    status();
    throw new LocalPreviewSettingsError("No supported environment values reached this process; nothing was written. Changing Runtime Secret to Environment Variable does not inject a missing value. Check this agent's secret configuration, or open its Terminal and run npm run preview:env:save. Existing saved files are preserved.");
  }
  if (count) {
    saveLocalPreviewSettings(inputs, root);
    console.log(`Imported and read-back verified ${count} environment setting(s).`);
  }
  if (!fromEnv) count += await collectInputs(args[0] === "--edit");
  console.log(count ? `Saved and read-back verified ${count} supplied setting(s): ${PREVIEW_SETTINGS_FILE} and ${TEST_SETTINGS_FILE}.` : "No values changed; existing saved inputs were reused.");
  console.log("Existing variables were preserved. New or replaced files use mode 0600 where supported.");
  status();
}

void main().catch((error) => {
  console.error(error instanceof LocalPreviewSettingsError
    ? error.message : "Could not save local settings. Check directory and file permissions; credential values were not printed.");
  process.exitCode = 1;
});
