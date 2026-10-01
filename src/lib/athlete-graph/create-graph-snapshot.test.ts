import { describe, expect, it } from "vitest";
import { computeScoreDeltas } from "./create-graph-snapshot";
import type { MomentumScores } from "./types";

function momentum(score: number): MomentumScores["performance"] {
  return {
    score,
    status: "building",
    explanation: "",
    topSignals: [],
    nextBestAction: "",
  };
}

describe("createGraphSnapshot helpers", () => {
  it("computes score deltas between snapshots", () => {
    const current: MomentumScores = {
      performance: momentum(52),
      content: momentum(48),
      audience: momentum(40),
      recruiting: momentum(55),
      opportunity: momentum(50),
    };
    const previous: MomentumScores = {
      performance: momentum(50),
      content: momentum(45),
      audience: momentum(40),
      recruiting: momentum(54),
      opportunity: momentum(48),
    };

    const deltas = computeScoreDeltas(current, previous);
    expect(deltas.performance).toBe(2);
    expect(deltas.content).toBe(3);
    expect(deltas.recruiting).toBe(1);
    expect(deltas.opportunity).toBe(2);
    expect(deltas.audience).toBe(0);
  });

  it("returns zero deltas without previous snapshot", () => {
    const current: MomentumScores = {
      performance: momentum(50),
      content: momentum(50),
      audience: momentum(50),
      recruiting: momentum(50),
      opportunity: momentum(50),
    };
    const deltas = computeScoreDeltas(current);
    expect(deltas.performance).toBe(0);
  });
});
