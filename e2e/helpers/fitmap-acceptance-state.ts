import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const SESSION_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const statePath = path.join(
  process.cwd(),
  "test-results",
  "fitmap-test-a-session.json",
);

export function requireAcceptanceEmail(role: "A" | "B"): string {
  const candidates =
    role === "A"
      ? ["E2E_USER_A_EMAIL", "CLERK_TEST_USER_A_EMAIL"]
      : ["E2E_USER_B_EMAIL", "CLERK_TEST_USER_B_EMAIL"];
  for (const name of candidates) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  throw new Error(
    `Missing ${candidates.join(" or ")} for authenticated FitMap acceptance.`,
  );
}

export function writeTestASessionId(sessionId: string): void {
  if (!SESSION_RE.test(sessionId)) {
    throw new Error("Test A build returned an invalid session identifier.");
  }
  mkdirSync(path.dirname(statePath), { recursive: true });
  writeFileSync(statePath, JSON.stringify({ sessionId }), {
    encoding: "utf8",
    mode: 0o600,
  });
}

export function readTestASessionId(): string {
  let raw: string;
  try {
    raw = readFileSync(statePath, "utf8");
  } catch {
    throw new Error(
      "Test A session artifact is missing. Run test:e2e:user-a first.",
    );
  }
  const parsed = JSON.parse(raw) as { sessionId?: unknown };
  if (typeof parsed.sessionId !== "string" || !SESSION_RE.test(parsed.sessionId)) {
    throw new Error("Test A session artifact is invalid.");
  }
  return parsed.sessionId;
}
