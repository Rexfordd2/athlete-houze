import type { DbClient } from "@/db/client";
import { getGtmProofDashboard } from "@/lib/gtm-proof/get-gtm-proof-dashboard";
import { getPilotProofDashboard } from "@/lib/pilot-proof/get-pilot-proof-dashboard";
import { PUBLIC_SAFE_CLOSING_LINE } from "./deck-slides";
import type { InvestorProofSummaryDeck } from "./types";

export interface GetInvestorProofSummaryInput {
  db?: DbClient;
}

function buildEvidenceFromData(
  pilot: Awaited<ReturnType<typeof getPilotProofDashboard>> | null,
  gtm: Awaited<ReturnType<typeof getGtmProofDashboard>> | null,
): Pick<InvestorProofSummaryDeck, "currentProof" | "notYetProven" | "nextMilestones"> {
  const currentProof: string[] = [];
  const notYetProven: string[] = [];
  const nextMilestones: string[] = [];

  if (pilot?.cohort) {
    const funnel = pilot.conversionFunnel;
    currentProof.push(
      `Pilot cohort "${pilot.cohort.name}" with ${pilot.counts.enrolledAthletes} enrolled athletes`,
    );
    if (funnel.registered > 0) {
      currentProof.push(`${funnel.registered} assessment event registrations (evidenced)`);
    }
    if (funnel.passportPublished > 0) {
      currentProof.push(`${funnel.passportPublished} passports linked to founding packages`);
    }
    if (funnel.sponsorReady > 0) {
      currentProof.push(`${funnel.sponsorReady} sponsor-readiness records approved or share-ready`);
    }
    if (funnel.registered === 0) {
      notYetProven.push("Assessment event registration funnel");
      nextMilestones.push("Register athletes for the first assessment event");
    }
    if (funnel.passportPublished === 0) {
      notYetProven.push("Published passports in pilot wedge");
      nextMilestones.push("Publish at least one athlete passport from pilot cohort");
    }
  } else {
    notYetProven.push("Pilot cohort proof layer");
    nextMilestones.push("Initialize founding athlete pilot cohort");
  }

  if (gtm) {
    const completedInterviews = gtm.discoveryInterviews.filter(
      (i) => i.status === "completed",
    ).length;
    if (completedInterviews > 0) {
      currentProof.push(`${completedInterviews} customer discovery interviews completed`);
    } else {
      notYetProven.push("Customer discovery interviews");
      nextMilestones.push("Complete 3+ founder-led discovery interviews");
    }

    const qualified = gtm.latestMetrics?.qualifiedContactsCount ?? 0;
    if (qualified > 0) {
      currentProof.push(`${qualified} qualified GTM contacts tracked`);
    } else if (gtm.contactSummary.length > 0) {
      notYetProven.push("Qualified contact pipeline");
      nextMilestones.push("Qualify at least 2 interested contacts");
    }

    const reservations = gtm.latestMetrics?.foundingReservationsCount ?? 0;
    if (reservations > 0) {
      currentProof.push(`${reservations} founding athlete reservations logged`);
    }

    const revenue = gtm.latestMetrics?.confirmedRevenueCents ?? 0;
    if (revenue > 0) {
      currentProof.push(
        `Confirmed revenue evidenced: $${(revenue / 100).toFixed(2)} (manually recorded)`,
      );
    } else {
      notYetProven.push("Confirmed revenue at scale");
    }
  } else {
    notYetProven.push("GTM proof pipeline");
    nextMilestones.push("Seed GTM contacts and discovery interview records");
  }

  notYetProven.push(
    "Agent coverage at every work surface",
    "Live distribution integrations",
    "Recruiting fit models validated with coaches",
    "Network effects from Athlete Graph density",
  );

  nextMilestones.push(
    "Prove Growth Sprint across a second cohort",
    "Document sponsor-readiness to campaign-readiness handoff",
    PUBLIC_SAFE_CLOSING_LINE.split(". ").slice(-2).join(". "),
  );

  return { currentProof, notYetProven, nextMilestones };
}

export async function getInvestorProofSummary(
  input: GetInvestorProofSummaryInput = {},
): Promise<InvestorProofSummaryDeck> {
  let pilot: Awaited<ReturnType<typeof getPilotProofDashboard>> | null = null;
  let gtm: Awaited<ReturnType<typeof getGtmProofDashboard>> | null = null;

  if (input.db) {
    try {
      pilot = await getPilotProofDashboard(input.db, {});
    } catch {
      pilot = null;
    }
    try {
      gtm = await getGtmProofDashboard(input.db, {});
    } catch {
      gtm = null;
    }
  }

  const evidence = buildEvidenceFromData(pilot, gtm);

  return {
    deckThesis:
      "Athlete Houze is the AI Growth Staff for the Modern Athlete — the athlete focuses on training while Athlete Houze runs the growth engine around them.",
    problem:
      "Athletes train hard but remain invisible. Scattered highlights, static profiles, and disconnected tools do not create momentum families or evaluators can trust.",
    familyPain:
      "Families do not need another static profile. They need momentum — organized proof, clear next steps, and opportunity-readiness signals they can understand.",
    growthEngineSolution:
      "Athlete Houze operates the growth engine: assessment → passport → proof → pilot → GTM. The athlete trains; the system organizes visibility, documentation, and readiness.",
    agentSystem:
      "Wherever work exists — training, content, recruiting documentation, sponsor readiness, alumni outreach — Athlete Houze adds an agent with human review gates.",
    trainingIntelligence:
      "Athletes know what to train, how to train it, and why it matters through today's missions, autopilot plans, and assessment-backed development views.",
    recruitingFit:
      "Recruiting intelligence is based on fit documentation — school-fit cards, proof cards, and share-safe passports — not hope or offer guarantees.",
    contentDistribution:
      "The athlete trains; Athlete Houze turns work into content drafts and proof. Posting alone is not enough — distribution requires orchestrated outreach (draft-only in demo).",
    nilRosterConversion:
      "Social attention flows into structured opportunity profiles. NILRoster converts visibility into documented readiness — not deal guarantees.",
    sponsorReliability:
      "Sponsors need proof, fit, documentation, and trust signals. Sponsor-readiness records and campaign-readiness summaries replace access-only pitch decks.",
    alumniGrowthChannel:
      "Alumni become growth partners through impact unlock workflows — not just donation sources without attribution.",
    stakeholderMomentum:
      "Athlete, parent, coach, sponsor, alumni, and school/operator stakeholders share one system and shared momentum — not disconnected dashboards.",
    monetizationPath:
      "Monetize the growth engine through assessments, founding athlete packages, pilot cohorts, sponsor-readiness services, and partner pipeline — evidenced only when recorded.",
    wedgeStrategy:
      "Start narrow: prove the Growth Sprint with founding athletes. Expand the ecosystem school by school and stakeholder by stakeholder.",
    safetyTrust:
      "We operate around minors, money, schools, sponsors, and claims. Momentum, not magic — no outcome guarantees.",
    athleteGraphMoat:
      "The moat is the Athlete Graph — connected training signals, proof, momentum scores, and stakeholder context that compounds over time.",
    ...evidence,
  };
}

export function getInvestorProofSummaryStatic(): InvestorProofSummaryDeck {
  return {
    deckThesis:
      "Athlete Houze is the AI Growth Staff for the Modern Athlete — the athlete focuses on training while Athlete Houze runs the growth engine around them.",
    problem:
      "Athletes train hard but remain invisible. Scattered highlights, static profiles, and disconnected tools do not create momentum families or evaluators can trust.",
    familyPain:
      "Families do not need another static profile. They need momentum — organized proof, clear next steps, and opportunity-readiness signals they can understand.",
    growthEngineSolution:
      "Athlete Houze operates the growth engine: assessment → passport → proof → pilot → GTM. The athlete trains; the system organizes visibility, documentation, and readiness.",
    agentSystem:
      "Wherever work exists — training, content, recruiting documentation, sponsor readiness, alumni outreach — Athlete Houze adds an agent with human review gates.",
    trainingIntelligence:
      "Athletes know what to train, how to train it, and why it matters through today's missions, autopilot plans, and assessment-backed development views.",
    recruitingFit:
      "Recruiting intelligence is based on fit documentation — school-fit cards, proof cards, and share-safe passports — not hope or offer guarantees.",
    contentDistribution:
      "The athlete trains; Athlete Houze turns work into content drafts and proof. Posting alone is not enough — distribution requires orchestrated outreach (draft-only in demo).",
    nilRosterConversion:
      "Social attention flows into structured opportunity profiles. NILRoster converts visibility into documented readiness — not deal guarantees.",
    sponsorReliability:
      "Sponsors need proof, fit, documentation, and trust signals. Sponsor-readiness records and campaign-readiness summaries replace access-only pitch decks.",
    alumniGrowthChannel:
      "Alumni become growth partners through impact unlock workflows — not just donation sources without attribution.",
    stakeholderMomentum:
      "Athlete, parent, coach, sponsor, alumni, and school/operator stakeholders share one system and shared momentum — not disconnected dashboards.",
    monetizationPath:
      "Monetize the growth engine through assessments, founding athlete packages, pilot cohorts, sponsor-readiness services, and partner pipeline — evidenced only when recorded.",
    wedgeStrategy:
      "Start narrow: prove the Growth Sprint with founding athletes. Expand the ecosystem school by school and stakeholder by stakeholder.",
    safetyTrust:
      "We operate around minors, money, schools, sponsors, and claims. Momentum, not magic — no outcome guarantees.",
    athleteGraphMoat:
      "The moat is the Athlete Graph — connected training signals, proof, momentum scores, and stakeholder context that compounds over time.",
    currentProof: [
      "Command center with AI Growth Staff orchestration (built)",
      "Athlete Passport with momentum proof cards and share links (built)",
      "Pilot proof dashboard with founding athlete wedge (built)",
      "GTM proof dashboard with discovery and pipeline tracking (built)",
    ],
    notYetProven: [
      "Repeatable revenue at scale beyond pilot cohort",
      "Live distribution integrations",
      "Recruiting fit models validated with coaches",
      "Network effects from Athlete Graph density",
    ],
    nextMilestones: [
      "Complete founding athlete Growth Sprint with evidenced funnel metrics",
      "Publish share-safe passports from pilot cohort",
      "Log qualified GTM contacts and discovery interviews",
      PUBLIC_SAFE_CLOSING_LINE,
    ],
  };
}
