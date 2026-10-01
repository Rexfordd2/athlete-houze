import type { DbClient } from "@/db/client";
import { getGtmProofDashboard } from "@/lib/gtm-proof/get-gtm-proof-dashboard";
import { getPilotProofDashboard } from "@/lib/pilot-proof/get-pilot-proof-dashboard";
import {
  computeSourceAwareGtmFinancialEvidence,
  getDemoGtmContactIds,
  isDemoGtmProofData,
  isDemoPilotProofData,
} from "./detect-demo-proof-data";
import { PUBLIC_SAFE_CLOSING_LINE } from "./deck-slides";
import type { InvestorProofSummaryDeck } from "./types";

export interface GetInvestorProofSummaryInput {
  db?: DbClient;
}

type EvidenceFields = Pick<
  InvestorProofSummaryDeck,
  "currentProof" | "notYetProven" | "nextMilestones" | "demoWalkthroughData"
>;

function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function appendSourceAwareGtmFinancialEvidence(
  gtm: NonNullable<
    Awaited<ReturnType<typeof getGtmProofDashboard>>
  >,
  demoContactIds: Set<string>,
  buckets: {
    currentProof: string[];
    demoWalkthroughData: string[];
  },
): void {
  const financial = computeSourceAwareGtmFinancialEvidence(gtm, demoContactIds);

  if (financial.real.foundingReservationsCount > 0) {
    buckets.currentProof.push(
      `${financial.real.foundingReservationsCount} founding athlete reservations logged`,
    );
  }

  if (financial.demo.foundingReservationsCount > 0) {
    buckets.demoWalkthroughData.push(
      `${financial.demo.foundingReservationsCount} demo-seeded founding athlete reservations (walkthrough only)`,
    );
  }

  if (financial.unattributed.foundingReservationsCount > 0) {
    buckets.demoWalkthroughData.push(
      `${financial.unattributed.foundingReservationsCount} founding athlete reservations in aggregate metrics cannot be attributed to real/manual records (demo walkthrough data / not real traction)`,
    );
  }

  if (financial.real.confirmedRevenueCents > 0) {
    buckets.currentProof.push(
      `Confirmed revenue evidenced: ${formatUsd(financial.real.confirmedRevenueCents)} (manually recorded)`,
    );
  }

  if (financial.demo.confirmedRevenueCents > 0) {
    buckets.demoWalkthroughData.push(
      `Demo walkthrough revenue figure present (${formatUsd(financial.demo.confirmedRevenueCents)} — not confirmed traction)`,
    );
  }

  if (financial.unattributed.confirmedRevenueCents > 0) {
    buckets.demoWalkthroughData.push(
      `${formatUsd(financial.unattributed.confirmedRevenueCents)} confirmed revenue in aggregate metrics cannot be attributed to real/manual records (demo walkthrough data / not real traction)`,
    );
  }

  if (financial.demo.pipelineValueCents > 0) {
    buckets.demoWalkthroughData.push(
      `${formatUsd(financial.demo.pipelineValueCents)} demo walkthrough pipeline value (not real traction)`,
    );
  }

  if (financial.unattributed.pipelineValueCents > 0) {
    buckets.demoWalkthroughData.push(
      `${formatUsd(financial.unattributed.pipelineValueCents)} pipeline value in aggregate metrics cannot be attributed to real/manual records (demo walkthrough data / not real traction)`,
    );
  }
}

export function buildEvidenceFromData(
  pilot: Awaited<ReturnType<typeof getPilotProofDashboard>> | null,
  gtm: Awaited<ReturnType<typeof getGtmProofDashboard>> | null,
): EvidenceFields {
  const currentProof: string[] = [];
  const notYetProven: string[] = [];
  const nextMilestones: string[] = [];
  const demoWalkthroughData: string[] = [];

  if (pilot?.cohort) {
    const funnel = pilot.conversionFunnel;
    const pilotIsDemo = isDemoPilotProofData(pilot);

    if (pilotIsDemo) {
      demoWalkthroughData.push(
        `Demo walkthrough pilot cohort (${pilot.counts.enrolledAthletes} enrolled athletes in demo seed data)`,
      );
      if (funnel.registered > 0) {
        demoWalkthroughData.push(
          `${funnel.registered} demo-seeded assessment event registrations (walkthrough only)`,
        );
      }
      if (funnel.passportPublished > 0) {
        demoWalkthroughData.push(
          `${funnel.passportPublished} demo-seeded passport links in walkthrough data`,
        );
      }
      if (funnel.sponsorReady > 0) {
        demoWalkthroughData.push(
          `${funnel.sponsorReady} demo-seeded sponsor-readiness records in walkthrough data`,
        );
      }
      notYetProven.push(
        "Real founding athlete pilot cohort traction (demo-seeded walkthrough data is present)",
      );
      nextMilestones.push("Initialize a non-demo pilot cohort with manually recorded proof");
    } else {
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
        currentProof.push(
          `${funnel.sponsorReady} sponsor-readiness records approved or share-ready`,
        );
      }
      if (funnel.registered === 0) {
        notYetProven.push("Assessment event registration funnel");
        nextMilestones.push("Register athletes for the first assessment event");
      }
      if (funnel.passportPublished === 0) {
        notYetProven.push("Published passports in pilot wedge");
        nextMilestones.push("Publish at least one athlete passport from pilot cohort");
      }
    }
  } else {
    notYetProven.push("Pilot cohort proof layer");
    nextMilestones.push("Initialize founding athlete pilot cohort");
  }

  if (gtm) {
    const gtmIsDemo = isDemoGtmProofData(gtm);
    const demoContactIds = getDemoGtmContactIds(gtm);
    const realContacts = (gtm.contacts ?? []).filter(
      (contact) => !demoContactIds.has(contact.id),
    );
    const realCompletedInterviews = gtm.discoveryInterviews.filter(
      (interview) =>
        interview.status === "completed" &&
        interview.contactId !== null &&
        !demoContactIds.has(interview.contactId),
    ).length;
    const demoCompletedInterviews = gtm.discoveryInterviews.filter(
      (interview) =>
        interview.status === "completed" &&
        interview.contactId !== null &&
        demoContactIds.has(interview.contactId),
    ).length;

    if (gtmIsDemo) {
      if (demoCompletedInterviews > 0) {
        demoWalkthroughData.push(
          `${demoCompletedInterviews} demo-seeded customer discovery interviews (walkthrough only)`,
        );
      }
      const demoQualified = (gtm.contacts ?? []).filter(
        (contact) =>
          demoContactIds.has(contact.id) &&
          ["qualified", "converted"].includes(contact.status),
      ).length;
      if (demoQualified > 0) {
        demoWalkthroughData.push(
          `${demoQualified} demo-seeded qualified contacts in walkthrough data`,
        );
      }
      appendSourceAwareGtmFinancialEvidence(gtm, demoContactIds, {
        currentProof,
        demoWalkthroughData,
      });
      notYetProven.push(
        "Demo-seeded GTM walkthrough data is present; real customer discovery traction is not yet proven",
      );
      nextMilestones.push("Complete founder-led discovery interviews with non-demo contacts");
    } else {
      if (realCompletedInterviews > 0) {
        currentProof.push(`${realCompletedInterviews} customer discovery interviews completed`);
      }
      if (demoCompletedInterviews > 0) {
        demoWalkthroughData.push(
          `${demoCompletedInterviews} demo-seeded discovery interviews excluded from traction proof`,
        );
      }
      if (realCompletedInterviews === 0) {
        notYetProven.push("Customer discovery interviews with real contacts");
        nextMilestones.push("Complete 3+ founder-led discovery interviews");
      }

      const realQualified = realContacts.filter((contact) =>
        ["qualified", "converted"].includes(contact.status),
      ).length;
      if (realQualified > 0) {
        currentProof.push(`${realQualified} qualified GTM contacts tracked`);
      } else if (gtm.contactSummary.length > 0) {
        notYetProven.push("Qualified contact pipeline");
        nextMilestones.push("Qualify at least 2 interested contacts");
      }

      appendSourceAwareGtmFinancialEvidence(gtm, demoContactIds, {
        currentProof,
        demoWalkthroughData,
      });

      const financial = computeSourceAwareGtmFinancialEvidence(gtm, demoContactIds);
      if (
        financial.real.confirmedRevenueCents === 0 &&
        financial.unattributed.confirmedRevenueCents === 0 &&
        realContacts.length > 0
      ) {
        notYetProven.push("Confirmed revenue at scale");
      }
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

  return {
    currentProof,
    notYetProven,
    nextMilestones,
    demoWalkthroughData:
      demoWalkthroughData.length > 0 ? demoWalkthroughData : undefined,
  };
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
