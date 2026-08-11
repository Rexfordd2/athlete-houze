import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Ingest rejection paths must never depend on the database being reachable.
 * Production reproduced HTTP 500 on unauthenticated POST /api/app-reports
 * because the audit insert ran before the 401 return and threw.
 */
const insertMock = vi.fn(() => {
  throw new Error("DATABASE_URL is not set");
});

vi.mock("@/db/client", () => ({
  db: {
    insert: () => insertMock(),
  },
}));

import { POST } from "./route";

const ORIGINAL_ENV = { ...process.env };

function ingestRequest(headers: Record<string, string> = {}, body = "{}") {
  return new Request("https://athletehouze.com/api/app-reports", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
  });
}

describe("POST /api/app-reports authentication failures", () => {
  beforeEach(() => {
    insertMock.mockClear();
    delete process.env.APP_REPORT_TOKEN;
    delete process.env.APP_REPORT_HMAC_SECRET;
    delete process.env.APP_REPORT_ALLOWED_ORIGINS;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("returns 401 with no credentials even when the audit write fails", async () => {
    const res = await POST(ingestRequest());
    expect(res.status).toBe(401);
    expect(insertMock).toHaveBeenCalled();
    const body = await res.json();
    expect(body.code).toBe("AUTH_NOT_CONFIGURED");
  });

  it("returns 401 for an invalid bearer token", async () => {
    process.env.APP_REPORT_TOKEN = "correct-token";
    const res = await POST(
      ingestRequest({ Authorization: "Bearer wrong-token" }),
    );
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toMatchObject({ code: "AUTH_INVALID" });
  });

  it("returns 401 when credentials are absent but ingest is configured", async () => {
    process.env.APP_REPORT_TOKEN = "correct-token";
    const res = await POST(ingestRequest());
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toMatchObject({ code: "AUTH_MISSING" });
  });

  it("returns 401 rather than 503 when no ingest secret is configured", async () => {
    const res = await POST(
      ingestRequest({ Authorization: "Bearer anything" }),
    );
    expect(res.status).toBe(401);
    expect(res.status).not.toBe(503);
  });

  it("never leaks secrets or stack traces in the rejection body", async () => {
    process.env.APP_REPORT_TOKEN = "super-secret-token";
    const res = await POST(ingestRequest({ Authorization: "Bearer nope" }));
    const text = await res.text();
    expect(text).not.toContain("super-secret-token");
    expect(text).not.toContain("DATABASE_URL");
    expect(text).not.toMatch(/at .*\(.*:\d+:\d+\)/);
  });

  it("rejects a disallowed browser Origin with 403", async () => {
    process.env.APP_REPORT_TOKEN = "correct-token";
    process.env.APP_REPORT_ALLOWED_ORIGINS = "https://vanta.example";
    const res = await POST(
      ingestRequest({ Origin: "https://attacker.example" }),
    );
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toMatchObject({ code: "ORIGIN_DENIED" });
  });
});
