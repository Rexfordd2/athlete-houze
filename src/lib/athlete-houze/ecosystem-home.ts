/**
 * Public ecosystem homepage content.
 *
 * Two statuses are kept apart on purpose:
 * - `availability` describes the external product itself, verified against its
 *   public URL (Live, Beta, Demo, Planned).
 * - `dataLink` describes whether Athlete Houze can receive that product's
 *   evidence at all. It is derived from the Integration Registry and is never a
 *   claim that any particular athlete is Connected — that is computed per
 *   athlete on the authenticated Connected Apps page.
 */
import {
  ATHLETE_TOOL_NAV,
  RECRUITING_BOARD_ALIAS_PATH,
  RECRUITING_FITMAP_PATH,
} from "./athlete-nav";
import {
  getIntegration,
  type IntegrationProvider,
  type IntegrationStatus,
} from "@/lib/integrations/registry";

export const HOME_SECTION_IDS = {
  ecosystem: "ecosystem",
  apps: "apps",
  connect: "connect",
  recruiting: "recruiting",
  start: "start",
  about: "about",
} as const;

export const PUBLIC_NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: `/#${HOME_SECTION_IDS.ecosystem}`, label: "Ecosystem" },
  { href: `/#${HOME_SECTION_IDS.apps}`, label: "Our Apps" },
  { href: `/#${HOME_SECTION_IDS.connect}`, label: "Connect Your Tools" },
  { href: `/#${HOME_SECTION_IDS.recruiting}`, label: "Recruiting" },
  { href: `/#${HOME_SECTION_IDS.about}`, label: "About" },
] as const;

export type ProductAvailability = "Live" | "Beta" | "Demo" | "Planned";

export type DataLinkTone = "active" | "ready" | "planned" | "link";

export interface DataLinkStatus {
  label: string;
  tone: DataLinkTone;
  detail: string;
}

export interface FirstPartyApp {
  provider: Extract<
    IntegrationProvider,
    "vanta" | "gamespeed" | "secrets_to_athleticism" | "nil_roster" | "nil_base"
  >;
  name: string;
  category: string;
  summary: string;
  audience: string;
  url: string;
  availability: ProductAvailability;
  /** What the public site itself shows, so the badge can be re-verified. */
  availabilityEvidence: string;
  /** Plain-English description of the evidence Athlete Houze can receive. */
  sharedEvidence: string;
  featured?: boolean;
}

/**
 * Founder-owned applications. URLs and availability were verified over HTTP
 * and in a browser on 2026-10-29.
 */
export const FIRST_PARTY_APPS: readonly FirstPartyApp[] = [
  {
    provider: "secrets_to_athleticism",
    name: "Secrets of Athleticism",
    category: "Biomechanics & Athletic Education",
    summary:
      "Learn how the body moves. Interactive anatomy, movement education, and research-backed answers help athletes understand their own bodies and train with intent.",
    audience: "Athletes, parents, coaches, and trainers",
    url: "https://secrets.athletehouze.com/",
    availability: "Live",
    availabilityEvidence: "Public interactive lab; an account is optional and only needed to save entries.",
    sharedEvidence: "Completed learning activities the athlete chooses to share.",
    featured: true,
  },
  {
    provider: "vanta",
    name: "Vanta",
    category: "Performance & Movement Intelligence",
    summary:
      "Upload a short training clip and get movement-specific coaching feedback, exercise analysis, and performance evidence you can build on.",
    audience: "Athletes, coaches, and performance trainers",
    url: "https://vanta-beta.vercel.app/",
    availability: "Beta",
    availabilityEvidence: "Public site invites athletes to join the beta.",
    sharedEvidence: "Approved movement assessments and training sessions.",
  },
  {
    provider: "gamespeed",
    name: "GameSpeed",
    category: "Reaction & Decision Training",
    summary:
      "Short drills that train reaction speed, perception, peripheral awareness, and decision speed — with a score you can track over time.",
    audience: "Athletes and coaches preparing for practice and competition",
    url: "https://gamespeed.vercel.app/",
    availability: "Live",
    availabilityEvidence: "Public app; the first test runs without signing up.",
    sharedEvidence: "Practice-round scores recorded in the app.",
  },
  {
    provider: "nil_roster",
    name: "NIL Roster",
    category: "Recruiting & Athlete Opportunity",
    summary:
      "Build an athlete profile and portfolio, keep recruiting records organized, and learn how to prepare for NIL opportunities safely.",
    audience: "High school and college athletes and their families",
    url: "https://athlete-ledger.vercel.app/",
    availability: "Beta",
    availabilityEvidence:
      "Public homepage verified on 2026-11-21; the app needs a free account, and account workflows have not been independently verified.",
    sharedEvidence: "Profile, portfolio, and recruiting-interest updates.",
  },
  {
    provider: "nil_base",
    name: "NIL Base",
    category: "Enterprise NIL Operations",
    summary:
      "NIL administration for organizations: deal operations, review workflows, and compliance-oriented record keeping for schools, athletic departments, and advisors.",
    audience: "Schools, athletic departments, collectives, and advisors",
    url: "https://nilbase.io/demo",
    availability: "Demo",
    availabilityEvidence: "Public demo labeled “Simulated demo — no real deals or official approvals.”",
    sharedEvidence: "No athlete data is exchanged with Athlete Houze yet.",
  },
] as const;

const DATA_LINK_BY_STATUS: Record<IntegrationStatus, DataLinkStatus> = {
  live_ingest: {
    label: "Evidence link supported",
    tone: "active",
    detail: "Athlete Houze can receive approved evidence once an athlete's account is linked.",
  },
  pairing_ready: {
    label: "Pairing ready",
    tone: "ready",
    detail: "Ready for one-time-code pairing. Nothing is shared before an athlete pairs.",
  },
  first_party: {
    label: "Built in",
    tone: "active",
    detail: "Part of Athlete Houze.",
  },
  planned: {
    label: "Planned",
    tone: "planned",
    detail: "No data connection exists yet.",
  },
  absent: {
    label: "Planned",
    tone: "planned",
    detail: "No data connection exists yet.",
  },
};

/** Registry-backed data-link status. Unknown providers fail closed to Planned. */
export function dataLinkStatus(provider: IntegrationProvider): DataLinkStatus {
  const definition = getIntegration(provider);
  if (!definition) return DATA_LINK_BY_STATUS.planned;
  return DATA_LINK_BY_STATUS[definition.status];
}

export function appsWithDataLinkTone(tone: DataLinkTone): readonly FirstPartyApp[] {
  return FIRST_PARTY_APPS.filter((app) => dataLinkStatus(app.provider).tone === tone);
}

export function formatNameList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

export function displayHost(url: string): string {
  const parsed = new URL(url);
  const path = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/$/, "");
  return `${parsed.host.replace(/^www\./, "")}${path}`;
}

export interface HubTool {
  id: string;
  name: string;
  line: string;
  href: string;
  /** Public tools open without an account; the rest go through sign-in. */
  access: "public" | "account";
}

function dashboardHref(id: string): string {
  const item = ATHLETE_TOOL_NAV.find((entry) => entry.id === id);
  if (!item) throw new Error(`Hub tool "${id}" is not in the customer tool registry.`);
  return item.fallbackHref ?? item.href;
}

/** The central dashboard. Every entry maps to a live customer tool. */
export const HUB_TOOLS: readonly HubTool[] = [
  {
    id: "athlete-graph",
    name: "Athlete Graph",
    line: "Organized athlete development evidence",
    href: dashboardHref("athlete-graph"),
    access: "account",
  },
  {
    id: "intelligence",
    name: "Intelligence",
    line: "Insights based on verified available information",
    href: dashboardHref("intelligence"),
    access: "account",
  },
  {
    id: "passport",
    name: "Athlete Passport",
    line: "Athlete identity and approved evidence sharing",
    href: dashboardHref("passport"),
    access: "account",
  },
  {
    id: "autopilot",
    name: "Autopilot",
    line: "Human-reviewed next actions",
    href: dashboardHref("autopilot"),
    access: "account",
  },
  {
    id: "recruiting-board",
    name: "Recruiting Board",
    line: "Recruiting preparation and organization",
    href: RECRUITING_BOARD_ALIAS_PATH,
    access: "public",
  },
  {
    id: "fitmap",
    name: "Recruiting FitMap",
    line: "Research opportunities and program fit",
    href: RECRUITING_FITMAP_PATH,
    access: "account",
  },
  {
    id: "connected-apps",
    name: "Connected Apps",
    line: "Visibility into connected sources and their status",
    href: dashboardHref("connected-apps"),
    access: "account",
  },
] as const;

export const DATA_JOURNEY = [
  {
    title: "Athlete uses a specialized app",
    body: "Train movement in Vanta, sharpen reactions in GameSpeed, or learn in Secrets of Athleticism.",
  },
  {
    title: "Approved evidence",
    body: "Only what the athlete — or a parent or guardian — approves is shared. Never passwords or private journals.",
  },
  {
    title: "Athlete Houze Graph",
    body: "Evidence lands in one durable record, labeled with where it came from.",
  },
  {
    title: "Intelligence",
    body: "Insights use verified, available information. Missing information is shown, not guessed.",
  },
  {
    title: "Human-reviewed next action",
    body: "Autopilot suggests one practical next step. A person reviews it before anything happens.",
  },
] as const;

export type ConnectionLevelStatus = "available" | "first_party_only" | "not_offered";

export interface ConnectionLevel {
  id: "link" | "evidence" | "import" | "sync";
  title: string;
  status: ConnectionLevelStatus;
  statusLabel: string;
  body: string;
}

const activeNames = appsWithDataLinkTone("active").map((app) => app.name);
const pairingNames = appsWithDataLinkTone("ready").map((app) => app.name);
const plannedNames = appsWithDataLinkTone("planned").map((app) => app.name);

/** Ways outside information can reach an athlete's record, from lightest to deepest. */
export const CONNECTION_LEVELS: readonly ConnectionLevel[] = [
  {
    id: "link",
    title: "Link your external profile",
    status: "available",
    statusLabel: "Available now",
    body: "Add a public highlight or profile link — Hudl, MaxPreps, a recruiting profile, or a team page. Athlete Houze keeps the link so your support team knows where to look. It does not copy that platform's data.",
  },
  {
    id: "evidence",
    title: "Attach approved athlete-provided evidence",
    status: "available",
    statusLabel: "Available now",
    body: "Add film links, testing numbers, and stats you provide. They stay labeled as athlete-reported, and only items you approve appear in your Athlete Passport.",
  },
  {
    id: "import",
    title: "Import through a supported integration",
    status: "first_party_only",
    statusLabel: "Athlete Houze apps only",
    body: `Supported integrations exist only for Athlete Houze's own apps, and each works only after an athlete's account is linked. Athlete Houze can receive approved evidence from ${formatNameList(activeNames)}; ${formatNameList(pairingNames)} ${pairingNames.length === 1 ? "is" : "are"} ready for pairing; ${formatNameList(plannedNames)} ${plannedNames.length === 1 ? "is" : "are"} planned. No third-party platform import exists.`,
  },
  {
    id: "sync",
    title: "Automatic synchronization",
    status: "not_offered",
    statusLabel: "Not offered",
    body: "Athlete Houze does not automatically sync records from third-party sports platforms, and it never asks for your passwords on other sites.",
  },
] as const;

export interface ExternalPlatform {
  id: string;
  name: string;
  role: string;
  url: string;
  /** What an athlete can do with it in Athlete Houze today. */
  withAthleteHouze: string;
}

/**
 * Independent platforms athletes already use. Link-only: none is an
 * integration provider, partner, or data source. Official destinations were
 * verified over HTTP on 2026-10-29.
 */
export const EXTERNAL_PLATFORMS: readonly ExternalPlatform[] = [
  {
    id: "hudl",
    name: "Hudl",
    role: "Highlights and game film",
    url: "https://www.hudl.com/",
    withAthleteHouze: "Add your public Hudl highlight link as your film link.",
  },
  {
    id: "maxpreps",
    name: "MaxPreps",
    role: "Statistics and high school profiles",
    url: "https://www.maxpreps.com/",
    withAthleteHouze: "Add your public MaxPreps profile link.",
  },
  {
    id: "on3",
    name: "Rivals / On3",
    role: "Recruiting information",
    url: "https://www.on3.com/recruits/",
    withAthleteHouze: "Add your public recruit profile link.",
  },
  {
    id: "247sports",
    name: "247Sports",
    role: "Recruiting profiles",
    url: "https://247sports.com/",
    withAthleteHouze: "Add your public recruit profile link.",
  },
  {
    id: "sportsrecruits",
    name: "SportsRecruits",
    role: "Recruiting organization",
    url: "https://sportsrecruits.com/",
    withAthleteHouze: "Add your public SportsRecruits profile link.",
  },
  {
    id: "ncsa",
    name: "NCSA",
    role: "Recruiting information",
    url: "https://www.ncsasports.org/",
    withAthleteHouze: "Add your public NCSA profile link.",
  },
] as const;

export const EXTERNAL_PLATFORM_LINK_STATUS: DataLinkStatus = {
  label: "Link only",
  tone: "link",
  detail: "No data import or sync.",
};

export const RECRUITING_STEPS = [
  {
    title: "Organize your evidence",
    body: "Film links, testing numbers, and development records live in your Athlete Graph, ready for an approved Passport.",
  },
  {
    title: "Research college programs",
    body: "Search the college universe in Recruiting FitMap and save programs worth a closer look.",
  },
  {
    title: "Compare fit",
    body: "The Recruiting Board ranks school targets with the reasons and sources behind each one.",
  },
  {
    title: "Take practical next steps",
    body: "A weekly plan and Message Studio drafts help you act. You copy and send every message yourself.",
  },
] as const;

export const AUDIENCES = [
  {
    title: "Athletes",
    body: "See your development, evidence, and next step in one place instead of scattered apps.",
  },
  {
    title: "Parents and guardians",
    body: "Understand progress and what comes next, with consent controls for anything shared.",
  },
  {
    title: "Coaches and trainers",
    body: "Review approved evidence and help with the next step through the Parent/Coach Board.",
  },
  {
    title: "Schools and organizations",
    body: "Explore NIL Base for organizational NIL operations, available today as a demo.",
  },
] as const;

export const TRUST_PRINCIPLES = [
  {
    title: "Momentum, not magic",
    body: "No promised scholarships, roster spots, NIL income, or recruiting results.",
  },
  {
    title: "Human-reviewed",
    body: "AI suggests. People decide. Outreach stays draft-only and is never sent automatically.",
  },
  {
    title: "Consent first",
    body: "Apps share an athlete's evidence only after the athlete or guardian links them. Youth privacy protections stay on.",
  },
  {
    title: "Evidence over hype",
    body: "Every item keeps its source. Athlete-reported and verified information stay clearly labeled.",
  },
] as const;
