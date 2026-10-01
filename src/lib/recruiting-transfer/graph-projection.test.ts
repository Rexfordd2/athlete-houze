import { describe, expect, it } from "vitest";
import { recruitingGraphSummaries } from "./graph-projection";
import { authorizedSummaryFor, type RecruitingTransferEvent } from "./contract";
const athlete = "11111111-1111-4111-8111-111111111111";
const account = "22222222-2222-4222-8222-222222222222";
const event: RecruitingTransferEvent = { schemaVersion: "1.0.0", eventId: "graph-event-0001", idempotencyKey: "graph-idem-0001", eventType: "recruiting.change.recorded", sourceApp: "athlete_houze", sourceEnvironment: "development", houzeAthleteId: athlete, externalAthleteId: account, changeKey: "shortlist:example", sourceRevision: 1, occurredAt: "2026-10-01T00:00:00Z", recruitingChange: { kind: "shortlist_decision", decision: "hold", programKey: "program:example", programName: "Example State" } };
function receipt(revision = 1) {
  const summary = authorizedSummaryFor({ ...event, sourceRevision: revision }, "33333333-3333-4333-8333-333333333333");
  return { athleteId: athlete, status: "delivered", payload: event, boundAck: {
    schemaVersion: "1.0.0", contractVersion: "recruiting-transfer/1.1", acknowledged: true,
    eventId: event.eventId, idempotencyKey: event.idempotencyKey, houzeAthleteId: athlete, externalAthleteId: account,
    changeKey: event.changeKey, sourceRevision: 1, nilAccountId: account, nilRecordId: summary.nilRecordId,
    appliedRevision: revision, authorizedSummary: summary, duplicate: false, stale: revision > 1,
    applied: revision === 1, revisionOutcome: revision > 1 ? "current_revision_newer" : "applied",
  } };
}
describe("owned recruiting Graph projection", () => {
  it("shows the newest validated NIL summary and survives reload from receipts", () => {
    const rows = [receipt(), receipt(9)];
    expect(recruitingGraphSummaries(rows, athlete, account)).toEqual([receipt(9).boundAck.authorizedSummary]);
    expect(recruitingGraphSummaries(JSON.parse(JSON.stringify(rows)), athlete, account)).toEqual([receipt(9).boundAck.authorizedSummary]);
  });
  it("refuses another athlete, relinked account, pending or legacy unbound rows", () => {
    expect(recruitingGraphSummaries([receipt()], account, account)).toEqual([]);
    expect(recruitingGraphSummaries([receipt()], athlete, athlete)).toEqual([]);
    expect(recruitingGraphSummaries([{ ...receipt(), status: "pending" }], athlete, account)).toEqual([]);
    expect(recruitingGraphSummaries([{ ...receipt(), boundAck: null }], athlete, account)).toEqual([]);
  });
  it("rejects private fields in previously stored ACKs", () => {
    const row = receipt();
    const changed = { ...row, boundAck: { ...row.boundAck, authorizedSummary: { ...row.boundAck.authorizedSummary, privateNotes: "private" } } };
    expect(recruitingGraphSummaries([changed], athlete, account)).toEqual([]);
  });
});
