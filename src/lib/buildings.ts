import type { BuildingIconId } from "@/components/icons/EcosystemIcons";
import type { HUDIconId } from "@/components/icons/HUDIcons";

export interface Building {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  role: string;
  visualIdentity: string;
  features: string[];
  ctaLabel: string;
  mapPosition: { x: number; z: number };
  accentColor: string;
  iconId: BuildingIconId;
  height: number;
}

export const buildings: Building[] = [
  {
    id: "central-plaza",
    slug: "central-plaza",
    name: "Athlete Houze Central Plaza",
    tagline: "The nucleus of the athlete economy.",
    role: "Central Plaza is the connective heart of the campus — where brand, community, commerce, and culture converge. Every district routes through here, making it the primary touchpoint for athletes, partners, and investors entering the ecosystem.",
    visualIdentity:
      "Gold and white monogram architecture. Circular badge motifs, radial lighting, and premium plaza aesthetics inspired by luxury hotel lobbies and F1 paddock lounges.",
    features: [
      "Ecosystem hub and brand nucleus",
      "Cross-district navigation and identity layer",
      "Partner and investor welcome experience",
      "Live campus status and event programming",
      "Unified athlete profile gateway",
      "Premium merchandise and digital collectibles",
    ],
    ctaLabel: "Enter the Plaza",
    mapPosition: { x: 0, z: 0 },
    accentColor: "#c9a962",
    iconId: "central-plaza",
    height: 3.2,
  },
  {
    id: "monster-mastery",
    slug: "monster-mastery",
    name: "Monster Mastery Performance Center",
    tagline: "Where elite performance becomes repeatable mastery.",
    role: "The Performance Center houses Athlete Houze's flagship training methodology — translating raw talent into disciplined, measurable excellence through structured mastery systems.",
    visualIdentity:
      "Bold gold block geometry. Heavy industrial luxury with sharp edges, high-contrast lighting, and championship-grade visual weight.",
    features: [
      "Structured mastery progression systems",
      "Position-specific performance pathways",
      "Coach-led and AI-augmented training",
      "Biometric-integrated session tracking",
      "Competition readiness scoring",
      "Elite athlete certification tiers",
    ],
    ctaLabel: "Tour Performance Center",
    mapPosition: { x: -4, z: -3 },
    accentColor: "#d4af37",
    iconId: "monster-mastery",
    height: 2.4,
  },
  {
    id: "vanta-lab",
    slug: "vanta-lab",
    name: "Vanta Lab",
    tagline: "Athlete innovation forged in the dark.",
    role: "Vanta Lab is the R&D engine — prototyping next-generation athlete technology, wearables integration, and performance intelligence before it reaches the broader campus.",
    visualIdentity:
      "Electric blue chevron layers on deep carbon. Stealth-tech aesthetic with HUD readouts, lab-grade precision, and Iron Man workshop energy.",
    features: [
      "Performance tech prototyping",
      "Wearables and sensor integration",
      "AI coaching model development",
      "Athlete data science pipeline",
      "Beta feature incubation",
      "Partner technology sandbox",
    ],
    ctaLabel: "Explore the Lab",
    mapPosition: { x: 4, z: -3 },
    accentColor: "#00b4ff",
    iconId: "vanta-lab",
    height: 2.2,
  },
  {
    id: "gamespeed-arena",
    slug: "gamespeed-arena",
    name: "GameSpeed Arena",
    tagline: "Speed, competition, and game-day readiness.",
    role: "GameSpeed Arena simulates the intensity of competition — combining agility training, reaction systems, and sport-specific scenarios that bridge practice and performance.",
    visualIdentity:
      "Vibrant purple crosshair targeting. Arena lighting, competitive UI overlays, and PlayStation-grade interface design.",
    features: [
      "Speed and agility training modules",
      "Reaction and decision-making drills",
      "Sport-specific scenario simulation",
      "Leaderboards and competitive rankings",
      "Game-day readiness metrics",
      "Live event and showcase hosting",
    ],
    ctaLabel: "Enter the Arena",
    mapPosition: { x: -5, z: 2 },
    accentColor: "#8b5cf6",
    iconId: "gamespeed-arena",
    height: 2.0,
  },
  {
    id: "nilroster-tower",
    slug: "nilroster-tower",
    name: "NILRoster Tower",
    tagline: "Personal brand infrastructure for the modern athlete.",
    role: "NILRoster Tower elevates athlete identity — providing roster management, brand positioning, and NIL-ready portfolio tools that turn visibility into sustainable value.",
    visualIdentity:
      "Neon green vertical architecture. Tower silhouette, roster dashboards, and premium sports agency aesthetics.",
    features: [
      "Athlete roster and profile management",
      "NIL brand portfolio builder",
      "Social and media presence analytics",
      "Sponsorship matchmaking engine",
      "Content calendar orchestration",
      "Personal brand valuation metrics",
    ],
    ctaLabel: "View Roster Tower",
    mapPosition: { x: 5, z: 2 },
    accentColor: "#22c55e",
    iconId: "nilroster-tower",
    height: 2.8,
  },
  {
    id: "nil-base-ops",
    slug: "nil-base-ops",
    name: "NIL Base Operations",
    tagline: "The operational backbone of athlete commerce.",
    role: "NIL Base Operations handles the infrastructure layer — compliance, contracts, payments, and partner workflows that keep athlete business running at scale.",
    visualIdentity:
      "Cyan hexagonal network nodes. Command-center UI, interconnected systems, and enterprise-grade operational clarity.",
    features: [
      "NIL compliance and contract management",
      "Payment and revenue distribution",
      "Partner onboarding workflows",
      "Deal pipeline tracking",
      "Legal and eligibility guardrails",
      "Multi-athlete operations dashboard",
    ],
    ctaLabel: "See Operations Hub",
    mapPosition: { x: -3, z: 5 },
    accentColor: "#06b6d4",
    iconId: "nil-base-ops",
    height: 1.8,
  },
  {
    id: "secrets-academy",
    slug: "secrets-academy",
    name: "Secrets to Athleticism Academy",
    tagline: "Proprietary methodology. Institutional knowledge.",
    role: "The Academy codifies Athlete Houze's intellectual property — educational content, certification programs, and methodology that can scale across athletes, coaches, and partners.",
    visualIdentity:
      "Gold open-book symbolism. Academic prestige meets athletic excellence — warm gold tones with editorial layout sensibility.",
    features: [
      "Proprietary training methodology IP",
      "Coach and athlete certification programs",
      "On-demand educational content library",
      "Masterclass and mentorship pathways",
      "Knowledge licensing for partners",
      "Progressive curriculum architecture",
    ],
    ctaLabel: "Enter the Academy",
    mapPosition: { x: 3, z: 5 },
    accentColor: "#eab308",
    iconId: "secrets-academy",
    height: 2.1,
  },
  {
    id: "rex-recovery",
    slug: "rex-recovery",
    name: "Rex Recovery District",
    tagline: "Recovery as a competitive advantage.",
    role: "Rex Recovery District completes the athlete lifecycle — integrating wellness, recovery protocols, and longevity science to extend peak performance windows.",
    visualIdentity:
      "Emerald lotus geometry. Spa-luxury meets sports science — calming teal gradients with biometric wellness overlays.",
    features: [
      "Recovery protocol programming",
      "Sleep and wellness optimization",
      "Injury prevention analytics",
      "Longevity and load management",
      "Nutrition and hydration tracking",
      "Mind-body performance integration",
    ],
    ctaLabel: "Tour Recovery District",
    mapPosition: { x: 0, z: -5 },
    accentColor: "#10b981",
    iconId: "rex-recovery",
    height: 1.9,
  },
  {
    id: "iron-grid",
    slug: "iron-grid",
    name: "Iron Grid Studios",
    tagline: "Where athlete stories become media assets.",
    role: "Iron Grid Studios is the content and broadcast engine — producing media, managing production workflows, and distributing athlete narratives across platforms.",
    visualIdentity:
      "Orange-red IG monogram in a square frame. Broadcast control room energy, cinematic lighting, and premium production aesthetics.",
    features: [
      "Content production and studio access",
      "Live broadcast and streaming infrastructure",
      "Athlete documentary and highlight reels",
      "Brand content for NIL partners",
      "Multi-platform distribution pipeline",
      "Media asset management system",
    ],
    ctaLabel: "Enter the Studios",
    mapPosition: { x: 0, z: 5 },
    accentColor: "#f97316",
    iconId: "iron-grid",
    height: 2.3,
  },
];

export function getBuildingById(id: string): Building | undefined {
  return buildings.find((b) => b.id === id);
}

export interface HUDStat {
  id: HUDIconId;
  label: string;
  value: string;
  description: string;
}

export const hudStats: HUDStat[] = [
  {
    id: "performance",
    label: "DISTRICTS",
    value: "9",
    description: "Integrated performance verticals",
  },
  {
    id: "analytics",
    label: "REVENUE STACK",
    value: "Multi",
    description: "Vertical revenue architecture",
  },
  {
    id: "training",
    label: "INFRASTRUCTURE",
    value: "Elite",
    description: "Development systems layer",
  },
  {
    id: "recovery",
    label: "LIFECYCLE",
    value: "Full",
    description: "Train · recover · monetize",
  },
  {
    id: "education",
    label: "METHODOLOGY",
    value: "Proprietary",
    description: "Certifiable knowledge systems",
  },
  {
    id: "community",
    label: "NETWORK",
    value: "Global",
    description: "Athlete economy ecosystem",
  },
  {
    id: "partnerships",
    label: "NIL READY",
    value: "100%",
    description: "Brand partnership infrastructure",
  },
  {
    id: "achievement",
    label: "PLATFORM",
    value: "Category",
    description: "Defining athlete development",
  },
];
