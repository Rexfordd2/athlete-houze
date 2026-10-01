import { describe, expect, it, beforeEach } from "vitest";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  acceptInvitation,
  assertSameAthleteAccess,
  canAuthorOutreachDraft,
  changeLinkRole,
  createEmptySupportTeamState,
  createInvitation,
  decideSupportCheckInRequests,
  expirePendingInvitations,
  filterPayloadForRole,
  hashInviteToken,
  peekInvitation,
  requireOperatorAccessAudit,
  revokeLink,
  scrubPrivateText,
  submitCheckIn,
  syncCheckInRequests,
  useSupportTeamMemoryStoreForTests,
  validateAthleteCheckIn,
  viewCheckInsForPrincipal,
  type SupportTeamState,
} from "./index";

const ATHLETE_A = DEMO_ATHLETE_ID;
const ATHLETE_B = "11111111-1111-4111-8111-111111111111";

function athleteActor(athleteId = ATHLETE_A) {
  return { kind: "athlete" as const, athleteId, label: "test:athlete" };
}

describe("support-team collaboration", () => {
  beforeEach(() => {
    useSupportTeamMemoryStoreForTests(true);
  });

  it("seeds least-privilege scopes per role", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    const coach = createInvitation(state, {
      role: "coach",
      actor: athleteActor(),
    });
    expect(coach.link.canReadScopes).toEqual([
      "coach_relevant",
      "share_safe_passport",
    ]);
    expect(coach.link.canWriteScopes).toEqual(["coach_relevant"]);
    expect(coach.link.canReadScopes).not.toContain("athlete_and_guardian");

    const parent = createInvitation(state, {
      role: "guardian",
      actor: athleteActor(),
    });
    expect(parent.link.canReadScopes).toContain("athlete_and_guardian");
    expect(parent.invitation.deliveryStatus).toBe("link_ready");
  });

  it("defaults to copyable link and never claims email when provider unavailable", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    const result = createInvitation(state, {
      role: "guardian",
      actor: athleteActor(),
      preferEmail: true,
      emailConfiguredAndTested: false,
    });
    expect(result.invitation.deliveryStatus).toBe("link_ready");
    expect(result.deliveryMessage.toLowerCase()).toContain("no email was sent");
    expect(result.invitePath.startsWith("/invite/")).toBe(true);
    expect(result.invitation.tokenHash).toBe(hashInviteToken(result.rawToken));
    expect(state.auditEvents[0]?.action).toBe("invite_issued");
  });

  it("accepts invitation and activates link", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    const { rawToken, link } = createInvitation(state, {
      role: "coach",
      actor: athleteActor(),
    });
    const peek = peekInvitation(state, rawToken);
    expect(peek.found).toBe(true);
    expect(peek.role).toBe("coach");

    const active = acceptInvitation(state, { rawToken, acceptedLabel: "coach1" });
    expect(active.status).toBe("active");
    expect(link.status).toBe("active");
    expect(state.auditEvents.some((a) => a.action === "invite_accepted")).toBe(
      true,
    );
    expect(() => acceptInvitation(state, { rawToken })).toThrow(/not found/i);
  });

  it("expires invitations and fails closed", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    const past = new Date("2020-01-01T00:00:00.000Z");
    const { rawToken, invitation } = createInvitation(state, {
      role: "trainer",
      actor: athleteActor(),
      now: past,
    });
    invitation.expiresAt = "2020-01-02T00:00:00.000Z";
    const now = new Date("2020-01-10T00:00:00.000Z");
    expect(expirePendingInvitations(state, now)).toBeGreaterThan(0);
    expect(peekInvitation(state, rawToken, now).found).toBe(false);
    expect(peekInvitation(state, rawToken, now).expired).toBe(true);
    expect(state.auditEvents.some((a) => a.action === "invite_expired")).toBe(
      true,
    );
  });

  it("revokes link and pending tokens", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    const { rawToken, link } = createInvitation(state, {
      role: "coach",
      actor: athleteActor(),
    });
    revokeLink(state, { linkId: link.id, actor: athleteActor() });
    expect(link.status).toBe("revoked");
    expect(peekInvitation(state, rawToken).found).toBe(false);
    expect(state.auditEvents.some((a) => a.action === "revoke")).toBe(true);
  });

  it("role change resets scopes to new role defaults and audits", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    const { link } = createInvitation(state, {
      role: "coach",
      actor: athleteActor(),
    });
    acceptInvitation(state, {
      rawToken: createInvitation(state, {
        role: "guardian",
        actor: athleteActor(),
      }).rawToken,
    });
    // use the coach link
    changeLinkRole(state, {
      linkId: link.id,
      newRole: "trainer",
      actor: athleteActor(),
    });
    expect(link.role).toBe("trainer");
    expect(link.canReadScopes).toContain("support_team");
    expect(link.canReadScopes).not.toContain("athlete_and_guardian");
    expect(state.auditEvents.some((a) => a.action === "role_change")).toBe(true);
  });

  it("denies cross-athlete access", () => {
    expect(() => assertSameAthleteAccess(ATHLETE_A, ATHLETE_B)).toThrow(
      /Cross-athlete/,
    );
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    expect(() =>
      createInvitation(state, {
        role: "coach",
        actor: athleteActor(ATHLETE_B),
      }),
    ).toThrow(/Cross-athlete/);
  });

  it("denies permission for coach inviting others and parent outreach", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    const coachInvite = createInvitation(state, {
      role: "coach",
      actor: athleteActor(),
    });
    acceptInvitation(state, { rawToken: coachInvite.rawToken });
    expect(() =>
      createInvitation(state, {
        role: "trainer",
        actor: {
          kind: "stakeholder",
          athleteId: ATHLETE_A,
          linkId: coachInvite.link.id,
          role: "coach",
        },
      }),
    ).toThrow(/Permission denied/);

    expect(
      canAuthorOutreachDraft({
        kind: "stakeholder",
        athleteId: ATHLETE_A,
        linkId: coachInvite.link.id,
        role: "guardian",
      }),
    ).toBe(false);
    expect(canAuthorOutreachDraft(athleteActor())).toBe(true);

    expect(() =>
      submitCheckIn(state, {
        actor: {
          kind: "stakeholder",
          athleteId: ATHLETE_A,
          linkId: coachInvite.link.id,
          role: "coach",
        },
        kind: "parent_pulse",
        payload: validateAthleteCheckIn({}),
      }),
    ).toThrow(/Permission denied/);
  });

  it("filters private fields from coach views", () => {
    expect(scrubPrivateText("Call mom at 555-123-4567")).toBe(
      "Private details removed",
    );
    const filtered = filterPayloadForRole("coach", {
      currentStrength: "Burst off the line",
      logisticalBarrier: "Travel cost this month",
      academicStability: "GPA dipping",
      recoveryPrivate: "surgery notes",
      email: "x@y.com",
    });
    expect(filtered.currentStrength).toBe("Burst off the line");
    expect(filtered.logisticalBarrier).toBeUndefined();
    expect(filtered.academicStability).toBeUndefined();
    expect(filtered.recoveryPrivate).toBeUndefined();
  });

  it("role-specific check-ins and least-privilege visibility", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
      isYouth: true,
    });
    const parent = createInvitation(state, {
      role: "guardian",
      actor: athleteActor(),
    });
    acceptInvitation(state, { rawToken: parent.rawToken });
    const coach = createInvitation(state, {
      role: "coach",
      actor: athleteActor(),
    });
    acceptInvitation(state, { rawToken: coach.rawToken });

    syncCheckInRequests(state, {
      academicFloorActive: true,
      coachVerifyNeeded: true,
      filmGap: true,
      overdueReviewDays: 7,
    });

    expect(
      state.requests.some((r) => r.kind === "athlete_checkin" && r.status === "open"),
    ).toBe(true);
    expect(
      state.requests.some((r) => r.kind === "parent_pulse" && r.status === "open"),
    ).toBe(true);
    expect(
      state.requests.some(
        (r) => r.kind === "coach_verification" && r.status === "open",
      ),
    ).toBe(true);

    // Without recovery floor, trainer should not be spammed
    expect(state.requests.some((r) => r.kind === "trainer_checkin")).toBe(false);

    submitCheckIn(state, {
      actor: athleteActor(),
      kind: "athlete_checkin",
      payload: validateAthleteCheckIn({
        actionsCompleted: "Film cut",
        win: "Faster release",
        challenge: "Consistency",
        barrier: "Schedule",
        lesson: "Prep earlier",
        helpNeeded: "Coach film review",
      }),
      requestId: state.requests.find((r) => r.kind === "athlete_checkin")?.id,
    });

    submitCheckIn(state, {
      actor: {
        kind: "stakeholder",
        athleteId: ATHLETE_A,
        linkId: parent.link.id,
        role: "guardian",
      },
      kind: "parent_pulse",
      payload: {
        observedChange: "More consistent homework",
        logisticalBarrier: "Travel next Saturday",
        academicStability: "Holding steady",
        supportNeeded: "Calendar help",
        progressNoticed: "Better attitude",
      },
      requestId: state.requests.find((r) => r.kind === "parent_pulse")?.id,
    });

    const coachView = viewCheckInsForPrincipal(state, {
      kind: "stakeholder",
      athleteId: ATHLETE_A,
      linkId: coach.link.id,
      role: "coach",
    });
    expect(
      coachView.every((c) =>
        ["coach_relevant", "share_safe_passport"].includes(c.visibility),
      ),
    ).toBe(true);
    const parentPayloadVisibleToCoach = coachView.find(
      (c) => c.kind === "parent_pulse",
    );
    expect(parentPayloadVisibleToCoach).toBeUndefined();

    const parentView = viewCheckInsForPrincipal(state, {
      kind: "stakeholder",
      athleteId: ATHLETE_A,
      linkId: parent.link.id,
      role: "guardian",
    });
    expect(parentView.some((c) => c.kind === "parent_pulse")).toBe(true);
  });

  it("triggers only relevant stakeholder requests", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
      isYouth: true,
    });
    const empty = decideSupportCheckInRequests(state, {});
    expect(empty).toEqual([]);

    const coachInvite = createInvitation(state, {
      role: "coach",
      actor: athleteActor(),
    });
    acceptInvitation(state, { rawToken: coachInvite.rawToken });
    const onlyCoach = decideSupportCheckInRequests(state, {
      coachVerifyNeeded: true,
    });
    expect(onlyCoach.map((p) => p.kind)).toEqual(["coach_verification"]);
    expect(onlyCoach.every((p) => p.kind !== "parent_pulse")).toBe(true);
  });

  it("operator sensitive access writes audit", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    const op = createInvitation(state, {
      role: "operator",
      actor: athleteActor(),
    });
    acceptInvitation(state, { rawToken: op.rawToken });
    requireOperatorAccessAudit(
      state,
      {
        kind: "stakeholder",
        athleteId: ATHLETE_A,
        linkId: op.link.id,
        role: "operator",
        label: "ops",
      },
      "manual_review_read",
    );
    expect(state.auditEvents.some((a) => a.action === "operator_access")).toBe(
      true,
    );
  });

  it("redacts tokens from audit payloads", () => {
    const state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "A",
    });
    createInvitation(state, { role: "coach", actor: athleteActor() });
    const audit = state.auditEvents[0];
    expect(JSON.stringify(audit)).not.toMatch(/rawToken/);
    expect(audit.afterJson?.tokenPrefix).toBeTruthy();
  });

  it("member management stays touch-sized and never claims an email was sent", async () => {
    const { existsSync, readFileSync } = await import("node:fs");
    const path = await import("node:path");
    const page = path.join(
      process.cwd(),
      "src/components/support-team/SupportMembersPanel.tsx",
    );
    expect(existsSync(page)).toBe(true);
    const source = readFileSync(page, "utf8");
    expect(source).toContain("min-h-11");
    expect(source).toContain("sm:flex-row");
    expect(source).toContain("Copy link");
    expect(source).not.toMatch(/email was sent successfully/i);
  });
});

describe("support-team invitation lifecycle matrix", () => {
  let state: SupportTeamState;

  beforeEach(() => {
    useSupportTeamMemoryStoreForTests(true);
    state = createEmptySupportTeamState({
      athleteId: ATHLETE_A,
      athleteDisplayName: "Jaylen",
      isYouth: true,
    });
  });

  for (const role of ["guardian", "coach", "trainer", "operator"] as const) {
    it(`covers full lifecycle for ${role}`, () => {
      const created = createInvitation(state, {
        role,
        actor: athleteActor(),
      });
      expect(created.link.status).toBe("invited");
      const active = acceptInvitation(state, { rawToken: created.rawToken });
      expect(active.status).toBe("active");
      revokeLink(state, { linkId: active.id, actor: athleteActor() });
      expect(active.status).toBe("revoked");
    });
  }
});
