import { describe, expect, it } from "vitest";
import { observationsToSignals } from "./to-signals";

describe("observationsToSignals", () => {
  const athleteId = "11111111-1111-4111-8111-111111111111";
  const base = {
    provider: "whoop" as const,
    sourceRecordId: "cycle-1",
    occurredAt: "2026-12-10T11:00:00.000Z",
    category: "recovery_wellness" as const,
    value: 44,
    units: "%",
    metadata: {},
  };

  it("keeps outside data private, unverified and idempotent", () => {
    const [a, b] = observationsToSignals({
      athleteId,
      eventId: "e1",
      observations: [
        { ...base, signalType: "ext:whoop.recovery_score" },
        { ...base, signalType: "ext:whoop.hrv_rmssd", value: 31.8, units: "ms" },
      ],
    });
    expect(a.source).toBe("ext:whoop");
    expect(a.visibility).toBe("athlete_private");
    expect(a.confidence).toBeNull();
    expect(a.metadata).toMatchObject({ verifiedByHouze: false, healthData: true, providerName: "WHOOP" });
    expect(a.identityKey).not.toBe(b.identityKey);

    const [again] = observationsToSignals({
      athleteId,
      eventId: "e2",
      observations: [{ ...base, signalType: "ext:whoop.recovery_score" }],
    });
    expect(again.identityKey).toBe(a.identityKey);
  });
});
