import { afterEach, describe, expect, it, vi } from "vitest";
import { recruitingTransferApplicationConfig, transferDecision } from "./application";

afterEach(() => vi.unstubAllEnvs());
describe("local recruiting application guard", () => {
  it("requires local opt-in, fixed database, loopback receiver and a configured secret", () => {
    vi.stubEnv("AH_RECRUITING_TRANSFER_MODE", "development");
    vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("APP_ENV", "development"); vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("DATABASE_URL", "postgres://local-only@127.0.0.1:5432/athlete_houze_transfer_dev");
    vi.stubEnv("NIL_ROSTER_RECRUITING_TRANSFER_URL", "http://127.0.0.1:4100/api/integrations/athlete-houze/recruiting-events");
    vi.stubEnv("APP_REPORT_HMAC_SECRET_NIL_ROSTER", "local-only");
    expect(recruitingTransferApplicationConfig().targetUrl).toContain("127.0.0.1");
    vi.stubEnv("DATABASE_URL", "postgres://local-only@db.example.invalid/athlete_houze_transfer_dev");
    expect(() => recruitingTransferApplicationConfig()).toThrow(/local database/);
    try {
      recruitingTransferApplicationConfig();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toContain("postgres://");
      expect(message).not.toContain("db.example.invalid");
    }
    vi.stubEnv("APP_ENV", "production"); expect(() => recruitingTransferApplicationConfig()).toThrow(/disabled/);
    vi.stubEnv("APP_ENV", "preview"); expect(() => recruitingTransferApplicationConfig()).toThrow(/disabled/);
  });
  it("maps only existing planning decisions into the preserved shortlist contract", () => {
    expect(transferDecision).toEqual({ keep: "interested", drop: "pass", compare: "hold", needs_review: "hold" });
  });
});
