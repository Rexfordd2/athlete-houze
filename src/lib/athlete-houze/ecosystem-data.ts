import type {
  AthleteType,
  AthleteTypeId,
  EcosystemModule,
  EndGoalCopy,
  HeroCopy,
  JourneyStep,
  Stakeholder,
  TimelineBucket,
  UseCaseRow,
} from "./types";

export const ATHLETE_TYPE_IDS: AthleteTypeId[] = [
  "youth-foundation",
  "high-school-recruit",
  "under-recruited",
  "club-travel",
  "college-nil",
  "transfer-portal",
  "female-non-revenue",
  "comeback",
  "pro-hopeful",
];

export const HERO_COPY: HeroCopy = {
  headline: "Athlete Houze Ecosystem Demo",
  subheadline: "The AI Growth Staff for the Modern Athlete.",
  coreLine:
    "The athlete trains. Athlete Houze runs the growth engine around them.",
  trustLine: "Momentum, not magic.",
  badge: "Future-State Mockup — Not a Live Product Workflow",
  purpose:
    "Explore how Athlete Houze supports different athlete types across training, proof, content, recruiting-readiness, sponsor-readiness, recovery, and community growth.",
};

export const END_GOAL_COPY: EndGoalCopy = {
  title: "End Goal",
  athlete:
    "Get better. Get seen. Get followed. Get recruiting-ready. Get opportunity-ready.",
  family: "A clear growth path.",
  coach: "Better development context.",
  sponsor: "Safer proof and campaign-readiness.",
  alumni: "A measurable way to support athletes.",
  school:
    "A structured athlete development and opportunity-readiness layer.",
  closingLine: "The guarantee is momentum, not magic.",
};

export const ECOSYSTEM_MODULES: EcosystemModule[] = [
  {
    id: "command-center",
    name: "Athlete Houze Command Center",
    description:
      "Central operating system and AI Growth Staff layer that coordinates training, proof, content, and opportunity-readiness across the ecosystem.",
    users: ["Athletes", "Parents", "Coaches", "Operators"],
    useCases: [
      "Daily mission view",
      "Momentum tracking",
      "Autopilot action queue",
      "Cross-module orchestration",
    ],
    status: "mvp",
    accentColor: "#c9a962",
    buildingId: "central-plaza",
  },
  {
    id: "monster-mastery",
    name: "Monster Mastery",
    description:
      "Physical training, performance planning, strength, speed, and athlete development.",
    users: ["Athletes", "Coaches", "Performance staff"],
    useCases: [
      "Structured training plans",
      "Skill progression paths",
      "Session tracking",
      "Development focus cycles",
    ],
    status: "near-term",
    accentColor: "#d4af37",
    buildingId: "monster-mastery",
  },
  {
    id: "vanta",
    name: "Vanta",
    description:
      "Movement capture, form analysis, video proof, testing, assessments, leaderboards, and gamified development.",
    users: ["Athletes", "Coaches", "Assessment event operators"],
    useCases: [
      "Movement assessments",
      "Form analysis snapshots",
      "Performance proof cards",
      "Leaderboard events",
    ],
    status: "future-state",
    accentColor: "#00b4ff",
    buildingId: "vanta-lab",
  },
  {
    id: "gamespeed",
    name: "GameSpeed",
    description:
      "Reaction, perception, decision-speed, coordination, and game-time readiness.",
    users: ["Athletes", "Youth programs", "Club teams"],
    useCases: [
      "Reaction drills",
      "Decision-speed training",
      "Game-day readiness scores",
      "Foundation coordination work",
    ],
    status: "future-state",
    accentColor: "#8b5cf6",
    buildingId: "gamespeed-arena",
  },
  {
    id: "secrets-athleticism",
    name: "Secrets to Athleticism AI",
    description:
      "Athletic IQ, biomechanics, leverage, rhythm, movement education, and sport-transfer learning.",
    users: ["Athletes", "Coaches", "Educators"],
    useCases: [
      "Movement literacy lessons",
      "Biomechanics education",
      "Sport-transfer learning paths",
      "Confidence-building content",
    ],
    status: "near-term",
    accentColor: "#eab308",
    buildingId: "secrets-academy",
  },
  {
    id: "rex-recovery",
    name: "Rex Recovery Network",
    description:
      "Recovery support, mobility, return-to-training organization, restoration, and body maintenance.",
    users: ["Athletes", "Parents", "Coaches", "Recovery partners"],
    useCases: [
      "Return-to-training tracking",
      "Recovery habit organization",
      "Readiness notes",
      "Mobility session logs",
    ],
    status: "near-term",
    accentColor: "#10b981",
    buildingId: "rex-recovery",
  },
  {
    id: "nilroster",
    name: "NILRoster",
    aliases: ["NIL Monster"],
    description:
      "Athlete identity, profile, portfolio, recruiting-readiness, brand page, content hub, and opportunity conversion.",
    users: ["Athletes", "Recruiting families", "Brand teams"],
    useCases: [
      "Athlete profile and portfolio",
      "Recruiting-ready documentation",
      "Media kit assembly",
      "Content hub organization",
    ],
    status: "near-term",
    accentColor: "#22c55e",
    buildingId: "nilroster-tower",
  },
  {
    id: "nil-base",
    name: "NIL Base",
    description:
      "School, org, and sponsor-side NIL operations — deal intake, compliance notes, documentation, and campaign readiness.",
    users: ["Schools", "Clubs", "Sponsors", "Compliance staff"],
    useCases: [
      "Deal intake workflows",
      "Compliance documentation",
      "Campaign readiness checklists",
      "Multi-athlete operations",
    ],
    status: "future-state",
    accentColor: "#06b6d4",
    buildingId: "nil-base-ops",
  },
  {
    id: "iron-grid",
    name: "Iron Grid",
    aliases: ["The Grid Iron"],
    description:
      "Storytelling, athlete media, shows, documentary-style content, and entertainment IP.",
    users: ["Athletes", "Media teams", "Content creators"],
    useCases: [
      "Highlight production",
      "Documentary-style stories",
      "Show and episode formats",
      "Cross-platform distribution",
    ],
    status: "future-state",
    accentColor: "#f97316",
    buildingId: "iron-grid",
  },
  {
    id: "alumni-impact",
    name: "Alumni Impact Network",
    description:
      "Alumni presidents, former athletes, community backers, alumni-owned businesses, and sponsor/funding pathways.",
    users: ["Alumni", "Community backers", "Athletes", "Schools"],
    useCases: [
      "Community campaigns",
      "Alumni-funded growth credits",
      "Measurable athlete support",
      "Local business partnerships",
    ],
    status: "near-term",
    accentColor: "#a855f7",
  },
  {
    id: "houze-wallet",
    name: "Houze Wallet",
    description:
      "Future rewards, credits, incentives, sponsor payouts, participation points, and verified opportunity tracking.",
    users: ["Athletes", "Sponsors", "Alumni", "Programs"],
    useCases: [
      "Participation points",
      "Sponsor payout tracking",
      "Growth credit redemption",
      "Verified opportunity ledger",
    ],
    status: "future-state",
    accentColor: "#fbbf24",
  },
  {
    id: "fitmap",
    name: "Recruiting FitMap",
    aliases: ["FitMap"],
    description:
      "Guided / beta school-fit shortlist and comparison from the current Recruiting Board — planning aid, not offer predictions. Not a live prediction workflow.",
    users: ["Athletes", "Parents", "Coaches"],
    useCases: [
      "School-fit factor readings",
      "Program comparison views",
      "Shortlist labels on existing board schools",
      "Family decision documentation",
    ],
    status: "mvp",
    accentColor: "#38bdf8",
  },
  {
    id: "recruiter-map",
    name: "Recruiting Board",
    description:
      "Public institutional contact intelligence for recruiting research — football first, multi-sport expansion.",
    users: ["Athletes", "Parents", "Coaches", "Operators"],
    useCases: [
      "Staff directory references",
      "Confidence-scored contacts",
      "Outreach draft preparation",
      "Do-not-contact honoring",
    ],
    status: "mvp",
    accentColor: "#22c55e",
  },
  {
    id: "demand-crm",
    name: "Demand Validation CRM",
    description:
      "Founder/internal only — opt-in contact sheets and proof metrics for pilots and partner discovery.",
    users: ["Operators", "Founders", "Partners"],
    useCases: [
      "Waitlist and event scans",
      "Discovery interview logs",
      "Partner pipeline stages",
      "Proof metric tracking",
    ],
    status: "near-term",
    accentColor: "#eab308",
  },
];

export const ATHLETE_TYPES: AthleteType[] = [
  {
    id: "youth-foundation",
    name: "Youth Foundation Athlete",
    ageRange: "Ages roughly 8–13",
    primaryProblem:
      "Needs coordination, confidence, basic movement literacy, and a fun development path without overwhelming complexity.",
    houzeRole:
      "Builds foundational habits, movement snapshots, and parent-friendly progress visibility through the Athlete Graph.",
    modules: [
      "GameSpeed",
      "Vanta",
      "Secrets to Athleticism AI",
      "Rex Recovery Network",
      "Athlete Houze Command Center",
    ],
    journey: [
      "Join through a parent-guided onboarding",
      "Complete GameSpeed foundation drills",
      "Capture movement quality snapshots",
      "Track habits in the Athlete Graph",
      "Share confidence-building content moments",
    ],
    outputs: [
      "Parent progress view",
      "Basic Athlete Graph profile",
      "Movement quality snapshot",
      "Habit tracking summary",
    ],
    stakeholders: {
      parent:
        "Sees clear next steps and fun development milestones without false promises.",
      coach: "Gets development signals without medical claims.",
    },
  },
  {
    id: "high-school-recruit",
    name: "High School Recruit",
    primaryProblem:
      "Needs training structure, proof of development, recruiting-readiness, and organized coach communication.",
    houzeRole:
      "Connects training, assessments, and NILRoster profile into a recruiting-ready documentation layer.",
    modules: [
      "Monster Mastery",
      "Vanta",
      "NILRoster",
      "Athlete Houze Command Center",
      "Iron Grid",
    ],
    journey: [
      "Receive Monster Mastery training plan",
      "Complete Vanta assessments for proof",
      "Build NILRoster profile and highlights",
      "Organize content calendar",
      "Prepare school-fit research and outreach drafts",
    ],
    outputs: [
      "Performance proof cards",
      "Recruiting board view",
      "Coach-ready profile",
      "Content calendar mock",
    ],
    stakeholders: {
      parent: "Understands recruiting-readiness progress without outcome guarantees.",
      coach: "Sees proof and development signals for support conversations.",
    },
  },
  {
    id: "under-recruited",
    name: "Under-Recruited / Late-Bloomer Athlete",
    primaryProblem:
      "Needs visibility, proof, positioning, confidence, and a compelling development narrative.",
    houzeRole:
      "Turns consistent effort into documented momentum through proof cards, story-building, and targeted fit maps.",
    modules: [
      "Vanta",
      "NILRoster",
      "Iron Grid",
      "Athlete Houze Command Center",
      "Monster Mastery",
    ],
    journey: [
      "Establish baseline momentum score",
      "Capture before/after proof",
      "Build development story",
      "Map targeted school-fit options",
      "Run content engine growth sprint",
    ],
    outputs: [
      "Momentum score trend",
      "Before/after proof package",
      "Coach-ready profile",
      "School-fit map",
    ],
    stakeholders: {
      parent: "Gains clarity on visibility strategy without false recruiting promises.",
      coach: "Supports athlete positioning with organized proof.",
    },
  },
  {
    id: "club-travel",
    name: "Club / Travel Team Athlete",
    primaryProblem:
      "Needs tournament proof, film organization, parent communication, and recruiting exposure.",
    houzeRole:
      "Organizes event assessments, team dashboards, and sponsor/event readiness packages.",
    modules: [
      "Vanta",
      "NILRoster",
      "Iron Grid",
      "Athlete Houze Command Center",
      "Monster Mastery",
    ],
    journey: [
      "Participate in assessment event day",
      "Organize tournament film and proof",
      "Build athlete passport for events",
      "Generate team momentum reports",
      "Prepare sponsor packages",
    ],
    outputs: [
      "Tournament content package",
      "Athlete passport",
      "Team-wide momentum report",
      "Sponsor readiness package",
    ],
    stakeholders: {
      parent: "Receives event summaries and clear next steps.",
      coach: "Uses team dashboard for development context.",
      sponsor: "Sees event-ready proof and fit signals.",
    },
  },
  {
    id: "college-nil",
    name: "College NIL Athlete",
    primaryProblem:
      "Needs personal brand, sponsor-readiness, content distribution, and deal documentation.",
    houzeRole:
      "Prepares NILRoster media kits, sponsor-fit scoring, and NIL Base handoff documentation.",
    modules: [
      "NILRoster",
      "NIL Base",
      "Iron Grid",
      "Houze Wallet",
      "Athlete Houze Command Center",
    ],
    journey: [
      "Build NILRoster media kit",
      "Score sponsor-fit categories",
      "Complete deal readiness checklist",
      "Run content engine campaigns",
      "Document deal handoff to NIL Base",
    ],
    outputs: [
      "Media kit",
      "Sponsor-fit scorecard",
      "Campaign proof package",
      "Deal documentation draft",
    ],
    stakeholders: {
      sponsor: "Sees fit, reliability, story, and campaign-readiness signals.",
    },
  },
  {
    id: "transfer-portal",
    name: "Transfer Portal / College Fit Athlete",
    primaryProblem:
      "Needs fit analysis, proof organization, coach communication, and decision clarity.",
    houzeRole:
      "Organizes fit maps, performance proof, and recruiting-ready profiles for transfer decisions.",
    modules: [
      "NILRoster",
      "Vanta",
      "Athlete Houze Command Center",
      "Monster Mastery",
    ],
    journey: [
      "Build fit map across target programs",
      "Organize performance proof",
      "Reset athlete story narrative",
      "Prepare outreach drafts",
      "Share decision circle with advisors",
    ],
    outputs: [
      "Fit map",
      "Performance proof bundle",
      "Recruiting-ready profile",
      "Outreach draft support",
    ],
    stakeholders: {
      parent: "Gets advisor view for decision clarity.",
      coach: "Receives organized proof for fit conversations.",
    },
  },
  {
    id: "female-non-revenue",
    name: "Female / Non-Revenue Sport Athlete",
    primaryProblem:
      "Needs visibility, brand positioning, sponsor storytelling, and proof beyond mainstream media attention.",
    houzeRole:
      "Builds athlete story packages, sponsor-fit maps, and community support pathways.",
    modules: [
      "NILRoster",
      "Iron Grid",
      "Alumni Impact Network",
      "Athlete Houze Command Center",
    ],
    journey: [
      "Create athlete story package",
      "Build NILRoster profile",
      "Map sponsor-fit categories",
      "Launch community support campaign",
      "Distribute performance proof",
    ],
    outputs: [
      "Athlete story package",
      "Sponsor-fit map",
      "Community campaign brief",
      "Performance proof cards",
    ],
    stakeholders: {
      sponsor: "Finds fit through story and proof, not hype alone.",
      alumni: "Supports measurable athlete growth through community campaigns.",
    },
  },
  {
    id: "comeback",
    name: "Injured / Comeback Athlete",
    primaryProblem:
      "Needs safe progress tracking, return-to-training organization, confidence, and proof of consistency.",
    houzeRole:
      "Provides recovery support organization through Rex Recovery Network without medical claims.",
    modules: [
      "Rex Recovery Network",
      "Vanta",
      "Monster Mastery",
      "Athlete Houze Command Center",
      "Iron Grid",
    ],
    journey: [
      "Log recovery habits in Rex Recovery Network",
      "Capture movement snapshots over time",
      "Track readiness notes",
      "Apply training modifications",
      "Build comeback content story",
    ],
    outputs: [
      "Return-to-training log",
      "Movement snapshot timeline",
      "Readiness notes summary",
      "Comeback story draft",
    ],
    stakeholders: {
      parent: "Receives progress updates without medical promises.",
      coach: "Gets readiness context for training decisions.",
    },
  },
  {
    id: "pro-hopeful",
    name: "Post-College / Pro Hopeful Athlete",
    primaryProblem:
      "Needs performance proof, exposure, brand, tryout readiness, and professional identity.",
    houzeRole:
      "Packages testing proof, media kits, and opportunity pipeline documentation.",
    modules: [
      "Vanta",
      "NILRoster",
      "Iron Grid",
      "Athlete Houze Command Center",
      "Houze Wallet",
    ],
    journey: [
      "Document testing proof",
      "Build professional media kit",
      "Run content campaign",
      "Score sponsor-readiness",
      "Track opportunity pipeline",
    ],
    outputs: [
      "Testing proof package",
      "Professional media kit",
      "Content campaign plan",
      "Opportunity pipeline view",
    ],
    stakeholders: {
      sponsor: "Evaluates campaign-readiness and fit signals.",
    },
  },
];

function cell(
  relevant: boolean,
  note?: string,
): { relevant: boolean; note?: string } {
  return note ? { relevant, note } : { relevant };
}

function row(
  id: string,
  label: string,
  cells: Record<AthleteTypeId, { relevant: boolean; note?: string }>,
): UseCaseRow {
  return { id, label, relevance: cells };
}

const all = (...ids: AthleteTypeId[]): Record<AthleteTypeId, { relevant: boolean; note?: string }> => {
  const result = {} as Record<AthleteTypeId, { relevant: boolean; note?: string }>;
  for (const id of ATHLETE_TYPE_IDS) {
    result[id] = cell(ids.includes(id));
  }
  return result;
};

const allExceptYouth = ATHLETE_TYPE_IDS.filter((id) => id !== "youth-foundation");

export const USE_CASE_MATRIX: UseCaseRow[] = [
  row("performance-assessment", "Performance assessment", {
    ...all(...ATHLETE_TYPE_IDS),
    "youth-foundation": cell(true, "Foundations"),
    "high-school-recruit": cell(true, "Vanta"),
    "under-recruited": cell(true, "Proof"),
    "club-travel": cell(true, "Events"),
    "college-nil": cell(true, "Brand"),
    "transfer-portal": cell(true, "Fit"),
    "female-non-revenue": cell(true, "Story"),
    "comeback": cell(true, "Snapshots"),
    "pro-hopeful": cell(true, "Testing"),
  }),
  row("training-plan", "Training plan", {
    ...all(...ATHLETE_TYPE_IDS),
    "youth-foundation": cell(true, "Basics"),
    "comeback": cell(true, "Modified"),
  }),
  row("game-speed", "Game speed / reaction work", {
    ...all("youth-foundation", "high-school-recruit", "club-travel", "pro-hopeful"),
    "under-recruited": cell(true),
    "college-nil": cell(false),
    "transfer-portal": cell(false),
    "female-non-revenue": cell(false),
    "comeback": cell(true, "Gradual"),
  }),
  row("movement-video", "Movement video analysis", {
    ...all(...allExceptYouth),
    "youth-foundation": cell(true, "Snapshots"),
  }),
  row("recovery-support", "Recovery support", {
    ...all(...ATHLETE_TYPE_IDS),
    "youth-foundation": cell(true, "Basics"),
    "comeback": cell(true, "Primary"),
  }),
  row("athlete-graph", "Athlete Graph", all(...ATHLETE_TYPE_IDS)),
  row("momentum-score", "Momentum Score", {
    ...all(...allExceptYouth),
    "youth-foundation": cell(true, "Starter"),
  }),
  row("content-capture", "Content capture", {
    ...all(...allExceptYouth),
    "youth-foundation": cell(true, "Moments"),
  }),
  row("content-distribution", "Content distribution", {
    ...all("high-school-recruit", "under-recruited", "club-travel", "college-nil", "transfer-portal", "female-non-revenue", "comeback", "pro-hopeful"),
    "youth-foundation": cell(false),
  }),
  row("nilroster-profile", "NILRoster profile", {
    ...all("high-school-recruit", "under-recruited", "club-travel", "college-nil", "transfer-portal", "female-non-revenue", "pro-hopeful"),
    "youth-foundation": cell(false),
    "comeback": cell(true, "Return story"),
  }),
  row("recruiting-readiness", "Recruiting-readiness", {
    ...all("high-school-recruit", "under-recruited", "club-travel", "transfer-portal"),
    "youth-foundation": cell(false),
    "college-nil": cell(false),
    "female-non-revenue": cell(true, "Visibility"),
    "comeback": cell(true, "Return path"),
    "pro-hopeful": cell(true, "Pro pipeline"),
  }),
  row("school-fit", "School-fit research", {
    ...all("high-school-recruit", "under-recruited", "transfer-portal"),
    "youth-foundation": cell(false),
    "club-travel": cell(true),
    "college-nil": cell(false),
    "female-non-revenue": cell(true),
    "comeback": cell(false),
    "pro-hopeful": cell(true, "Team fit"),
  }),
  row("sponsor-readiness", "Sponsor-readiness", {
    ...all("club-travel", "college-nil", "female-non-revenue", "pro-hopeful"),
    "youth-foundation": cell(false),
    "high-school-recruit": cell(true, "Early"),
    "under-recruited": cell(true),
    "transfer-portal": cell(false),
    "comeback": cell(true, "Story"),
  }),
  row("nil-deal-docs", "NIL deal documentation", {
    ...all("college-nil"),
    "youth-foundation": cell(false),
    "high-school-recruit": cell(false),
    "under-recruited": cell(false),
    "club-travel": cell(true, "Events"),
    "transfer-portal": cell(false),
    "female-non-revenue": cell(true),
    "comeback": cell(false),
    "pro-hopeful": cell(true),
  }),
  row("parent-communication", "Parent communication", {
    ...all("youth-foundation", "high-school-recruit", "under-recruited", "club-travel", "transfer-portal", "comeback"),
    "college-nil": cell(false),
    "female-non-revenue": cell(true),
    "pro-hopeful": cell(false),
  }),
  row("coach-dashboard", "Coach/team dashboard", {
    ...all("youth-foundation", "high-school-recruit", "club-travel", "transfer-portal", "comeback"),
    "under-recruited": cell(true),
    "college-nil": cell(false),
    "female-non-revenue": cell(true),
    "pro-hopeful": cell(true),
  }),
  row("assessment-event", "Assessment event", {
    ...all("youth-foundation", "high-school-recruit", "club-travel", "pro-hopeful"),
    "under-recruited": cell(true),
    "college-nil": cell(false),
    "transfer-portal": cell(false),
    "female-non-revenue": cell(true),
    "comeback": cell(true),
  }),
  row("pilot-proof", "Pilot proof", {
    ...all("high-school-recruit", "club-travel", "college-nil"),
    "youth-foundation": cell(false),
    "under-recruited": cell(true),
    "transfer-portal": cell(false),
    "female-non-revenue": cell(true),
    "comeback": cell(false),
    "pro-hopeful": cell(true),
  }),
  row("alumni-campaign", "Alumni campaign", {
    ...all("female-non-revenue", "under-recruited", "club-travel"),
    "youth-foundation": cell(false),
    "high-school-recruit": cell(true, "Community"),
    "college-nil": cell(true),
    "transfer-portal": cell(false),
    "comeback": cell(true),
    "pro-hopeful": cell(false),
  }),
  row("community-sponsor", "Community sponsor campaign", {
    ...all("club-travel", "college-nil", "female-non-revenue", "pro-hopeful"),
    "youth-foundation": cell(false),
    "high-school-recruit": cell(true),
    "under-recruited": cell(true),
    "transfer-portal": cell(false),
    "comeback": cell(false),
  }),
  row("rewards-wallet", "Rewards / wallet future layer", {
    ...all("college-nil", "pro-hopeful"),
    "youth-foundation": cell(true, "Future"),
    "high-school-recruit": cell(true, "Future"),
    "under-recruited": cell(true, "Future"),
    "club-travel": cell(true, "Future"),
    "transfer-portal": cell(true, "Future"),
    "female-non-revenue": cell(true, "Future"),
    "comeback": cell(true, "Future"),
  }),
];

export const JOURNEY_STEPS: JourneyStep[] = [
  {
    id: "train",
    label: "Train",
    athleteAction: "Athlete trains with Monster Mastery.",
    houzeAction: "Athlete Houze records the work into the Athlete Graph.",
    modules: ["Monster Mastery", "Athlete Houze Command Center"],
    output: "Training session record + development focus.",
  },
  {
    id: "analyze",
    label: "Analyze",
    athleteAction: "Athlete completes assessments and readiness checks.",
    houzeAction: "Vanta and GameSpeed measure movement and readiness.",
    modules: ["Vanta", "GameSpeed"],
    output: "Movement proof + improvement areas.",
  },
  {
    id: "prescribe",
    label: "Prescribe",
    athleteAction: "Athlete receives next focus areas.",
    houzeAction: "Growth Staff prescribes training and recovery priorities.",
    modules: ["Monster Mastery", "Rex Recovery Network", "Secrets to Athleticism AI"],
    output: "Updated training and recovery plan.",
  },
  {
    id: "capture",
    label: "Capture",
    athleteAction: "Athlete captures clips and session highlights.",
    houzeAction: "System organizes proof into the Athlete Graph.",
    modules: ["Vanta", "Athlete Houze Command Center"],
    output: "Proof cards and session artifacts.",
  },
  {
    id: "create",
    label: "Create",
    athleteAction: "Athlete collaborates on story and content.",
    houzeAction: "Iron Grid and NILRoster turn work into story.",
    modules: ["Iron Grid", "NILRoster"],
    output: "Clips, posts, and profile updates.",
  },
  {
    id: "distribute",
    label: "Distribute",
    athleteAction: "Athlete approves scheduled content.",
    houzeAction: "Growth Staff schedules and routes content.",
    modules: ["Athlete Houze Command Center", "NILRoster"],
    output: "Audience momentum and visibility signals.",
  },
  {
    id: "recruit-fit",
    label: "Recruit / Fit",
    athleteAction: "Athlete explores program and sponsor fit.",
    houzeAction: "NILRoster and fit maps organize recruiting-readiness.",
    modules: ["NILRoster", "Athlete Houze Command Center"],
    output: "School-fit list and coach-ready profile.",
  },
  {
    id: "sponsor",
    label: "Campaign / Sponsor Readiness",
    athleteAction: "Athlete prepares campaign materials.",
    houzeAction: "NILRoster and NIL Base prepare sponsor-fit proof.",
    modules: ["NILRoster", "NIL Base"],
    output: "Campaign-readiness card.",
  },
  {
    id: "rewards",
    label: "Rewards / Opportunities",
    athleteAction: "Athlete tracks participation and credits.",
    houzeAction: "Houze Wallet and Alumni Impact log verified activity.",
    modules: ["Houze Wallet", "Alumni Impact Network"],
    output: "Participation ledger and opportunity tracking.",
  },
  {
    id: "improve",
    label: "Improve",
    athleteAction: "Athlete begins the next development cycle.",
    houzeAction: "Athlete Graph updates the next plan.",
    modules: ["Athlete Houze Command Center"],
    output: "New focus cycle and momentum update.",
  },
];

export const STAKEHOLDERS: Stakeholder[] = [
  {
    id: "athlete",
    role: "Athlete",
    benefits: [
      "Knows what to train",
      "Proves growth",
      "Becomes easier to understand",
      "Builds identity",
    ],
  },
  {
    id: "parent",
    role: "Parent",
    benefits: [
      "Sees clear next steps",
      "Understands progress",
      "Avoids confusion",
      "Gets confidence without false promises",
    ],
  },
  {
    id: "coach",
    role: "Coach",
    benefits: [
      "Sees proof and development signals",
      "Supports athlete growth",
      "Organizes communication",
    ],
  },
  {
    id: "school-club",
    role: "School / Club / Facility",
    benefits: [
      "Runs assessment events",
      "Tracks athlete development",
      "Creates pilot proof",
      "Organizes sponsor and community support",
    ],
  },
  {
    id: "sponsor",
    role: "Sponsor",
    benefits: [
      "Sees fit, reliability, story, and campaign-readiness",
      "Avoids blind sponsorship",
    ],
  },
  {
    id: "alumni",
    role: "Alumni",
    benefits: [
      "Funds measurable athlete growth",
      "Supports athletes through community campaigns",
      "Connects giving to visible outcomes",
    ],
  },
  {
    id: "operator",
    role: "Operator / Athlete Houze",
    benefits: [
      "Coordinates the growth engine",
      "Manages proof",
      "Turns data into action",
      "Expands ecosystem responsibly",
    ],
  },
];

export const TIMELINE_BUCKETS: TimelineBucket[] = [
  {
    id: "now",
    label: "Now / MVP",
    items: [
      "Athlete Graph",
      "Momentum Score",
      "Autopilot Actions",
      "Athlete Passport",
      "Recruiting Board (private beta)",
      "Recruiting FitMap (guided / beta planning aid)",
      "Demo Dashboard",
      "Investor Package",
      "Pilot Proof",
      "GTM Proof",
      "Deployment Readiness",
      "Static ecosystem mockup",
    ],
  },
  {
    id: "near-term",
    label: "Near-Term",
    items: [
      "Better visual UX",
      "Role-specific dashboards",
      "Real onboarding",
      "Assessment event workflow",
      "Richer athlete profiles",
      "Content calendar mock",
      "Parent-facing view",
      "Coach-facing view",
    ],
  },
  {
    id: "future-state",
    label: "Future-State",
    items: [
      "Vanta integration",
      "GameSpeed integration",
      "NILRoster public profiles",
      "NIL Base enterprise ops",
      "Houze Wallet",
      "Alumni Impact marketplace",
      "Iron Grid content network",
      "Sponsor campaign engine",
      "School/facility operating layer",
    ],
  },
];

export const ECOSYSTEM_PUBLIC_DISCLAIMER =
  "Future-state ecosystem mockup. Not all modules are live. Athlete Houze helps organize momentum and readiness; it does not guarantee scholarships, NIL deals, sponsors, followers, compliance outcomes, or health outcomes.";

export const MOCKUP_DISCLAIMER = ECOSYSTEM_PUBLIC_DISCLAIMER;

export const OUTCOME_DISCLAIMER =
  "Opportunity-readiness reflects organized proof and documentation — not recruiting, NIL, sponsor, or follower outcome guarantees.";
