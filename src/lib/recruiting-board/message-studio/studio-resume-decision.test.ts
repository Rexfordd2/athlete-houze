import { describe, expect, it } from "vitest";
import { decideStudioResume } from "./studio-resume-decision";

const ATHLETE_A = ["session-a1", "session-a2"] as const;
const ATHLETE_B = ["session-b1"] as const;

describe("decideStudioResume", () => {
  it("resumes a requested session only when the viewer owns it", () => {
    expect(
      decideStudioResume({
        requestedSessionId: "session-a1",
        authorizedSessionIds: ATHLETE_A,
      }),
    ).toEqual({ kind: "direct", sessionId: "session-a1" });
  });

  it("refuses another athlete's session instead of falling through", () => {
    expect(
      decideStudioResume({
        requestedSessionId: ATHLETE_B[0],
        authorizedSessionIds: ATHLETE_A,
      }),
    ).toEqual({ kind: "unauthorized" });
  });

  it("uses the single authorized session when no query is supplied", () => {
    expect(
      decideStudioResume({
        requestedSessionId: null,
        authorizedSessionIds: ATHLETE_B,
      }),
    ).toEqual({ kind: "single", sessionId: "session-b1" });
  });

  it("does not pick the first of many authorized sessions", () => {
    const decision = decideStudioResume({
      requestedSessionId: "",
      authorizedSessionIds: ATHLETE_A,
    });
    expect(decision.kind).toBe("choose");
    if (decision.kind === "choose") {
      expect(decision.sessionIds).toEqual(["session-a1", "session-a2"]);
    }
  });

  it("returns an empty state when the athlete has no sessions", () => {
    expect(
      decideStudioResume({
        requestedSessionId: null,
        authorizedSessionIds: [],
      }),
    ).toEqual({ kind: "empty" });
  });
});
