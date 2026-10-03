import { describe, expect, it } from "vitest";
import {
  assertRecruitingTransferStartup,
  recruitingTransferRehearsalAllowed,
} from "./rehearsal-gate";

const secretUrl = (host: string, database: string) =>
  `postgres://app:super-secret-password@${host}:55440/${database}`;

const local = (databaseUrl: string, extra: Record<string, string> = {}) => ({
  APP_ENV: "development",
  NODE_ENV: "development",
  AH_RECRUITING_TRANSFER_MODE: "development",
  DATABASE_URL: databaseUrl,
  ...extra,
});

describe("recruiting transfer rehearsal gate", () => {
  it("allows verified local development on loopback with the disposable database", () => {
    expect(recruitingTransferRehearsalAllowed(local(secretUrl("127.0.0.1", "athlete_houze_transfer_dev")))).toBe(true);
    expect(recruitingTransferRehearsalAllowed(local(secretUrl("localhost", "athlete_houze_transfer_dev")))).toBe(true);
    expect(
      recruitingTransferRehearsalAllowed(
        local("postgres://app:super-secret-password@[::1]:55440/athlete_houze_transfer_dev"),
      ),
    ).toBe(true);
    expect(
      recruitingTransferRehearsalAllowed(
        local(secretUrl("127.0.0.1", "athlete_houze_transfer_dev"), { APP_ENV: "local" }),
      ),
    ).toBe(true);
    expect(
      recruitingTransferRehearsalAllowed(
        local(secretUrl("127.0.0.1", "athlete_houze_transfer_dev"), { APP_ENV: "test" }),
      ),
    ).toBe(true);
  });

  it("fails closed for every unsafe runtime or database identity", () => {
    const expected = secretUrl("127.0.0.1", "athlete_houze_transfer_dev");
    const denied = [
      local(secretUrl("db.example.invalid", "athlete_houze_transfer_dev")),
      local(secretUrl("127.0.0.1", "postgres")),
      local(expected, { APP_ENV: "preview" }),
      local(expected, { APP_ENV: "local", VERCEL_ENV: "preview" }),
      local(expected, { APP_ENV: "production", NODE_ENV: "production" }),
      local(secretUrl("db.example.invalid", "athlete_houze_transfer_dev"), {
        APP_ENV: "production",
        NODE_ENV: "production",
      }),
      local(expected, { APP_ENV: "" }),
      { ...local(expected), DATABASE_URL: undefined },
      local("not a url"),
      local(secretUrl("db.example.invalid", "nil_roster_transfer_dev")),
      local(secretUrl("ep-example.neon.tech", "athlete_houze_transfer_dev")),
      local(expected, { AH_RECRUITING_TRANSFER_MODE: "off" }),
      local(`${expected}?sslmode=require`),
      local(`${expected}#fragment`),
      local(expected, { APP_ENV: "staging" }),
      {
        APP_ENV: "development",
        NODE_ENV: "development",
        DATABASE_URL: expected,
      },
    ];
    for (const env of denied) {
      expect(recruitingTransferRehearsalAllowed(env)).toBe(false);
    }
  });

  it("reports a safe startup failure without credentials when preview forces transfer mode on", () => {
    const env = local(secretUrl("127.0.0.1", "athlete_houze_transfer_dev"), { APP_ENV: "preview" });
    expect(() => assertRecruitingTransferStartup(env)).toThrow(/disabled/);
    try {
      assertRecruitingTransferStartup(env);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toContain("super-secret-password");
      expect(message).not.toContain("postgres://");
    }
    expect(() =>
      assertRecruitingTransferStartup({
        ...env,
        APP_ENV: "preview",
        AH_RECRUITING_TRANSFER_MODE: "off",
      }),
    ).not.toThrow();
  });
});
