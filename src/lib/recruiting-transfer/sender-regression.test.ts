import { describe, expect, it } from "vitest";
import { authorizedSummaryFor, parseRecruitingTransferAck, parseRecruitingTransferEvent, type RecruitingTransferEvent } from "./contract";
import { deliverOutboxEvent } from "./deliver";
import { enqueueRecruitingChange } from "./houze-outbox";
import type { Queryable } from "./nil-receiver";

const event: RecruitingTransferEvent = {
  schemaVersion: "1.0.0", eventId: "houze-repair-0001", idempotencyKey: "houze-repair-idem-0001",
  eventType: "recruiting.change.recorded", sourceApp: "athlete_houze", sourceEnvironment: "development",
  houzeAthleteId: "11111111-1111-4111-8111-111111111111", externalAthleteId: "ledger-user-1",
  changeKey: "shortlist:original", sourceRevision: 4, occurredAt: "2026-09-30T12:00:00Z",
  recruitingChange: { kind: "shortlist_decision", decision: "hold", programKey: "program:original", programName: "Example State" },
};
const account = "22222222-2222-4222-8222-222222222222";
const record = "33333333-3333-4333-8333-333333333333";
function ack() {
  return { schemaVersion: "1.0.0", contractVersion: "recruiting-transfer/1.1", eventId: event.eventId,
    idempotencyKey: event.idempotencyKey, houzeAthleteId: event.houzeAthleteId, externalAthleteId: event.externalAthleteId,
    changeKey: event.changeKey, sourceRevision: event.sourceRevision, nilAccountId: account,
    acknowledged: true, duplicate: false, stale: false, applied: true, revisionOutcome: "applied",
    nilRecordId: record, appliedRevision: event.sourceRevision, authorizedSummary: authorizedSummaryFor(event, record) };
}

describe("bound recruiting sender", () => {
  it("accepts applied, identical and current-newer responses", () => {
    expect(parseRecruitingTransferAck(ack(), event, account).ok).toBe(true);
    expect(parseRecruitingTransferAck({ ...ack(), applied: false, duplicate: true, revisionOutcome: "current_revision_matches" }, event, account).ok).toBe(true);
    const summary = authorizedSummaryFor({ ...event, sourceRevision: 9, recruitingChange: { ...event.recruitingChange, decision: "interested" } }, record);
    expect(parseRecruitingTransferAck({ ...ack(), applied: false, stale: true, appliedRevision: 9, revisionOutcome: "current_revision_newer", authorizedSummary: summary }, event, account).ok).toBe(true);
  });
  for (const key of ["eventId", "idempotencyKey", "houzeAthleteId", "externalAthleteId", "changeKey", "sourceRevision", "nilAccountId", "schemaVersion", "contractVersion"]) {
    it(`rejects mismatched ${key}`, () => {
      expect(parseRecruitingTransferAck({ ...ack(), [key]: "unrelated" }, event, account).ok).toBe(false);
    });
  }
  it("rejects unknown fields, malformed ids, unsafe summary and invalid outcome combinations", () => {
    const invalid = [
      { ...ack(), extra: true }, { ...ack(), nilRecordId: "" }, { ...ack(), appliedRevision: -1 },
      { ...ack(), duplicate: true }, { ...ack(), applied: false }, { ...ack(), stale: true },
      { ...ack(), revisionOutcome: "current_revision_newer" },
      { ...ack(), authorizedSummary: { ...ack().authorizedSummary, privateNotes: "must not cross" } },
      { ...ack(), authorizedSummary: { ...ack().authorizedSummary, programKey: "other:program" } },
      { ...ack(), authorizedSummary: { ...ack().authorizedSummary, decision: "pass" } },
      { ...ack(), authorizedSummary: { ...ack().authorizedSummary, nilRecordId: account } },
    ];
    for (const value of invalid) expect(parseRecruitingTransferAck(value, event, account).ok).toBe(false);
    expect(parseRecruitingTransferEvent({ ...event, privateNotes: "unexpected" }).ok).toBe(false);
    expect(parseRecruitingTransferEvent({ ...event, recruitingChange: { ...event.recruitingChange, ranking: 1 } }).ok).toBe(false);
  });
  it("keeps delivery pending on an unrelated ACK and forbids redirects", async () => {
    let delivered = false;
    let redirect: RequestRedirect | undefined;
    const sql = { unsafe: async (query: string) => {
      if (query.includes("attempt_count = attempt_count + 1")) return [{ payload: event, attempt_count: 1 }];
      if (query.includes("SET status = 'delivered'")) { delivered = true; return [{ id: "row" }]; }
      return [];
    } } as unknown as Queryable;
    const result = await deliverOutboxEvent(sql, { eventId: event.eventId, expectedNilAccountId: account,
      targetUrl: "http://127.0.0.1:4010/api/integrations/athlete-houze/recruiting-events", secret: "local-test",
      fetchImpl: (async (_url, init) => { redirect = init?.redirect; return new Response(JSON.stringify({ ...ack(), nilAccountId: event.houzeAthleteId })); }) as typeof fetch,
    });
    expect(result.delivered).toBe(false);
    expect(delivered).toBe(false);
    expect(redirect).toBe("error");
  });
  it("only marks delivered with the validated projection", async () => {
    let summary: unknown;
    const sql = { unsafe: async (query: string, params: unknown[]) => {
      if (query.includes("attempt_count = attempt_count + 1")) return [{ payload: event, attempt_count: 1 }];
      if (query.includes("SET status = 'delivered'")) { summary = params[2]; return [{ id: "row" }]; }
      return [];
    } } as unknown as Queryable;
    const result = await deliverOutboxEvent(sql, { eventId: event.eventId, expectedNilAccountId: account,
      targetUrl: "http://127.0.0.1:4010/api/integrations/athlete-houze/recruiting-events", secret: "local-test",
      fetchImpl: (async () => new Response(JSON.stringify(ack()))) as typeof fetch,
    });
    expect(result.delivered).toBe(true);
    expect(summary).toEqual(ack().authorizedSummary);
  });
  it("compares full JSONB payload for collisions on either unique key", async () => {
    let collisionQuery = "";
    let matches = true;
    const sql = { unsafe: async (query: string) => {
      if (query.includes("INSERT")) return [];
      collisionQuery = query;
      return [{ payload: event, payload_matches: matches, event_id: event.eventId }];
    } } as unknown as Queryable;
    expect((await enqueueRecruitingChange(sql, event)).event_id).toBe(event.eventId);
    expect(collisionQuery).toContain("event_id = $1 OR idempotency_key = $2");
    expect(collisionQuery).toContain("payload = $3::jsonb");
    matches = false;
    await expect(enqueueRecruitingChange(sql, event)).rejects.toThrow(/conflicts/);
  });
});
