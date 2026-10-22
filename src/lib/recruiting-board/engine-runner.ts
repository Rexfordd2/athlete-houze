import "server-only";

import { spawn } from "node:child_process";
import path from "node:path";
import { getEngineRoot } from "./athlete-csv";

export interface EngineCommandResult {
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;

function resolvePythonCommand(): string {
  return process.env.RECRUITING_ENGINE_PYTHON ?? "python";
}

export function runEngineCommand(
  args: string[],
  options?: { timeoutMs?: number; onLog?: (line: string) => void },
): Promise<EngineCommandResult> {
  const engineRoot = getEngineRoot();
  const python = resolvePythonCommand();
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const started = Date.now();
  const commandLabel = `${python} run.py ${args.join(" ")}`;

  return new Promise((resolve, reject) => {
    const child = spawn(python, ["run.py", ...args], {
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
  athleteCsvRelativePath: string,
  onLog?: (line: string) => void,
): Promise<void> {
  const csvArg = athleteCsvRelativePath.replace(/\\/g, "/");

  await runEngineCommand(["--backup-contact-lake"], { onLog });
  await runEngineCommand(
    [
      "--build-athlete-opportunity-map",
      "--athlete-csv",
      csvArg,
      "--max-targets",
      "100",
      // Fallback rows are proposals. The app drops any target that is not one
      // verified canonical program before the board is saved.
      "--include-fallbacks",
    ],
    { onLog },
  );
  await runEngineCommand(["--build-weekly-package"], { onLog });
  await runEngineCommand(["--backup-contact-lake"], { onLog });
  await runEngineCommand(["--output-counts"], { onLog });
}

export function engineIsConfigured(): boolean {
  return path.isAbsolute(getEngineRoot()) || true;
}
