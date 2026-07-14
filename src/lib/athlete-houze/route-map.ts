import type { DemoRouteCard } from "./types";
import { SYSTEM_MODULES } from "./system-stack";

/** Landing routes derived from the canonical system stack. */
export const MVP_LANDING_ROUTES: DemoRouteCard[] = SYSTEM_MODULES.filter(
  (m) => m.href,
).map((m) => ({
  title: m.name,
  href: m.href!,
  description: `${m.role} — ${m.description}`,
  availability: m.availability,
  category:
    m.availability === "live"
      ? "works-now"
      : m.availability === "mock"
        ? "mocked"
        : "future-state",
}));

export const DEMO_HUB_ROUTES: DemoRouteCard[] = [
  {
    title: "Demo Hub",
    href: "/demo",
    description: "Founder walkthrough — what works, what is mocked, what needs DB.",
    availability: "live",
    category: "works-now",
  },
  {
    title: "Demo Walkthrough",
    href: "/demo/walkthrough",
    description:
      "Read-only route order, talk tracks, safety reminders, and feedback questions.",
    availability: "live",
    category: "works-now",
  },
  ...MVP_LANDING_ROUTES,
];

export const STATIC_MVP_ROUTE_PATHS = [
  "/",
  "/demo",
  "/demo/walkthrough",
  "/dashboard",
  "/dashboard/passport",
  "/dashboard/recruiter-map",
  "/ecosystem-demo",
  "/investors",
  "/investor-package",
  "/api/healthz",
] as const;

export const STATIC_MVP_ROUTE_COUNT = STATIC_MVP_ROUTE_PATHS.length;
