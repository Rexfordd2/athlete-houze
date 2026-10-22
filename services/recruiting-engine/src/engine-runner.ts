import { spawn } from "node:child_process";
import path from "node:path";

export interface EngineCommandResult {
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;

export function runEngineCommand(
  engineRoot: string,
  pythonCommand: string,
  args: string[],
  options?: { timeoutMs?: number; onLog?: (line: string) => void },
): Promise<EngineCommandResult> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const started = Date.now();
  const commandLabel = `${pythonCommand} run.py ${args.join(" ")}`;

  return new Promise((resolve, reject) => {
    const child = spawn(pythonCommand, ["run.py", ...args], {
      cwd: engineRoot,
      env: { ...process.env },
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      stdout += text;
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) options?.onLog?.(line.trim());
      }
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      const text = chunk.toString();
      stderr += text;
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) options?.onLog?.(`stderr: ${line.trim()}`);
      }
    });

    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      const result: EngineCommandResult = {
        command: commandLabel,
        exitCode: code ?? 1,
        stdout,
        stderr,
        durationMs: Date.now() - started,
      };
      if (timedOut) {
        reject(
          new Error(
            `Engine command timed out after ${timeoutMs}ms: ${commandLabel}`,
          ),
        );
        return;
      }
      if ((code ?? 1) !== 0) {
        reject(
          new Error(
            `Engine command failed (${code}): ${commandLabel}\n${stderr || stdout}`,
          ),
        );
        return;
      }
      resolve(result);
    });
  });
}

export async function runWeeklyPackageWorkflow(
  engineRoot: string,
  pythonCommand: string,
  athleteCsvPath: string,
  onLog?: (line: string) => void,
  onProgress?: (label: string) => void,
): Promise<void> {
  // Prefer engine-relative paths so Windows shell spawn does not split on
  // spaces in absolute repo directories (e.g. "Athlete Houze").
  const csvArg = athleteCsvPath.replace(/\\/g, "/");
  const run = (args: string[]) =>
    runEngineCommand(engineRoot, pythonCommand, args, { onLog });

  onProgress?.("Backing up contact data");
  await run(["--backup-contact-lake"]);

  onProgress?.("Building opportunity map");
  await run([
    "--build-athlete-opportunity-map",
    "--athlete-csv",
    csvArg,
    "--max-targets",
    "100",
    // Fallback rows are proposals. The app drops any target that is not one
    // verified canonical program before the board is saved.
    "--include-fallbacks",
  ]);

  onProgress?.("Building weekly package");
  await run(["--build-weekly-package"]);

  onProgress?.("Backing up contact data");
  await run(["--backup-contact-lake"]);

  onProgress?.("Collecting output counts");
  await run(["--output-counts"]);
}

export function getWeeklyPackageDir(engineRoot: string): string {
  return path.join(engineRoot, "outputs", "current_athlete_weekly_package");
}
