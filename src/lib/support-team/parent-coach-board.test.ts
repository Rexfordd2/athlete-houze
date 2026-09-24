import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildFamilySummary, checkInTriggerReason } from "./family-summary";
import {
  allowedReadVisibilities,
  projectCheckInsForCaller,
  projectOpenRequestsForCaller,
} from "./project-board";
import {
  SUPPORT_BOARD_TABS,
  resolveSupportBoardTab,
  supportBoardTabHref,
} from "./board-tabs";
import { decideInvitationDelivery } from "./delivery";
import { stakeholderRoleForRelationship, viewerRoleLabel } from "./types";
import type {
  SupportCheckIn,
  SupportCheckInRequest,
  SupportStakeholderLink,
} from "./types";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}

function link(
  overrides: Partial<SupportStakeholderLink> = {},
): SupportStakeholderLink {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    athleteId: "22222222-2222-4222-8222-222222222222",
    userId: "33333333-3333-4333-8333-333333333333",
    guardianId: null,
    role: "coach",
    status: "active",
    displayLabel: "Coach Reed",
    canReadScopes: ["coach_relevant", "share_safe_passport"],
    canWriteScopes: ["coach_relevant"],
    authorizedDomains: [],
    invitedAt: null,
    activatedAt: null,
    revokedAt: null,
    metadata: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function checkIn(overrides: Partial<SupportCheckIn> = {}): SupportCheckIn {
  return {
    id: "check-1",
    athleteId: "22222222-2222-4222-8222-222222222222",
    stakeholderLinkId: null,
    requestId: null,
    kind: "athlete_checkin",
    role: "athlete",
    visibility: "support_team",
    payload: {},
    actorUserId: null,
    actorLabel: null,
    submittedAt: "2026-02-01T00:00:00.000Z",
    metadata: {},
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    ...overrides,
  };
}

function request(
  overrides: Partial<SupportCheckInRequest> = {},
): SupportCheckInRequest {
  return {
    id: "request-1",
    athleteId: "22222222-2222-4222-8222-222222222222",
    stakeholderLinkId: null,
    kind: "athlete_checkin",
    triggerKey: "athlete_relevant_checkin",
    status: "open",
    visibility: "support_team",
    dueAt: null,
    completedAt: null,
    completedCheckInId: null,
    metadata: {},
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("Parent/Coach Board persistence", () => {
  it("uses the migrated stakeholder tables rather than the filesystem", () => {
    const repository = read("src/lib/support-team/repository.ts");
    for (const table of [
      "athleteStakeholderLinks",
      "athleteStakeholderInvitations",
      "athleteSupportCheckInRequests",
      "athleteSupportCheckIns",
      "athleteGraphAuditEvents",
    ]) {
      expect(repository).toContain(table);
    }
    expect(repository).not.toContain("node:fs");
  });

  it("keeps the legacy JSON store out of every runtime path", () => {
    const store = read("src/lib/support-team/store.ts");
    expect(store).not.toContain("node:fs");
    expect(store).not.toContain("writeFile");
    expect(store).not.toContain("readFile");

    for (const file of [
      "src/app/dashboard/support-team/page.tsx",
      "src/app/dashboard/parent-summary/page.tsx",
      "src/app/invite/[token]/page.tsx",
      "src/app/actions/support-team-actions.ts",
      "src/lib/support-team/load-board.ts",
      "src/lib/support-team/board-service.ts",
      "src/lib/support-team/invitations.ts",
    ]) {
      const source = read(file);
      expect(source).not.toContain("support-team/store");
      expect(source).not.toContain("loadSupportTeamState");
      expect(source).not.toContain("saveSupportTeamState");
      expect(source).not.toContain("withSupportTeamState");
    }
  });

  it("lets a failed write surface instead of reporting success", () => {
    const repository = read("src/lib/support-team/repository.ts");
    expect(repository).toContain("could not be saved");
    // No catch may quietly downgrade a dropped write to an in-memory copy.
    expect(repository).not.toMatch(/catch\s*\{\s*\/\/[^\n]*memory/i);
  });
});

describe("Parent/Coach Board authorization", () => {
  it("gates opening the board on read access, not member management", () => {
    const access = read("src/lib/support-team/board-access.ts");
    expect(access).toContain(
      'export const SUPPORT_BOARD_READ_RESOURCE = "coach_relevant"',
    );
    expect(access).toContain(
      'export const SUPPORT_BOARD_MANAGE_RESOURCE = "support_team_manage"',
    );

    const page = read("src/app/dashboard/support-team/page.tsx");
    expect(page).toContain("SUPPORT_BOARD_READ_RESOURCE");
    expect(page).not.toContain('resource: "support_team_manage"');
  });

  it("re-resolves every submitted link id against the caller", () => {
    const access = read("src/lib/support-team/board-access.ts");
    expect(access).toContain("export async function requireSubmittedLink");
    expect(access).toContain("findStakeholderLinkForAthlete");
    expect(access).toContain("caller.link.id !== linkId");

    const service = read("src/lib/support-team/board-service.ts");
    const revoke = service.slice(service.indexOf("export async function revokeSupportMember"));
    expect(revoke).toContain("requireSubmittedLink");
    const roleChange = service.slice(
      service.indexOf("export async function changeSupportMemberRole"),
    );
    expect(roleChange).toContain("requireSubmittedLink");
  });

  it("never resolves the athlete or the acting role from client input", () => {
    const actions = read("src/app/actions/support-team-actions.ts");
    expect(actions).not.toContain("DEMO_ATHLETE_ID");
    expect(actions).not.toContain("assertDemoMutationAllowed");
    // Check-in submitters take no linkId — the caller's own link is resolved.
    expect(actions).not.toMatch(/submitParentPulseAction\(input: \{\s*linkId/);
    expect(actions).toContain("resolveSupportBoardCaller");
  });

  it("maps each relationship to exactly one stakeholder role", () => {
    expect(stakeholderRoleForRelationship("athlete_self")).toBeNull();
    expect(stakeholderRoleForRelationship("guardian")).toBe("guardian");
    expect(stakeholderRoleForRelationship("coach")).toBe("coach");
    expect(stakeholderRoleForRelationship("trainer")).toBe("trainer");
    expect(stakeholderRoleForRelationship("authorized_operator")).toBe(
      "operator",
    );
    expect(viewerRoleLabel("athlete_self")).toBe("Athlete");
    expect(viewerRoleLabel("guardian")).toBe("Parent / guardian");
  });
});

describe("Parent/Coach Board field scoping", () => {
  it("never lets a link widen its role ceiling", () => {
    const widened = link({
      canReadScopes: [
        "athlete_private",
        "athlete_and_guardian",
        "coach_relevant",
      ],
    });
    expect(
      allowedReadVisibilities({ relationshipType: "coach", link: widened }),
    ).toEqual(["coach_relevant"]);
  });

  it("keeps operator-only records away from the athlete", () => {
    const visible = allowedReadVisibilities({
      relationshipType: "athlete_self",
      link: null,
    });
    expect(visible).not.toContain("operator_only");
    expect(visible).toContain("athlete_private");
  });

  it("hides family and academic detail from a coach", () => {
    const projected = projectCheckInsForCaller(
      { relationshipType: "coach", link: link() },
      [
        checkIn({
          id: "coach-visible",
          kind: "coach_verification",
          visibility: "coach_relevant",
          payload: {
            currentStrength: "Burst off the line",
            logisticalBarrier: "Travel cost this month",
            academicStability: "GPA dipping",
          },
        }),
        checkIn({
          id: "family-only",
          kind: "parent_pulse",
          visibility: "athlete_and_guardian",
          payload: { observedChange: "Steadier homework" },
        }),
      ],
    );

    expect(projected.map((item) => item.id)).toEqual(["coach-visible"]);
    const payload = projected[0].payload as Record<string, unknown>;
    expect(payload.currentStrength).toBe("Burst off the line");
    expect(payload.logisticalBarrier).toBeUndefined();
    expect(payload.academicStability).toBeUndefined();
  });

  it("shows a stakeholder only the requests assigned to their own link", () => {
    const own = link({ id: "link-own" });
    const requests = [
      request({ id: "athlete-task", stakeholderLinkId: null }),
      request({
        id: "coach-task",
        kind: "coach_verification",
        stakeholderLinkId: "link-own",
      }),
      request({
        id: "other-task",
        kind: "parent_pulse",
        stakeholderLinkId: "link-other",
      }),
    ];

    expect(
      projectOpenRequestsForCaller(
        { relationshipType: "coach", link: own },
        requests,
      ).map((item) => item.id),
    ).toEqual(["coach-task"]);

    expect(
      projectOpenRequestsForCaller(
        { relationshipType: "athlete_self", link: null },
        requests,
      ),
    ).toHaveLength(3);
  });

  it("gives a relationship with no stakeholder link no assigned work", () => {
    expect(
      projectOpenRequestsForCaller(
        { relationshipType: "guardian", link: null },
        [request({ stakeholderLinkId: "link-a", kind: "parent_pulse" })],
      ),
    ).toEqual([]);
  });
});

describe("Parent/Coach Board signals", () => {
  it("derives signals from saved rows instead of literals", () => {
    const derive = read("src/lib/support-team/derive-signals.ts");
    expect(derive).toContain("athleteDomainBarriers");
    expect(derive).toContain("athleteGraphEvidence");
    expect(derive).toContain("findRecentCheckIns");

    const page = read("src/app/dashboard/support-team/page.tsx");
    expect(page).not.toContain("filmGap: true");
    expect(page).not.toContain("academicFloorActive: true");
    expect(page).not.toContain("coachVerifyNeeded: true");
    expect(page).not.toContain("isYouth: true");
    expect(page).not.toContain("overdueReviewDays: 7");
  });

  it("keeps board rendering read-only", () => {
    const loader = read("src/lib/support-team/load-board.ts");
    expect(loader).toContain("readSupportTeamState");
    expect(loader).not.toContain("syncCheckInRequests");
    expect(loader).not.toContain("expireStalePendingInvitations");
    expect(loader).not.toContain("insertCheckInRequest");

    // Writing requests belongs to the explicit action only.
    const service = read("src/lib/support-team/board-service.ts");
    expect(service).toContain("refreshSupportCheckInRequests");
    expect(service).toContain("findOpenRequestTriggerKeys");
  });

  it("derives youth status from consent and classification records", () => {
    const youth = read("src/lib/support-team/youth-status.ts");
    expect(youth).toContain("consentRecords");
    expect(youth).toContain("youthPath");
    expect(youth).toContain("deriveAgeBand");
  });
});

describe("Invitation resolution and acceptance", () => {
  it("resolves the token hash to the athlete it was issued for", () => {
    const repository = read("src/lib/support-team/repository.ts");
    expect(repository).toContain(
      "eq(athleteStakeholderInvitations.tokenHash, tokenHash)",
    );

    const page = read("src/app/invite/[token]/page.tsx");
    expect(page).not.toContain("DEMO_ATHLETE_ID");
    expect(page).not.toContain("Jaylen Carter");
    expect(page).toContain("previewSupportInvitation");
  });

  it("reports each terminal invitation state distinctly", () => {
    const repository = read("src/lib/support-team/repository.ts");
    for (const outcome of [
      '"not_found"',
      '"expired"',
      '"revoked"',
      '"already_accepted"',
      '"superseded"',
      '"pending"',
    ]) {
      expect(repository).toContain(outcome);
    }

    const client = read("src/components/support-team/InviteAcceptClient.tsx");
    for (const key of ["expired", "revoked", "already_used", "superseded"]) {
      expect(client).toContain(`${key}:`);
    }
  });

  it("claims an invitation atomically for one user", () => {
    const repository = read("src/lib/support-team/repository.ts");
    const claim = repository.slice(
      repository.indexOf("export async function claimInvitationForUser"),
    );
    expect(claim).toContain('eq(athleteStakeholderInvitations.status, "pending")');
    expect(claim).toContain("isNull(athleteStakeholderInvitations.acceptedUserId)");
    expect(claim).toContain("gt(athleteStakeholderInvitations.expiresAt, input.now)");
    expect(claim).toContain("acceptedUserId: input.userId");
  });

  it("binds the invitee, the link, and the ownership ceiling on acceptance", () => {
    const invitations = read("src/lib/support-team/invitations.ts");
    expect(invitations).toContain("claimInvitationForUser");
    expect(invitations).toContain("activateStakeholderLink");
    expect(invitations).toContain("defaultScopeForRelationship");
    expect(invitations).toContain("releaseClaimedInvitation");
    // A losing concurrent accept is told the invitation is used, not granted.
    expect(invitations).toContain('if (!claimed) return { ok: false, reason: "already_used" }');
    // No personal athlete is created for the invitee first.
    expect(invitations).not.toContain("insertAthlete");
    expect(invitations).not.toContain("createOwnedAthlete");
  });

  it("authenticates the actual invitee rather than an owned athlete", () => {
    const actions = read("src/app/actions/support-team-actions.ts");
    const accept = actions.slice(
      actions.indexOf("export async function acceptSupportInviteAction"),
    );
    expect(accept).toContain("requireCurrentInternalUser");
    expect(accept).not.toContain("requirePrimaryOwnedAthleteRead");
    expect(accept).toContain("rawToken: input.token");
  });

  it("takes revocation and role changes into effect immediately", () => {
    const repository = read("src/lib/support-team/repository.ts");
    const active = repository.slice(
      repository.indexOf("export async function findActiveStakeholderLinkForUser"),
    );
    expect(active).toContain('eq(athleteStakeholderLinks.status, "active")');
    expect(active).toContain("isNull(athleteStakeholderLinks.revokedAt)");

    const service = read("src/lib/support-team/board-service.ts");
    expect(service).toContain("revokeRelationshipForLink");
    expect(service).toContain("store.revokeRelationship");
  });

  it("never claims an email was sent without a tested provider", () => {
    expect(decideInvitationDelivery({}).status).toBe("link_ready");
    const fallback = decideInvitationDelivery({ preferEmail: true });
    expect(fallback.status).toBe("link_ready");
    expect(fallback.message.toLowerCase()).toContain("no email was sent");
    expect(
      decideInvitationDelivery({
        preferEmail: true,
        emailConfiguredAndTested: true,
      }).status,
    ).toBe("email_sent");
  });
});

describe("Reviews / Tasks / Members and the family summary", () => {
  it("organizes the board into the three named tabs, opening on the viewer's own work", () => {
    // Tasks is what a parent or coach came for, so it is first and default.
    expect(SUPPORT_BOARD_TABS[0]?.id).toBe("tasks");
    expect(resolveSupportBoardTab(undefined)).toBe("tasks");
    expect(resolveSupportBoardTab("bogus")).toBe("tasks");
    expect(supportBoardTabHref("tasks")).toBe("/dashboard/support-team");

    // Every other tab keeps a working, bookmarkable URL.
    expect(resolveSupportBoardTab("reviews")).toBe("reviews");
    expect(resolveSupportBoardTab("members")).toBe("members");
    expect(supportBoardTabHref("reviews")).toBe("/dashboard/support-team?tab=reviews");
    expect(supportBoardTabHref("members")).toBe("/dashboard/support-team?tab=members");

    const board = read("src/components/support-team/ParentCoachBoard.tsx");
    expect(board).toContain("SUPPORT_BOARD_TABS");
    for (const tab of ["reviews", "tasks", "members"]) {
      expect(board).toContain(`activeTab === "${tab}"`);
    }
  });

  it("explains an open request instead of printing its trigger key", () => {
    expect(checkInTriggerReason("coach_verification_needed")).toBe(
      "A claim is waiting on a coach to confirm it",
    );
    // An unmapped key says nothing rather than leaking an identifier.
    expect(checkInTriggerReason("some_future_key")).toBeNull();

    const board = read("src/components/support-team/ParentCoachBoard.tsx");
    expect(board).not.toContain('triggerKey.replaceAll("_", " ")');
    expect(board).toContain("checkInTriggerReason(request.triggerKey)");
  });

  it("builds the family summary from real records with no sprint input", () => {
    const summary = buildFamilySummary({
      athleteDisplayName: "Jordan Blake",
      isYouth: true,
      youthExplanation: "Setup classified this athlete as high school.",
      members: [link({ role: "guardian", displayLabel: "Dana Blake" })],
      openRequests: [request({ kind: "parent_pulse", dueAt: null })],
      checkIns: [
        checkIn({
          submittedAt: "2026-02-24T00:00:00.000Z",
          payload: { win: "Faster release", helpNeeded: "Film review" },
        }),
      ],
      openBarrierDomains: ["academic_life_stability"],
      signalReasons: ["Last check-in was 7 days ago."],
      now: new Date("2026-03-03T00:00:00.000Z"),
    });

    expect(summary.athleteDisplayName).toBe("Jordan Blake");
    expect(summary.daysSinceLastCheckIn).toBe(7);
    expect(summary.members).toHaveLength(1);
    expect(summary.openAsks).toHaveLength(1);
    expect(summary.openBarrierDomains).toEqual(["Academic and life stability"]);
    expect(summary.recentCheckIns[0].lines.map((line) => line.label)).toEqual([
      "Win",
      "Help needed",
    ]);
  });

  it("shows a family summary without a Proof Sprint purchase", () => {
    const page = read("src/app/dashboard/parent-summary/page.tsx");
    expect(page).toContain("FamilySummaryPanel");
    // The sprint block is conditional, not a prerequisite for the page.
    expect(page).toContain("sprintModel ?");
    expect(page).not.toMatch(/if \(!stored\)/);
    expect(page.indexOf("FamilySummaryPanel")).toBeLessThan(
      page.indexOf("Proof Sprint commitment"),
    );
  });

  it("keeps invite tokens and the access log out of non-manager views", () => {
    const loader = read("src/lib/support-team/load-board.ts");
    expect(loader).toContain("caller.canManageMembers\n      ? state.invitations");
    expect(loader).toContain("auditEvents: caller.canManageMembers");
  });
});
