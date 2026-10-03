import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LOOPBACK_QUERY_MARGIN_MS,
  databaseOperationDeadlineMs,
  postgresConnectTimeoutSeconds,
} from "./loopback-connect-timeout";

const localEnv = { APP_ENV: "local", NODE_ENV: "development" };
const loopbackUrl = "postgres://app:super-secret-password@127.0.0.1:55440/athlete_houze_transfer_dev";

describe("postgresConnectTimeoutSeconds", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gives loopback development ports enough time to accept a connection", () => {
    expect(postgresConnectTimeoutSeconds(loopbackUrl, localEnv)).toBe(20);
    expect(
      postgresConnectTimeoutSeconds("postgres://app:super-secret-password@localhost/app", localEnv),
    ).toBe(20);
    expect(
      postgresConnectTimeoutSeconds(
        "postgres://app:super-secret-password@[::1]:55440/app",
        localEnv,
      ),
    ).toBe(20);
  });

  it("keeps the short timeout for hosted databases even when the name contains dev", () => {
    expect(
      postgresConnectTimeoutSeconds(
        "postgres://app:super-secret-password@ep-example.neon.tech/athlete_houze_transfer_dev",
        localEnv,
      ),
    ).toBe(5);
    expect(postgresConnectTimeoutSeconds("not a url", localEnv)).toBe(5);
  });

  it("treats a positive development runtime on loopback as local", () => {
    const development = { APP_ENV: "development", NODE_ENV: "development" };
    expect(postgresConnectTimeoutSeconds(loopbackUrl, development)).toBe(20);
    expect(
      postgresConnectTimeoutSeconds("postgres://app:super-secret-password@localhost/app", development),
    ).toBe(20);
    expect(
      postgresConnectTimeoutSeconds(
        "postgres://app:super-secret-password@[::1]:55440/app",
        { APP_ENV: "test", NODE_ENV: "test" },
      ),
    ).toBe(20);
  });

  it("fails closed for a missing, empty, or unknown runtime", () => {
    expect(postgresConnectTimeoutSeconds(loopbackUrl, {})).toBe(5);
    expect(postgresConnectTimeoutSeconds(loopbackUrl, { APP_ENV: "" })).toBe(5);
    expect(
      postgresConnectTimeoutSeconds(loopbackUrl, {
        APP_ENV: "staging",
        NODE_ENV: "development",
      }),
    ).toBe(5);
  });

  it("does not let production or preview inherit the loopback timeout", () => {
    expect(
      postgresConnectTimeoutSeconds(loopbackUrl, { APP_ENV: "production", NODE_ENV: "production" }),
    ).toBe(5);
    expect(
      postgresConnectTimeoutSeconds(loopbackUrl, { APP_ENV: "preview", NODE_ENV: "development" }),
    ).toBe(5);
    expect(
      postgresConnectTimeoutSeconds(loopbackUrl, {
        APP_ENV: "preview_readonly",
        NODE_ENV: "development",
      }),
    ).toBe(5);
    expect(
      postgresConnectTimeoutSeconds(loopbackUrl, {
        APP_ENV: "local",
        NODE_ENV: "production",
      }),
    ).toBe(5);
    expect(
      postgresConnectTimeoutSeconds(loopbackUrl, {
        APP_ENV: "local",
        NODE_ENV: "development",
        VERCEL_ENV: "preview",
      }),
    ).toBe(5);
  });

  it("does not log credentials while classifying the target", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const selected = postgresConnectTimeoutSeconds(loopbackUrl, localEnv);
    const output = [log, info, error]
      .flatMap((spy) => spy.mock.calls.flat().map((value) => String(value)))
      .join(" ");
    expect(selected).toBe(20);
    expect(output).not.toContain("super-secret-password");
    expect(output).not.toContain(loopbackUrl);
  });
});

describe("databaseOperationDeadlineMs", () => {
  const extended = 20_000 + LOOPBACK_QUERY_MARGIN_MS;

  it("lets loopback development outlast the connection allowance", () => {
    expect(databaseOperationDeadlineMs(loopbackUrl, 6_000, localEnv)).toBe(extended);
    expect(
      databaseOperationDeadlineMs("postgres://app:super-secret-password@localhost/app", 6_000, localEnv),
    ).toBe(extended);
    expect(
      databaseOperationDeadlineMs(
        "postgres://app:super-secret-password@[::1]:55440/app",
        8_000,
        localEnv,
      ),
    ).toBe(extended);
  });

  it("keeps the requested deadline for hosted, preview, and production", () => {
    const hosted = "postgres://app:super-secret-password@ep-example.neon.tech/athlete_houze_dev";
    expect(databaseOperationDeadlineMs(hosted, 6_000, localEnv)).toBe(6_000);
    expect(databaseOperationDeadlineMs(loopbackUrl, 6_000, { APP_ENV: "preview" })).toBe(6_000);
    expect(
      databaseOperationDeadlineMs(loopbackUrl, 8_000, { APP_ENV: "local", VERCEL_ENV: "preview" }),
    ).toBe(8_000);
    expect(databaseOperationDeadlineMs(loopbackUrl, 6_000, { APP_ENV: "production" })).toBe(6_000);
    expect(
      databaseOperationDeadlineMs(loopbackUrl, 8_000, { APP_ENV: "local", NODE_ENV: "production" }),
    ).toBe(8_000);
  });

  it("derives loopback deadlines from the selected connect allowance plus the query margin", () => {
    const hostedDev =
      "postgres://app:super-secret-password@ep-example.neon.tech/athlete_houze_dev";
    const connectMs = postgresConnectTimeoutSeconds(loopbackUrl, localEnv) * 1000;
    const hostedConnectMs = postgresConnectTimeoutSeconds(hostedDev, localEnv) * 1000;
    expect(connectMs).toBeGreaterThan(hostedConnectMs);

    const graphDeadline = databaseOperationDeadlineMs(loopbackUrl, 6_000, localEnv);
    const intelligenceDeadline = databaseOperationDeadlineMs(loopbackUrl, 8_000, localEnv);
    expect(graphDeadline).toBe(connectMs + LOOPBACK_QUERY_MARGIN_MS);
    expect(intelligenceDeadline).toBe(connectMs + LOOPBACK_QUERY_MARGIN_MS);
    expect(graphDeadline).toBeGreaterThan(connectMs);
    expect(intelligenceDeadline).toBeGreaterThan(connectMs);
  });

  it("keeps preview, production, and hosted development on the caller deadline", () => {
    const preview = { APP_ENV: "preview", NODE_ENV: "development" };
    const production = { APP_ENV: "production", NODE_ENV: "production" };
    const hostedDev =
      "postgres://app:super-secret-password@ep-example.neon.tech/athlete_houze_dev";

    expect(postgresConnectTimeoutSeconds(loopbackUrl, preview)).toBe(5);
    expect(databaseOperationDeadlineMs(loopbackUrl, 6_000, preview)).toBe(6_000);
    expect(databaseOperationDeadlineMs(loopbackUrl, 8_000, preview)).toBe(8_000);
    expect(postgresConnectTimeoutSeconds(loopbackUrl, production)).toBe(5);
    expect(databaseOperationDeadlineMs(loopbackUrl, 6_000, production)).toBe(6_000);
    expect(databaseOperationDeadlineMs(loopbackUrl, 8_000, production)).toBe(8_000);
    expect(postgresConnectTimeoutSeconds(hostedDev, localEnv)).toBe(5);
    expect(databaseOperationDeadlineMs(hostedDev, 6_000, localEnv)).toBe(6_000);
    expect(databaseOperationDeadlineMs(hostedDev, 8_000, localEnv)).toBe(8_000);
  });

  it("keeps the caller deadline when the runtime is not positively local", () => {
    expect(databaseOperationDeadlineMs(loopbackUrl, 6_000, {})).toBe(6_000);
    expect(databaseOperationDeadlineMs(loopbackUrl, 8_000, { APP_ENV: "" })).toBe(8_000);
    expect(
      databaseOperationDeadlineMs(loopbackUrl, 6_000, {
        APP_ENV: "staging",
        NODE_ENV: "development",
      }),
    ).toBe(6_000);
    const development = { APP_ENV: "development", NODE_ENV: "development" };
    expect(databaseOperationDeadlineMs(loopbackUrl, 6_000, development)).toBe(extended);
    expect(databaseOperationDeadlineMs(loopbackUrl, 8_000, development)).toBe(extended);
  });

  it("fails safe for a malformed or missing connection string", () => {
    expect(postgresConnectTimeoutSeconds("not a url", localEnv)).toBe(5);
    expect(databaseOperationDeadlineMs("not a url", 6_000, localEnv)).toBe(6_000);
    expect(databaseOperationDeadlineMs(undefined, 8_000, localEnv)).toBe(8_000);
    expect(databaseOperationDeadlineMs("not a url", 6_000, { APP_ENV: "preview" })).toBe(6_000);
  });

  it("does not log credentials while choosing the deadline", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let thrown = "";
    try {
      databaseOperationDeadlineMs(loopbackUrl, 6_000, localEnv);
    } catch (cause) {
      thrown = cause instanceof Error ? cause.message : String(cause);
    }
    const output = error.mock.calls.flat().map((value) => String(value)).join(" ");
    expect(output).not.toContain("super-secret-password");
    expect(output).not.toContain(loopbackUrl);
    expect(thrown).not.toContain("super-secret-password");
    expect(thrown).not.toContain(loopbackUrl);
  });
});
