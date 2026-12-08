import { describe, expect, it } from "vitest";
import {
  evidenceRefusal,
  FITMAP_SOURCE_FRESHNESS_DAYS,
  type EvidenceDraft,
} from "./evidence";
import { createInitialCaseState, deliveryTurnaround } from "./lifecycle";

const NOW = new Date("2026-12-08T18:00:00.000Z");

function fitmapDraft(statement: string, observedAt: string, sourceLabel = "Saved Recruiting FitMap"): EvidenceDraft {
  return {
    sourceLabel,
    observedAt,
    statement,
    boundariesAcknowledged: true,
    recordedBy: "op-1",
  };
}

describe("AH-R1: a school shown as verified needs a fresh official-source check", () => {
  it("refuses a verified claim that cites no official source", () => {
    const refusal = evidenceRefusal(
      "fitmap",
      fitmapDraft("Saved FitMap rows were source checked against the catalog.", "2026-12-07"),
      NOW,
    );
    expect(refusal).toMatch(/official https source/);
  });

  it("refuses a verified claim whose check is older than the freshness window", () => {
    const refusal = evidenceRefusal(
      "fitmap",
      fitmapDraft(
        "Verified the staff directory at https://ohiostatebuckeyes.com/sports/football/coaches/ for the one listed school.",
        "2026-08-09",
      ),
      NOW,
    );
    expect(refusal).toMatch(new RegExp(`last ${FITMAP_SOURCE_FRESHNESS_DAYS} days`));
  });

  it("accepts a verified claim with an official source checked inside the window", () => {
    expect(
      evidenceRefusal(
        "fitmap",
        fitmapDraft(
          "Verified the staff directory at https://ohiostatebuckeyes.com/sports/football/coaches/ today. Other programs stay unverified.",
          "2026-12-08",
        ),
        NOW,
      ),
    ).toBeNull();
  });

  it("accepts the window's first day and refuses the day before it", () => {
    const statement = "Verified the official page https://rolltide.com/sports/football/roster/coaches for this school.";
    expect(evidenceRefusal("fitmap", fitmapDraft(statement, "2026-11-08"), NOW)).toBeNull();
    expect(evidenceRefusal("fitmap", fitmapDraft(statement, "2026-11-07"), NOW)).not.toBeNull();
  });

  it("lets a package carry no school recommendation when every school is labeled unverified", () => {
    expect(
      evidenceRefusal(
        "fitmap",
        fitmapDraft(
          "No school is recommended in this package. All FitMap programs are left unverified.",
          "2026-08-09",
          "Manual evidence note",
        ),
        NOW,
      ),
    ).toBeNull();
  });

  it("does not treat 'not verified' as a verification claim", () => {
    expect(
      evidenceRefusal(
        "fitmap",
        fitmapDraft("Programs on the board were not verified and stay unverified for the family.", "2026-08-09"),
        NOW,
      ),
    ).toBeNull();
  });

  it("does not apply the school rule to other deliverables", () => {
    expect(
      evidenceRefusal(
        "checklist",
        {
          sourceLabel: "Manual evidence note",
          observedAt: "2026-08-09",
          statement: "Verified the saved checklist items with the family in person.",
          boundariesAcknowledged: true,
          recordedBy: "op-1",
        },
        NOW,
      ),
    ).toBeNull();
  });
});

describe("AH-R1: actual elapsed turnaround comes only from recorded times", () => {
  it("is empty before delivery", () => {
    const turnaround = deliveryTurnaround(createInitialCaseState({ athleteId: "a-1" }));
    expect(turnaround.clockToDeliveryMinutes).toBeNull();
    expect(turnaround.deliveryToAcknowledgementMinutes).toBeNull();
    expect(turnaround.deliveredOnTime).toBeNull();
  });

  it("measures clock start to delivery and delivery to acknowledgement", () => {
    const state = {
      ...createInitialCaseState({ athleteId: "a-1" }),
      operatorAcceptedAt: "2026-12-01T15:00:00.000Z",
      clockStartedAt: "2026-12-01T15:00:00.000Z",
      dueAt: "2026-12-04T15:00:00.000Z",
      deliveredAt: "2026-12-03T17:30:00.000Z",
      deliveryAcknowledgement: { acknowledgedAt: "2026-12-03T19:00:00.000Z", acknowledgedBy: "guardian-1" },
    };
    const turnaround = deliveryTurnaround(state);
    expect(turnaround.clockToDeliveryMinutes).toBe(50 * 60 + 30);
    expect(turnaround.deliveryToAcknowledgementMinutes).toBe(90);
    expect(turnaround.deliveredOnTime).toBe(true);
  });

  it("reports late delivery and refuses to compute from out-of-order times", () => {
    const late = {
      ...createInitialCaseState({ athleteId: "a-1" }),
      clockStartedAt: "2026-12-01T15:00:00.000Z",
      dueAt: "2026-12-04T15:00:00.000Z",
      deliveredAt: "2026-12-04T15:01:00.000Z",
    };
    expect(deliveryTurnaround(late).deliveredOnTime).toBe(false);
    const outOfOrder = { ...late, deliveredAt: "2026-11-30T15:00:00.000Z" };
    expect(deliveryTurnaround(outOfOrder).clockToDeliveryMinutes).toBeNull();
  });
});
