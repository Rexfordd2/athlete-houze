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
    tagline: "The heart of the campus.",
    role: "Central Plaza connects every part of the campus. Athletes, partners, and investors start here. Brand, community, and growth meet in one place.",
    visualIdentity:
      "Gold and white monogram architecture. Circular badge motifs, radial lighting, and premium plaza aesthetics inspired by luxury hotel lobbies and F1 paddock lounges.",
    features: [
      "Campus hub and brand center",
      "Navigation across all campus areas",
      "Welcome experience for partners and investors",
      "Live campus status and events",
      "Unified athlete profile gateway",
      "Premium merch and digital collectibles",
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
    tagline: "Turn talent into repeatable skill.",
    role: "The Performance Center helps athletes build skill through structured training. Raw talent becomes disciplined, measurable progress.",
    visualIdentity:
      "Bold gold block geometry. Heavy industrial luxury with sharp edges, high-contrast lighting, and championship-grade visual weight.",
    features: [
      "Step-by-step skill progression",
      "Position-specific training paths",
      "Coach-led and smart-assisted workouts",
      "Session tracking with body data",
      "Game-ready scoring",
      "Elite athlete certification levels",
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
    tagline: "Where athlete tech gets built.",
    role: "Vanta Lab is the R&D hub. It tests new athlete tech, wearables, and performance tools before they roll out across campus.",
    visualIdentity:
      "Electric blue chevron layers on deep carbon. Stealth-tech aesthetic with HUD readouts, lab-grade precision, and Iron Man workshop energy.",
    features: [
      "Performance tech prototyping",
      "Wearables and sensor integration",
      "Smart coaching model development",
      "Athlete data science pipeline",
      "Beta feature testing",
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
    role: "GameSpeed Arena brings game-day intensity to training. Athletes work on agility, reaction, and sport-specific drills that bridge practice and performance.",
    visualIdentity:
      "Vibrant purple crosshair targeting. Arena lighting, competitive UI overlays, and PlayStation-grade interface design.",
    features: [
      "Speed and agility training",
      "Reaction and decision drills",
      "Sport-specific scenario practice",
      "Leaderboards and rankings",
      "Game-day readiness scores",
      "Live events and showcases",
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
    tagline: "Build a brand that gets noticed.",
    role: "NILRoster Tower helps athletes shape their identity. It offers roster tools, brand positioning, and NIL-ready portfolios that turn visibility into lasting value.",
    visualIdentity:
      "Neon green vertical architecture. Tower silhouette, roster dashboards, and premium sports agency aesthetics.",
    features: [
      "Athlete roster and profile management",
      "NIL brand portfolio builder",
      "Social and media analytics",
      "Sponsor matching tools",
      "Content calendar planning",
      "Personal brand value tracking",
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
    tagline: "The backbone of athlete business.",
    role: "NIL Base Operations handles the business side — compliance, contracts, payments, and partner workflows that keep athlete deals organized at scale.",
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
    tagline: "Proven methods. Shared knowledge.",
    role: "The Academy holds Athlete Houze training knowledge — courses, certifications, and methods that scale across athletes, coaches, and partners.",
    visualIdentity:
      "Gold open-book symbolism. Academic prestige meets athletic excellence — warm gold tones with editorial layout sensibility.",
    features: [
      "Proprietary training methods",
      "Coach and athlete certification programs",
      "On-demand educational content library",
      "Masterclass and mentorship paths",
      "Knowledge licensing for partners",
      "Step-by-step curriculum",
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
    name: "Rex Recovery Area",
    tagline: "Recovery as a competitive edge.",
    role: "Rex Recovery completes the athlete lifecycle. It brings together wellness, recovery plans, and longevity science to help athletes stay at their peak longer.",
    visualIdentity:
      "Emerald lotus geometry. Spa-luxury meets sports science — calming teal gradients with biometric wellness overlays.",
    features: [
      "Recovery program planning",
      "Sleep and wellness optimization",
      "Injury load and wellness tracking",
      "Longevity and load management",
      "Nutrition and hydration tracking",
      "Mind-body performance integration",
    ],
    ctaLabel: "Tour Recovery Area",
    mapPosition: { x: 0, z: -5 },
    accentColor: "#10b981",
    iconId: "rex-recovery",
    height: 1.9,
  },
  {
    id: "iron-grid",
    slug: "iron-grid",
    name: "Iron Grid Studios",
    tagline: "Where athlete stories become media.",
    role: "Iron Grid Studios is the content and broadcast hub. It produces media, runs production workflows, and shares athlete stories across platforms.",
    visualIdentity:
      "Orange-red IG monogram in a square frame. Broadcast control room energy, cinematic lighting, and premium production aesthetics.",
    features: [
      "Content production and studio access",
      "Live broadcast and streaming tools",
      "Athlete documentaries and highlight reels",
      "Brand content for NIL partners",
      "Multi-platform distribution",
      "Media asset management",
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
    label: "CAMPUS AREAS",
    value: "9",
    description: "Nine areas that work as one",
  },
  {
    id: "analytics",
    label: "BUSINESS MODEL",
    value: "B2C → B2B",
    description: "Athletes first, then schools and brands",
  },
  {
    id: "training",
    label: "MARKETS",
    value: "5",
    description: "Growing segments in sports today",
  },
  {
    id: "recovery",
    label: "LIFECYCLE",
    value: "Full-Stack",
    description: "Train · recover · build trusted momentum",
  },
  {
    id: "education",
    label: "METHODS",
    value: "Proprietary",
    description: "Certifiable training knowledge",
  },
  {
    id: "community",
    label: "STRUCTURE",
    value: "1 × Many",
    description: "One company, shared stakeholder momentum",
  },
  {
    id: "partnerships",
    label: "READINESS",
    value: "Growth Sprint",
    description: "Proof and opportunity-readiness tools",
  },
  {
    id: "achievement",
    label: "SEED ROUND",
    value: "~$300K",
    description: "Prove the model · build the campus",
  },
];
