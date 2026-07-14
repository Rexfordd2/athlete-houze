import type { DemoAudience } from "./types";
import { getAudiencePitch } from "./demo-route-map";
import { getDemoScript } from "./get-demo-script";
import type { SafeDemoWalkthroughStep } from "./types";

export type WalkthroughFlow = "8min" | "15min";

export const WALKTHROUGH_AUDIENCES: {
  id: DemoAudience;
  label: string;
}[] = [
  { id: "parent", label: "Parent" },
  { id: "coach", label: "Coach" },
  { id: "school", label: "School / Club / Facility" },
  { id: "sponsor", label: "Sponsor" },
  { id: "investor", label: "Investor" },
  { id: "general", label: "General founder" },
];

export interface StaticWalkthroughRoute {
  stepKey: string;
  stepOrder: number;
  title: string;
  routePath: string;
  operatorNotes: string;
  sayThis: string;
  flows: WalkthroughFlow[];
  requiresDb: boolean;
  durationMin: number;
}

export const STATIC_WALKTHROUGH_ROUTES: StaticWalkthroughRoute[] = [
  {
    stepKey: "demo-hub",
    stepOrder: 1,
    title: "Founder Demo Hub",
    routePath: "/demo",
    operatorNotes:
      "Open with thesis headline, trust line, and system map. Label all seeded data as walkthrough-only.",
    sayThis:
      "Athlete Houze is the AI Growth Staff for the Modern Athlete. The athlete trains; we run the growth engine.",
    flows: ["8min", "15min"],
    requiresDb: false,
    durationMin: 2,
  },
  {
    stepKey: "command-center",
    stepOrder: 2,
    title: "Command Center",
    routePath: "/dashboard",
    operatorNotes:
      "Show momentum gauges, today's missions, and AI Growth Staff orchestration. Scroll to notification drafts — drafts only.",
    sayThis:
      "One athlete, one operating system — missions, momentum, and human-reviewed drafts.",
    flows: ["15min"],
    requiresDb: true,
    durationMin: 2,
  },
  {
    stepKey: "athlete-passport",
    stepOrder: 3,
    title: "Athlete Passport",
    routePath: "/dashboard/passport",
    operatorNotes:
      "Static mock works without DB. Show identity, proof cards, readiness, and share-safe review.",
    sayThis:
      "Effort becomes proof. This passport organizes what coaches, schools, and sponsors can evaluate safely.",
    flows: ["8min", "15min"],
    requiresDb: false,
    durationMin: 2,
  },
  {
    stepKey: "recruiting-board",
    stepOrder: 4,
    title: "Recruiting Board",
    routePath: "/dashboard/recruiting-board",
    operatorNotes:
      "Working Recruiting Board intake and weekly targets. Legacy /dashboard/recruiter-map redirects here. Demo contact tools (fictional schools) live at /demo/contact-tools.",
    sayThis:
      "Recruiting documentation is about fit and proof — not outcome promises.",
    flows: ["15min"],
    requiresDb: false,
    durationMin: 1,
  },
  {
    stepKey: "pilot-proof",
    stepOrder: 5,
    title: "Pilot Proof",
    routePath: "/dashboard/pilot-proof",
    operatorNotes:
      "Assessment events, founding packages, sponsor readiness. Metrics are evidenced only — never invented.",
    sayThis:
      "Revenue starts with assessments and founding athlete packages — recorded only when evidenced.",
    flows: ["15min"],
    requiresDb: true,
    durationMin: 2,
  },
  {
    stepKey: "gtm-proof",
    stepOrder: 6,
    title: "GTM Proof",
    routePath: "/dashboard/gtm-proof",
    operatorNotes:
      "Discovery interviews, partner pipeline, outreach drafts. Draft-only — no auto-send.",
    sayThis:
      "Customer discovery and pipeline structure — what we have validated vs. what we are still proving.",
    flows: ["15min"],
    requiresDb: true,
    durationMin: 2,
  },
  {
    stepKey: "investors",
    stepOrder: 7,
    title: "Investor Presentation",
    routePath: "/investors",
    operatorNotes:
      "Close on evidence-controlled /investors (legacy /investor-package redirects here). Show Live / Verified / Still validating labels. Send this link post-call — public URL only.",
    sayThis:
      "Here is what is live product, what is verified internal build evidence, and what remains not yet proven — no invented traction.",
    flows: ["8min", "15min"],
    requiresDb: false,
    durationMin: 2,
  },
];

export const SAFETY_REMINDERS: string[] = [
  "Label all seeded data: Demo Walkthrough Data (Not Real Traction).",
  "Momentum, not magic — no scholarship, NIL, follower, or revenue outcome promises.",
  "Do not share DATABASE_URL, API keys, or raw athlete graph JSON in screen shares.",
  "Do not quote raw contact emails or phone numbers from the dashboard.",
  "Outreach and notifications are draft-only — never claim auto-send in MVP.",
  "Minors: no direct contact storage without guardian opt-in; no scraped parent phone numbers.",
];

export const FEEDBACK_QUESTIONS: string[] = [
  "What problem resonated most — and what felt unnecessary?",
  "Would you trust this with your athlete / program / brand? Why or why not?",
  "What proof would you need before a pilot or paid founding package?",
  "On a 1–10 scale, how painful is this problem for you today?",
  "Would you intro a pilot athlete, school, sponsor, or investor? Under what conditions?",
  "What would make you say no — price, trust, timing, or something else?",
];

export const NEXT_STEP_CHECKLIST: string[] = [
  "Capture feedback in your external CRM — not in this repo.",
  "Send /investors or /demo link (public URL only). Legacy /investor-package redirects to /investors.",
  "Log stakeholder type, pain score, and follow-up date.",
  "Log stakeholder type, pain score, and follow-up date in your external CRM.",
  "Schedule next proof milestone or second demo if interest is real.",
  "Review docs/DEMO_FEEDBACK_CAPTURE.md before storing any notes.",
];

export const COMMON_OBJECTIONS: {
  objection: string;
  response: string;
}[] = [
  {
    objection: "My athlete already has Hudl / MaxPreps / social.",
    response:
      "Those store highlights. We organize development, proof, and next steps into one share-safe system — not another scattered profile.",
  },
  {
    objection: "Will this get my kid recruited / more followers?",
    response:
      "We do not promise specific recruiting placements or follower counts. We help athletes build documented proof and readiness that evaluators can trust.",
  },
  {
    objection: "Is this NCAA compliant / approved?",
    response:
      "We do not claim NCAA approval or compliance certification. We focus on structure, documentation, and human review around minors and stakeholders.",
  },
  {
    objection: "Why should I pay before you have traction?",
    response:
      "Founding athlete packages start with assessment and proof — we show what is built vs. what is still being validated. No invented metrics.",
  },
  {
    objection: "We already use a team management app.",
    response:
      "Team apps manage schedules. Athlete Houze runs the growth engine — missions, proof, passport, and stakeholder-ready documentation.",
  },
  {
    objection: "How is this different from an NIL marketplace?",
    response:
      "Marketplaces match deals. We build the proof layer and readiness documentation sponsors need before a fit conversation.",
  },
];

export const CLOSING_QUESTIONS: string[] = [
  "If we solved [their top pain] in the next 90 days, would you pilot with one athlete or program?",
  "Who else should see this — a parent, AD, sponsor contact, or investor intro?",
  "What would you need to see in 30 days to move from interest to commitment?",
  "Is there a specific assessment event or season window that makes timing work?",
  "Can we schedule a 20-minute follow-up to review proof milestones?",
];

export function getStaticWalkthroughRoutes(
  flow: WalkthroughFlow,
): StaticWalkthroughRoute[] {
  return STATIC_WALKTHROUGH_ROUTES.filter((route) =>
    route.flows.includes(flow),
  ).sort((a, b) => a.stepOrder - b.stepOrder);
}

export function toWalkthroughSteps(
  flow: WalkthroughFlow,
  audience: DemoAudience,
): SafeDemoWalkthroughStep[] {
  return getStaticWalkthroughRoutes(flow).map((route, index) => {
    const mappedPitch =
      getAudiencePitch(route.stepKey, audience) ??
      route.sayThis;

    return {
      id: `static-${route.stepKey}`,
      stepKey: route.stepKey,
      stepOrder: index + 1,
      title: route.title,
      routePath: route.routePath,
      audiencePitch: mappedPitch,
      operatorNotes: route.requiresDb
        ? `${route.operatorNotes} (Requires DATABASE_URL + seed.)`
        : route.operatorNotes,
      expectedState: { requiresDb: route.requiresDb, durationMin: route.durationMin },
      status: "ready",
    };
  });
}

export function getWalkthroughScript(audience: DemoAudience) {
  return getDemoScript(audience);
}
