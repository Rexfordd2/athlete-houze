import { describe, expect, it } from "vitest";
import { RECRUITING_TRANSFER_ROUTE } from "./contract";
import {
  assertDevelopmentTransferTarget,
  parseRecruitingTransferEvent,
  signRecruitingTransferBody,
  verifyRecruitingTransferRequest,
} from "./contract";

const EVENT = {
  schemaVersion: "1.0.0",
  eventId: "houze-evt-0001",
  idempotencyKey: "houze:shortlist:0001:rev-1",
  eventType: "recruiting.change.recorded",
  sourceApp: "athlete_houze",
  sourceEnvironment: "development",
  houzeAthleteId: "11111111-1111-4111-8111-111111111111",
  externalAthleteId: "ledger-user-1",
  changeKey: "shortlist:ok-state",
  sourceRevision: 1,
  occurredAt: "2026-09-30T12:00:00.000Z",
  recruitingChange: {
    kind: "shortlist_decision",
    decision: "interested",
    programKey: "ok-state",
    programName: "Example State",
  },
};

describe("recruiting transfer contract", () => {
  it("accepts a shortlist decision and rejects private fields and production events", () => {
    expect(parseRecruitingTransferEvent(EVENT).ok).toBe(true);
    const leaked = parseRecruitingTransferEvent({
      ...EVENT,
      recruitingChange: { ...EVENT.recruitingChange, parentEmail: "a@b.c" },
    });
    expect(leaked.ok).toBe(false);
    const production = parseRecruitingTransferEvent({
      ...EVENT,
      sourceEnvironment: "production",
    });
    expect(production.ok).toBe(false);
  });

  it("connects only to the local NIL Roster recruiting-events route", () => {
    const previous = process.env.APP_ENV;
    delete process.env.APP_ENV;
    const url = assertDevelopmentTransferTarget(
      `http://127.0.0.1:4010${RECRUITING_TRANSFER_ROUTE}`,
    );
    expect(url.pathname).toBe(RECRUITING_TRANSFER_ROUTE);
    expect(() =>
      assertDevelopmentTransferTarget(
        `https://athletehouze.com${RECRUITING_TRANSFER_ROUTE}`,
      ),
    ).toThrow(/non-local/);
    expect(() =>
      assertDevelopmentTransferTarget("http://127.0.0.1:4010/api/app-reports"),
    ).toThrow(/recruiting-events/);
    process.env.APP_ENV = "production";
    expect(() =>
      assertDevelopmentTransferTarget(
        `http://127.0.0.1:4010${RECRUITING_TRANSFER_ROUTE}`,
      ),
    ).toThrow(/disabled/);
    if (previous === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = previous;
  });

  it("round-trips the HMAC headers used by app-report ingest", () => {
    const body = JSON.stringify(EVENT);
    const signed = signRecruitingTransferBody(body, 1_700_000_000, "dev-secret");
    const ok = verifyRecruitingTransferRequest({
      rawBody: body,
      signatureHeader: signed.signature,
      timestampHeader: signed.timestamp,
      secret: "dev-secret",
      nowMs: 1_700_000_000_000,
    });
    expect(ok.ok).toBe(true);
  });
});
