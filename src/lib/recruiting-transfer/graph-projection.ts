import type { AuthorizedRecruitingSummary } from "./contract";
import { parseRecruitingTransferAck, parseRecruitingTransferEvent } from "./contract";

export type RecruitingGraphReceipt = {
  athleteId: string;
  status: string;
  payload: unknown;
  boundAck: unknown;
};

/** Old unbound deliveries and other athletes' rows never become Graph evidence. */
export function recruitingGraphSummaries(
  rows: RecruitingGraphReceipt[], authorizedAthleteId: string, linkedNilAccountId: string,
): AuthorizedRecruitingSummary[] {
  const latest = new Map<string, AuthorizedRecruitingSummary>();
  for (const row of rows) {
    if (row.athleteId !== authorizedAthleteId || row.status !== "delivered") continue;
    const parsed = parseRecruitingTransferEvent(row.payload);
    if (!parsed.ok || parsed.event.houzeAthleteId !== authorizedAthleteId || parsed.event.externalAthleteId !== linkedNilAccountId) continue;
    const bound = parseRecruitingTransferAck(row.boundAck, parsed.event, linkedNilAccountId);
    if (!bound.ok) continue;
    const summary = bound.ack.authorizedSummary;
    const prior = latest.get(summary.changeKey);
    if (!prior || prior.sourceRevision < summary.sourceRevision) latest.set(summary.changeKey, summary);
  }
  return [...latest.values()];
}
