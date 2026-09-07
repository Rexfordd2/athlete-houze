import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { AthleteDataVisibility, AthleteGraphDomain } from "@/db/schema/athlete-graph";
import { SUPPORT_BOARD_READ_RESOURCE } from "./board-access";
import type { DerivedSupportRecords } from "./derive-signals";
import { buildFamilySummary } from "./family-summary";
import {
  projectSupportSignalsForCaller,
  type CallerProjection,
} from "./project-board";
import { ATHLETE_TOOL_NAV } from "@/lib/athlete-houze/athlete-nav";

const ROOT = process.cwd();

function read(relative: string): string {
  return readFileSync(path.join(ROOT, relative), "utf8");
}

/**
 * R2 — a coach-facing summary must not disclose private barrier categories.
 *
 * The system signals deliberately span every barrier row, because deciding
 * which check-in requests to open needs them all. What must never span every
 * row is the data handed back to a viewer.
 */
function records(
  overrides: Partial<DerivedSupportRecords> = {},
): DerivedSupportRecords {
  return {
    barriers: [
      // Private family/academic work: outside the coach ceiling.
      { domain: "academic_life_stability", visibility: "athlete_and_guardian" },
      // Private recovery work: also outside the coach ceiling.
      { domain: "recovery_availability", visibility: "athlete_private" },
      // Coach-relevant work: inside it.
      { domain: "movement_quality", visibility: "coach_relevant" },
    ],
    filmEvidence: [],
    needsReviewEvidence: [{ visibility: "coach_relevant" }],
    checkIns: [
      {
        visibility: "coach_relevant",
        submittedAt: new Date("2026-02-01T00:00:00.000Z"),
      },
    ],
    accountSince: new Date("2026-01-01T00:00:00.000Z"),
    latestCheckInAt: new Date("2026-02-01T00:00:00.000Z"),
    reviewAnchor: new Date("2026-02-01T00:00:00.000Z"),
    ...overrides,
  };
}

const NOW = new Date("2026-03-01T00:00:00.000Z");

const COACH: CallerProjection = {
  relationshipType: "coach",
  link: {
    id: "link-coach",
    athleteId: "athlete-1",
    userId: "user-coach",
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
  },
};

const ATHLETE: CallerProjection = { relationshipType: "athlete_self", link: null };

const GUARDIAN: CallerProjection = {
  relationshipType: "guardian",
  link: {
    ...COACH.link!,
    id: "link-guardian",
    role: "guardian",
    displayLabel: "Parent",
    canReadScopes: [
      "athlete_and_guardian",
      "support_team",
      "coach_relevant",
      "share_safe_passport",
    ],
    canWriteScopes: ["athlete_and_guardian"],
  },
};

describe("Parent/Coach Board role boundaries (R2)", () => {
  it("withholds private barrier domains from a restricted coach", () => {
    const projected = projectSupportSignalsForCaller(COACH, records(), NOW);

    expect(projected.openBarrierDomains).toEqual(["movement_quality"]);
    expect(projected.openBarrierDomains).not.toContain("academic_life_stability");
    expect(projected.openBarrierDomains).not.toContain("recovery_availability");
  });

  it("does not leak a revealing barrier count to a coach", () => {
    /*
     * The count alone discloses that private work exists. Reporting "3
     * domains" while showing one label is the leak this guards.
     */
    const projected = projectSupportSignalsForCaller(COACH, records(), NOW);
    const barrierReason = projected.reasons.find((line) =>
      line.includes("Open barriers"),
    );

    expect(barrierReason).toBe("Open barriers recorded in 1 domain.");
    expect(projected.reasons.join(" ")).not.toContain("3 domains");
    expect(projected.reasons.join(" ")).not.toContain("2 domains");
  });

  it("gives the athlete and guardian their own authorized information", () => {
    const forAthlete = projectSupportSignalsForCaller(ATHLETE, records(), NOW);
    expect(forAthlete.openBarrierDomains).toEqual([
      "academic_life_stability",
      "recovery_availability",
      "movement_quality",
    ]);

    /*
     * A guardian reads `athlete_and_guardian` but not `athlete_private`, so
     * the academic barrier is theirs and the private recovery note is not.
     */
    const forGuardian = projectSupportSignalsForCaller(GUARDIAN, records(), NOW);
    expect(forGuardian.openBarrierDomains).toEqual([
      "academic_life_stability",
      "movement_quality",
    ]);
  });

  it("withholds evidence the caller cannot read rather than reporting it", () => {
    const withPrivateFilm = records({
      filmEvidence: [{ visibility: "athlete_private" }],
      needsReviewEvidence: [{ visibility: "athlete_private" }],
    });

    const forCoach = projectSupportSignalsForCaller(COACH, withPrivateFilm, NOW);
    // Film exists but not for this coach: their view cannot claim it is absent.
    expect(forCoach.reasons).toContain("No film available in your view");
    expect(forCoach.reasons).not.toContain(
      "No film or media evidence is saved on the Athlete Graph yet.",
    );
    expect(forCoach.reasons).not.toContain(
      "At least one saved evidence item is marked needs review.",
    );

    const forAthlete = projectSupportSignalsForCaller(
      ATHLETE,
      withPrivateFilm,
      NOW,
    );
    expect(forAthlete.reasons).not.toContain(
      "No film or media evidence is saved on the Athlete Graph yet.",
    );
    expect(forAthlete.reasons).toContain(
      "At least one saved evidence item is marked needs review.",
    );
  });

  it("derives review cadence from check-ins the caller can read", () => {
    const projected = projectSupportSignalsForCaller(COACH, records(), NOW);
    expect(projected.reasons.join(" ")).toContain("Last check-in was 28 days ago");

    const privateOnly = records({
      checkIns: [
        {
          visibility: "athlete_private",
          submittedAt: new Date("2026-02-01T00:00:00.000Z"),
        },
      ],
      latestCheckInAt: new Date("2026-02-01T00:00:00.000Z"),
    });
    const forCoach = projectSupportSignalsForCaller(COACH, privateOnly, NOW);
    expect(forCoach.reasons.join(" ")).not.toContain("Last check-in was 28 days ago");
  });

  it("intersects relationship grants with the role ceiling and the link", () => {
    const narrowedRelationship = {
      ...COACH,
      effectiveReadVisibilities: ["share_safe_passport"] as const,
    };
    const projected = projectSupportSignalsForCaller(
      narrowedRelationship,
      records({
        filmEvidence: [{ visibility: "coach_relevant" }],
        needsReviewEvidence: [{ visibility: "coach_relevant" }],
      }),
      NOW,
    );
    expect(projected.openBarrierDomains).toEqual([]);
    expect(projected.reasons).toContain("No film available in your view");
    expect(projected.reasons.join(" ")).not.toContain("needs review");
  });

  it("intersects a narrowed link even when the relationship grant is wider", () => {
    const narrowedLink: CallerProjection = {
      ...COACH,
      effectiveReadVisibilities: ["coach_relevant", "share_safe_passport"],
      link: {
        ...COACH.link!,
        canReadScopes: ["share_safe_passport"],
      },
    };
    const projected = projectSupportSignalsForCaller(
      narrowedLink,
      records({
        filmEvidence: [{ visibility: "coach_relevant" }],
        needsReviewEvidence: [{ visibility: "coach_relevant" }],
      }),
      NOW,
    );
    expect(projected.openBarrierDomains).toEqual([]);
    expect(projected.reasons).toContain("No film available in your view");
  });

  it("applies trainer domain restrictions only when the link lists domains", () => {
    const trainer: CallerProjection = {
      relationshipType: "trainer",
      effectiveReadVisibilities: [
        "support_team",
        "coach_relevant",
        "share_safe_passport",
      ],
      link: {
        ...COACH.link!,
        role: "trainer",
        canReadScopes: [
          "support_team",
          "coach_relevant",
          "share_safe_passport",
        ],
        authorizedDomains: ["movement_quality"],
      },
    };
    const projected = projectSupportSignalsForCaller(trainer, records(), NOW);
    expect(projected.openBarrierDomains).toEqual(["movement_quality"]);
    expect(projected.openBarrierDomains).not.toContain("academic_life_stability");

    const unrestricted: CallerProjection = {
      relationshipType: "trainer",
      effectiveReadVisibilities: [
        "support_team",
        "coach_relevant",
        "share_safe_passport",
      ],
      link: {
        ...COACH.link!,
        role: "trainer",
        canReadScopes: [
          "support_team",
          "coach_relevant",
          "share_safe_passport",
        ],
        authorizedDomains: [],
      },
    };
    const open = projectSupportSignalsForCaller(unrestricted, records(), NOW);
    expect(open.openBarrierDomains).toContain("movement_quality");
  });

  it("lets a no-link relationship use the role ceiling and relationship grants", () => {
    const noLinkCoach = {
      relationshipType: "coach" as const,
      link: null,
      effectiveReadVisibilities: ["coach_relevant", "share_safe_passport"] as const,
    };
    const projected = projectSupportSignalsForCaller(noLinkCoach, records(), NOW);
    expect(projected.openBarrierDomains).toEqual(["movement_quality"]);
    expect(projected.openBarrierDomains).not.toContain("academic_life_stability");
  });

  it("proves the owner can read a private marker the coach cannot", () => {
    const privateFilm = records({
      filmEvidence: [{ visibility: "athlete_private" }],
      needsReviewEvidence: [{ visibility: "athlete_private" }],
    });
    const forAthlete = projectSupportSignalsForCaller(ATHLETE, privateFilm, NOW);
    expect(forAthlete.reasons.join(" ")).not.toContain("No film");
    expect(forAthlete.reasons).toContain(
      "At least one saved evidence item is marked needs review.",
    );

    const forCoach = projectSupportSignalsForCaller(COACH, privateFilm, NOW);
    expect(forCoach.reasons).toContain("No film available in your view");
    expect(forCoach.reasons.join(" ")).not.toContain("needs review");
  });

  it("renders the printable family summary from the projected set only", () => {
    const projected = projectSupportSignalsForCaller(COACH, records(), NOW);
    const summary = buildFamilySummary({
      athleteDisplayName: "Jordan Reed",
      isYouth: true,
      youthExplanation: "Under 18",
      members: [],
      openRequests: [],
      checkIns: [],
      openBarrierDomains: projected.openBarrierDomains,
      signalReasons: projected.reasons,
      now: NOW,
    });

    const serialized = JSON.stringify(summary);
    expect(serialized).not.toContain("Academic");
    expect(serialized).not.toContain("Recovery and availability");
    expect(summary.openBarrierDomains).toEqual(["Movement quality"]);
  });

  it("projects the board read and the write-path action response alike", () => {
    /*
     * Both boundaries are as public as rendered HTML, so neither may return
     * the unprojected system reasons.
     */
    const loadBoard = read("src/lib/support-team/load-board.ts");
    expect(loadBoard).toContain("projectSupportSignalsForCaller");
    expect(loadBoard).not.toContain("signalReasons: derived.reasons");
    expect(loadBoard).not.toContain("derived.signals.openBarrierDomains");

    const boardService = read("src/lib/support-team/board-service.ts");
    expect(boardService).toContain("projectSupportSignalsForCaller");
    expect(boardService).not.toContain("reasons: derived.reasons");
  });
});

describe("invitation acceptance carries the resolved athlete (R3)", () => {
  it("returns the invited athlete and selects it server-side", () => {
    const actions = read("src/app/actions/support-team-actions.ts");

    // The id the client needs, and the selection the gateway needs.
    expect(actions).toContain("athleteId: outcome.athleteId");
    expect(actions).toContain("selectInvitedAthlete(store, user.id, outcome.athleteId)");
    expect(actions).toContain("selection_failed");
  });

  it("never trusts a client-supplied athlete id when switching", () => {
    const select = read("src/app/actions/select-active-athlete.ts");
    // The relationship is re-resolved before the id is ever selected.
    expect(select).toContain("findActiveRelationship(user.id, athleteId)");
    expect(select.indexOf("findActiveRelationship")).toBeLessThan(
      select.indexOf("setActiveAthleteId"),
    );
    expect(select).toContain("DEMO_ATHLETE_ID");
  });

  it("resumes an acceptance that failed partway, for the same user only", () => {
    const invitations = read("src/lib/support-team/invitations.ts");

    // A token already claimed by this user is work to finish, not a dead end.
    expect(invitations).toContain(
      'resolved.invitation.acceptedUserId !== input.userId',
    );
    expect(invitations).toContain("const resuming =");
    // An already-active link belonging to this user counts as activated.
    expect(invitations).toContain("link.userId === input.userId");
    // The claim is only released on a genuinely fresh, failed attempt.
    expect(invitations).toContain("if (!resuming) {");
  });
});

describe("navigation matches authorized capability (R4)", () => {
  it("declares the guard resource for every registry destination", () => {
    for (const item of ATHLETE_TOOL_NAV) {
      expect(item.readResource !== undefined).toBe(true);
    }
  });

  it("pins the board destination to the real board read resource", () => {
    /*
     * The registry is client-safe and cannot import the server-only board
     * access module, so the literal is mirrored. This is the pin.
     */
    const supportTeam = ATHLETE_TOOL_NAV.find((item) => item.id === "support-team");
    expect(supportTeam?.readResource).toBe(SUPPORT_BOARD_READ_RESOURCE);
  });

  it("keeps each declared resource equal to what the page guard demands", () => {
    const guardFor: Record<string, string> = {
      home: "src/app/dashboard/page.tsx",
      "athlete-graph": "src/app/dashboard/athlete-graph/page.tsx",
      intelligence: "src/app/dashboard/intelligence/page.tsx",
      passport: "src/app/dashboard/passport/page.tsx",
      autopilot: "src/app/dashboard/autopilot/page.tsx",
    };

    for (const [id, file] of Object.entries(guardFor)) {
      const item = ATHLETE_TOOL_NAV.find((entry) => entry.id === id);
      const source = read(file);
      expect(source).toContain(`resource: "${item?.readResource}"`);
    }
  });

  it("leaves the Highlight Library open to any signed-in viewer", () => {
    const highlights = ATHLETE_TOOL_NAV.find((item) => item.id === "highlights");
    expect(highlights?.readResource).toBeNull();
  });
});

describe("Autopilot action readers are not callable entries (R5)", () => {
  it("reads open actions from a server-only module", () => {
    const reader = read("src/lib/autopilot/read-actions.ts");
    // Directive, not prose: only the first line makes a module callable.
    expect(reader.split("\n")[0]!.trim()).toBe('import "server-only";');
  });

  it("no longer exports data or readers from the use-server module", () => {
    const actions = read("src/app/actions/autopilot-actions.ts");
    expect(actions).toContain('"use server"');
    expect(actions).not.toContain("export async function getActionsForAthlete");
    expect(actions).not.toContain(
      "export async function getTodaysActionsForAthlete",
    );
  });

  it("ranks the queue by real urgency, not by enum declaration order", async () => {
    const { autopilotPriorityRank } = await import(
      "@/lib/autopilot/action-priority"
    );
    expect(autopilotPriorityRank("urgent")).toBeLessThan(
      autopilotPriorityRank("high"),
    );
    expect(autopilotPriorityRank("high")).toBeLessThan(
      autopilotPriorityRank("medium"),
    );
    expect(autopilotPriorityRank("medium")).toBeLessThan(
      autopilotPriorityRank("low"),
    );
  });
});
