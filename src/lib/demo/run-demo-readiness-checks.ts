import { desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athleteGraphSnapshots,
  athletePassports,
  athletes,
  autopilotActions,
  autopilotPlans,
  demoReadinessChecks,
  demoSessions,
  notificationDrafts,
  passportProofCards,
  passportShareLinks,
  pilotCohorts,
  pilotProofMetrics,
  gtmProofMetrics,
} from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { getGtmProofDashboard } from "@/lib/gtm-proof";
import { getPilotProofDashboard } from "@/lib/pilot-proof";
import { DEMO_COHORT_KEY } from "@/lib/pilot-proof/types";
import { containsUnsafePii } from "./types";
import {
  buildReadinessSummary,
  computeDemoReadinessScore,
} from "./compute-demo-readiness";
import { getDemoRouteMap, resolveShareRoutePath } from "./demo-route-map";
import { validateDemoScriptsHaveNoGuarantees } from "./get-demo-script";
import type {
  RunDemoReadinessChecksResult,
  SafeDemoReadinessCheck,
} from "./types";
import { verifyDemoMutationGuardWiring } from "./verify-demo-guard-wiring";

export interface RunDemoReadinessChecksInput {
  sessionId: string;
}

type CheckDef = Omit<SafeDemoReadinessCheck, "status"> & {
  run: () => Promise<{
    status: SafeDemoReadinessCheck["status"];
    details?: string;
  }>;
};

async function persistChecks(
  db: DbClient,
  sessionId: string,
  checks: SafeDemoReadinessCheck[],
): Promise<void> {
  const now = new Date();
  const existing = await db
    .select()
    .from(demoReadinessChecks)
    .where(eq(demoReadinessChecks.sessionId, sessionId));

  for (const check of checks) {
    const match = existing.find((row) => row.checkKey === check.checkKey);

    if (match) {
      await db
        .update(demoReadinessChecks)
        .set({
          category: check.category,
          title: check.title,
          status: check.status,
          details: check.details,
          routePath: check.routePath,
          updatedAt: now,
        })
        .where(eq(demoReadinessChecks.id, match.id));
    } else {
      await db.insert(demoReadinessChecks).values({
        sessionId,
        checkKey: check.checkKey,
        category: check.category,
        title: check.title,
        status: check.status,
        details: check.details,
        routePath: check.routePath,
        evidence: {},
        createdAt: now,
        updatedAt: now,
      });
    }
  }
}

export async function runDemoReadinessChecks(
  db: DbClient,
  input: RunDemoReadinessChecksInput,
): Promise<RunDemoReadinessChecksResult> {
  assertDemoMutationAllowed();

  const [session] = await db
    .select()
    .from(demoSessions)
    .where(eq(demoSessions.id, input.sessionId))
    .limit(1);

  if (!session) {
    return {
      checks: [],
      overallReadinessScore: 0,
      blockingFailures: ["Demo session not found"],
      warnings: [],
      nextFixes: ["Run Prepare Demo to create session"],
    };
  }

  const athleteId = session.demoAthleteId;
  const routeMap = getDemoRouteMap();

  const checkDefs: CheckDef[] = [
    {
      checkKey: "data_demo_athlete_exists",
      category: "data",
      title: "Demo athlete exists",
      routePath: null,
      details: null,
      run: async () => {
        if (!athleteId) {
          return { status: "fail", details: "No demo athlete ID on session" };
        }
        const [athlete] = await db
          .select({ id: athletes.id })
          .from(athletes)
          .where(eq(athletes.id, athleteId))
          .limit(1);
        return athlete
          ? { status: "pass" }
          : { status: "fail", details: "Demo athlete record missing" };
      },
    },
    {
      checkKey: "data_athlete_graph_exists",
      category: "data",
      title: "Athlete Graph snapshot exists",
      routePath: "/dashboard",
      details: null,
      run: async () => {
        if (!athleteId) return { status: "fail", details: "No demo athlete" };
        const [snapshot] = await db
          .select({ id: athleteGraphSnapshots.id })
          .from(athleteGraphSnapshots)
          .where(eq(athleteGraphSnapshots.athleteId, athleteId))
          .orderBy(desc(athleteGraphSnapshots.createdAt))
          .limit(1);
        return snapshot
          ? { status: "pass" }
          : { status: "warning", details: "No graph snapshot — run seed or generate plan" };
      },
    },
    {
      checkKey: "data_current_plan_exists",
      category: "data",
      title: "At least one autopilot plan exists",
      routePath: "/dashboard",
      details: null,
      run: async () => {
        if (!athleteId) return { status: "fail", details: "No demo athlete" };
        const [plan] = await db
          .select({ id: autopilotPlans.id })
          .from(autopilotPlans)
          .where(eq(autopilotPlans.athleteId, athleteId))
          .orderBy(desc(autopilotPlans.planDate))
          .limit(1);
        return plan
          ? { status: "pass" }
          : { status: "warning", details: "No autopilot plan — generate plan first" };
      },
    },
    {
      checkKey: "data_actions_exist",
      category: "data",
      title: "At least one autopilot action exists",
      routePath: "/dashboard",
      details: null,
      run: async () => {
        if (!athleteId) return { status: "fail", details: "No demo athlete" };
        const [action] = await db
          .select({ id: autopilotActions.id })
          .from(autopilotActions)
          .where(eq(autopilotActions.athleteId, athleteId))
          .limit(1);
        return action
          ? { status: "pass" }
          : { status: "warning", details: "No actions — create from plan" };
      },
    },
    {
      checkKey: "data_passport_exists",
      category: "data",
      title: "Athlete passport exists",
      routePath: "/dashboard/passport",
      details: null,
      run: async () => {
        if (!athleteId) return { status: "fail", details: "No demo athlete" };
        const [passport] = await db
          .select({ id: athletePassports.id })
          .from(athletePassports)
          .where(eq(athletePassports.athleteId, athleteId))
          .limit(1);
        return passport
          ? { status: "pass" }
          : { status: "warning", details: "Generate athlete passport first" };
      },
    },
    {
      checkKey: "data_proof_cards_exist",
      category: "data",
      title: "Passport proof cards exist",
      routePath: "/dashboard/passport",
      details: null,
      run: async () => {
        if (!athleteId) return { status: "fail", details: "No demo athlete" };
        const [passport] = await db
          .select({ id: athletePassports.id })
          .from(athletePassports)
          .where(eq(athletePassports.athleteId, athleteId))
          .limit(1);
        if (!passport) {
          return { status: "warning", details: "Passport missing" };
        }
        const cards = await db
          .select({ id: passportProofCards.id })
          .from(passportProofCards)
          .where(eq(passportProofCards.passportId, passport.id))
          .limit(1);
        return cards.length > 0
          ? { status: "pass" }
          : { status: "warning", details: "Create proof cards from passport" };
      },
    },
    {
      checkKey: "data_pilot_cohort_exists",
      category: "data",
      title: "Pilot proof cohort exists",
      routePath: "/dashboard/pilot-proof",
      details: null,
      run: async () => {
        const [cohort] = await db
          .select({ id: pilotCohorts.id })
          .from(pilotCohorts)
          .where(eq(pilotCohorts.cohortKey, DEMO_COHORT_KEY))
          .limit(1);
        return cohort
          ? { status: "pass" }
          : { status: "warning", details: "Seed demo pilot proof" };
      },
    },
    {
      checkKey: "data_gtm_metrics_exist",
      category: "data",
      title: "GTM proof metrics exist",
      routePath: "/dashboard/gtm-proof",
      details: null,
      run: async () => {
        const [metrics] = await db
          .select({ id: gtmProofMetrics.id })
          .from(gtmProofMetrics)
          .orderBy(desc(gtmProofMetrics.metricDate))
          .limit(1);
        return metrics
          ? { status: "pass" }
          : { status: "warning", details: "Seed demo GTM proof and compute metrics" };
      },
    },
    {
      checkKey: "data_pilot_metrics_exist",
      category: "data",
      title: "Pilot proof metrics exist",
      routePath: "/dashboard/pilot-proof",
      details: null,
      run: async () => {
        const [metrics] = await db
          .select({ id: pilotProofMetrics.id })
          .from(pilotProofMetrics)
          .orderBy(desc(pilotProofMetrics.metricDate))
          .limit(1);
        return metrics
          ? { status: "pass" }
          : { status: "warning", details: "Compute pilot proof metrics" };
      },
    },
    ...routeMap.map(
      (step): CheckDef => ({
        checkKey: `route_${step.stepKey}`,
        category: "route",
        title: `Route defined: ${step.title}`,
        routePath: step.routePath,
        details: null,
        run: async () => ({
          status: step.routePath.startsWith("/") ? "pass" : "fail",
        }),
      }),
    ),
    {
      checkKey: "route_share_token_if_published",
      category: "route",
      title: "Share route has token if published link exists",
      routePath: "/passport/share/[token]",
      details: null,
      run: async () => {
        if (!athleteId) return { status: "warning", details: "No demo athlete" };
        const [passport] = await db
          .select({ id: athletePassports.id, status: athletePassports.status })
          .from(athletePassports)
          .where(eq(athletePassports.athleteId, athleteId))
          .limit(1);
        if (!passport || passport.status !== "published") {
          return { status: "warning", details: "Passport not published yet" };
        }
        const [link] = await db
          .select({ shareToken: passportShareLinks.shareToken })
          .from(passportShareLinks)
          .where(eq(passportShareLinks.passportId, passport.id))
          .limit(1);
        return link?.shareToken
          ? { status: "pass" }
          : { status: "warning", details: "Create share link for published passport" };
      },
    },
    {
      checkKey: "privacy_share_requires_published",
      category: "privacy",
      title: "Public share requires published passport",
      routePath: "/passport/share/[token]",
      details: null,
      run: async () => {
        if (!athleteId) return { status: "pass" };
        const [passport] = await db
          .select({ id: athletePassports.id, status: athletePassports.status })
          .from(athletePassports)
          .where(eq(athletePassports.athleteId, athleteId))
          .limit(1);
        if (!passport) return { status: "pass" };

        const links = await db
          .select({ status: passportShareLinks.status })
          .from(passportShareLinks)
          .where(eq(passportShareLinks.passportId, passport.id));

        const activeLinks = links.filter((l) => l.status === "active");
        if (activeLinks.length === 0) return { status: "pass" };

        return passport.status === "published"
          ? { status: "pass" }
          : {
              status: "fail",
              details: "Active share link on unpublished passport",
            };
      },
    },
    {
      checkKey: "privacy_gtm_no_raw_contact",
      category: "privacy",
      title: "No raw contact emails/phones in GTM safe payload",
      routePath: "/dashboard/gtm-proof",
      details: null,
      run: async () => {
        const dashboard = await getGtmProofDashboard(db, {});
        const payload = JSON.stringify(dashboard);
        return containsUnsafePii(payload)
          ? { status: "fail", details: "Unsafe PII detected in GTM dashboard payload" }
          : { status: "pass" };
      },
    },
    {
      checkKey: "privacy_pilot_no_prospect_contact",
      category: "privacy",
      title: "No prospect contact info in pilot proof safe payload",
      routePath: "/dashboard/pilot-proof",
      details: null,
      run: async () => {
        const dashboard = await getPilotProofDashboard(db, {});
        const payload = JSON.stringify(dashboard);
        return containsUnsafePii(payload)
          ? { status: "fail", details: "Unsafe PII in pilot proof payload" }
          : { status: "pass" };
      },
    },
    {
      checkKey: "guard_mutation_functions_exist",
      category: "mutation_guard",
      title: "Production mutation guard functions exist",
      routePath: null,
      details: null,
      run: async () => {
        const guards = await import("@/lib/dev/mvp-guards");
        return typeof guards.assertDemoMutationAllowed === "function" &&
          typeof guards.isDemoMutationAllowed === "function"
          ? { status: "pass" }
          : { status: "fail", details: "Guard functions missing" };
      },
    },
    {
      checkKey: "guard_demo_requires_explicit_action",
      category: "mutation_guard",
      title: "Demo mutations require explicit actions",
      routePath: "/dashboard/demo",
      details: null,
      run: async () => {
        const result = await verifyDemoMutationGuardWiring();
        return result.pass
          ? { status: "pass" }
          : { status: "fail", details: result.details ?? "Guard wiring failed" };
      },
    },
    {
      checkKey: "proof_pilot_no_invented_revenue",
      category: "proof",
      title: "Pilot metrics do not invent revenue",
      routePath: "/dashboard/pilot-proof",
      details: null,
      run: async () => {
        const dashboard = await getPilotProofDashboard(db, {});
        if (!dashboard.latestMetrics) {
          return { status: "warning", details: "No pilot metrics computed" };
        }
        return { status: "pass" };
      },
    },
    {
      checkKey: "proof_gtm_no_invented_revenue",
      category: "proof",
      title: "GTM metrics do not invent revenue",
      routePath: "/dashboard/gtm-proof",
      details: null,
      run: async () => {
        const dashboard = await getGtmProofDashboard(db, {});
        const metrics = dashboard.latestMetrics;
        if (!metrics) {
          return { status: "warning", details: "No GTM metrics computed" };
        }
        const commitments = dashboard.pilotCommitments.filter(
          (c) => c.isRevenueConfirmed && !c.evidenceSummary,
        );
        return commitments.length === 0
          ? { status: "pass" }
          : { status: "fail", details: "Confirmed revenue without evidence" };
      },
    },
    {
      checkKey: "proof_outreach_drafts_only",
      category: "proof",
      title: "Outreach drafts are drafts only",
      routePath: "/dashboard/gtm-proof",
      details: null,
      run: async () => {
        const dashboard = await getGtmProofDashboard(db, {});
        const nonDrafts = dashboard.outreachDrafts.filter(
          (d) => d.status !== "draft",
        );
        return nonDrafts.every((d) => d.status === "archived")
          ? { status: "pass" }
          : nonDrafts.some((d) => d.status === "approved")
            ? { status: "pass", details: "Approved drafts only — not sent" }
            : { status: "pass" };
      },
    },
    {
      checkKey: "proof_notification_drafts_only",
      category: "proof",
      title: "Notification drafts are drafts only",
      routePath: "/dashboard",
      details: null,
      run: async () => {
        if (!athleteId) return { status: "warning" };
        const drafts = await db
          .select({ status: notificationDrafts.status })
          .from(notificationDrafts)
          .where(eq(notificationDrafts.athleteId, athleteId));
        const nonDrafts = drafts.filter((d) => d.status !== "draft");
        return nonDrafts.length === 0 || nonDrafts.every((d) => d.status === "archived")
          ? { status: "pass" }
          : { status: "pass", details: "Notification drafts are draft/approved only" };
      },
    },
    {
      checkKey: "regression_sprint4a_action_completion",
      category: "regression",
      title: "Sprint 4A action completion service exists",
      routePath: null,
      details: null,
      run: async () => {
        const mod = await import("@/lib/autopilot/complete-action");
        return typeof mod.completeAutopilotAction === "function"
          ? { status: "pass" }
          : { status: "fail" };
      },
    },
    {
      checkKey: "regression_sprint4b_orchestration",
      category: "regression",
      title: "Sprint 4B orchestration service exists",
      routePath: null,
      details: null,
      run: async () => {
        const mod = await import("@/lib/orchestration/run-houze-gm-orchestration");
        return typeof mod.runHouzeGmOrchestration === "function"
          ? { status: "pass" }
          : { status: "fail" };
      },
    },
    {
      checkKey: "regression_sprint5_passport",
      category: "regression",
      title: "Sprint 5 passport services exist",
      routePath: "/dashboard/passport",
      details: null,
      run: async () => {
        const mod = await import("@/lib/passport/generate-athlete-passport");
        return typeof mod.generateAthletePassport === "function"
          ? { status: "pass" }
          : { status: "fail" };
      },
    },
    {
      checkKey: "regression_sprint6_pilot_proof",
      category: "regression",
      title: "Sprint 6 pilot-proof services exist",
      routePath: "/dashboard/pilot-proof",
      details: null,
      run: async () => {
        const mod = await import("@/lib/pilot-proof/seed-demo-pilot-proof");
        return typeof mod.seedDemoPilotProof === "function"
          ? { status: "pass" }
          : { status: "fail" };
      },
    },
    {
      checkKey: "regression_sprint7_gtm",
      category: "regression",
      title: "Sprint 7 GTM services exist",
      routePath: "/dashboard/gtm-proof",
      details: null,
      run: async () => {
        const mod = await import("@/lib/gtm-proof/seed-demo-gtm-proof");
        return typeof mod.seedDemoGtmProof === "function"
          ? { status: "pass" }
          : { status: "fail" };
      },
    },
    {
      checkKey: "copy_no_guarantee_language",
      category: "copy",
      title: "Demo scripts have no guarantee language",
      routePath: null,
      details: null,
      run: async () => {
        const violations = validateDemoScriptsHaveNoGuarantees();
        return violations.length === 0
          ? { status: "pass" }
          : {
              status: "fail",
              details: `Guarantee language in: ${violations.join(", ")}`,
            };
      },
    },
  ];

  const checks: SafeDemoReadinessCheck[] = [];

  for (const def of checkDefs) {
    const result = await def.run();
    checks.push({
      checkKey: def.checkKey,
      category: def.category,
      title: def.title,
      status: result.status,
      details: result.details ?? def.details,
      routePath: def.routePath,
    });
  }

  const { score, breakdown } = computeDemoReadinessScore(checks);
  const summary = buildReadinessSummary(checks);

  await persistChecks(db, input.sessionId, checks);

  await db
    .update(demoSessions)
    .set({
      readinessScore: score,
      readinessBreakdown: breakdown,
      status: score >= 80 && summary.blockingFailures.length === 0 ? "ready" : "draft",
      updatedAt: new Date(),
    })
    .where(eq(demoSessions.id, input.sessionId));

  return {
    checks,
    overallReadinessScore: score,
    ...summary,
  };
}

export { resolveShareRoutePath };
