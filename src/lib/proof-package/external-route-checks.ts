import { containsUnsafePii, hasUnsafeGuaranteeLanguage } from "@/lib/demo/types";
import { containsBannedClaim } from "@/lib/athlete-houze/safety";
import { containsSecretLeak, redactStringForLogs } from "@/lib/deployment";
import type { ExternalRouteCheckResult } from "./types";
import {
  checkLegacyRecruiterMapSurface,
  findPublicSurfaceLeaks,
} from "./public-surface-safety";

export const EXTERNAL_DEMO_ROUTES = [
  { path: "/", label: "MVP landing" },
  { path: "/api/healthz", label: "Health check" },
  { path: "/football", label: "Football recruiting game plan" },
  { path: "/demo", label: "Public demo" },
  { path: "/demo/walkthrough", label: "Demo walkthrough guide" },
  { path: "/demo/contact-tools", label: "Demo contact tools" },
  { path: "/ecosystem-demo", label: "Ecosystem vision" },
  { path: "/investors", label: "Investor presentation" },
  { path: "/investor-package", label: "Investor package (legacy redirect)" },
  { path: "/dashboard/passport", label: "Athlete Passport" },
  { path: "/dashboard/recruiter-map", label: "Legacy Recruiter Map redirect" },
  { path: "/recruiting-board", label: "Recruiting Board alias redirect" },
  { path: "/dashboard/recruiting-board", label: "Recruiting Board Builder" },
  { path: "/dashboard/intelligence", label: "Intelligence hub" },
  { path: "/investor-deck", label: "Investor Deck" },
  { path: "/dashboard", label: "Command center" },
  { path: "/dashboard/demo", label: "Demo readiness" },
  { path: "/dashboard/deployment", label: "Deployment readiness" },
  { path: "/dashboard/pilot-proof", label: "Pilot Proof" },
  { path: "/dashboard/gtm-proof", label: "GTM Proof" },
] as const;

const SAFE_REDIRECT_STATUSES = new Set([301, 302, 307, 308]);

export function summarizeBodyForLogs(body: string): string {
  return `[${body.length} chars, redacted]`;
}

export function redactBodySnippet(body: string, maxLen = 120): string {
  const collapsed = body.replace(/\s+/g, " ").trim();
  const snippet = collapsed.slice(0, maxLen);
  return redactStringForLogs(snippet.length < collapsed.length ? `${snippet}…` : snippet);
}

function checkCommonSafety(path: string, body: string): { blockers: string[]; warnings: string[] } {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (containsSecretLeak(body)) {
    blockers.push(`${path}: response contains secret-like values`);
  }
  if (/DATABASE_URL\s*=/i.test(body)) {
    blockers.push(`${path}: response exposes DATABASE_URL`);
  }
  if (/\bsk-[a-zA-Z0-9]{10,}\b/.test(body)) {
    blockers.push(`${path}: response contains API key pattern`);
  }
  if (containsUnsafePii(body)) {
    blockers.push(`${path}: response contains raw contact info or PII`);
  }
  if (hasUnsafeGuaranteeLanguage(body) || containsBannedClaim(body)) {
    blockers.push(`${path}: response contains banned guarantee language`);
  }

  return { blockers, warnings };
}

function checkDemoPage(body: string): string[] {
  const blockers: string[] = [];
  if (!body.includes("The AI Growth Staff for the Modern Athlete")) {
    blockers.push("/demo: missing deck thesis headline");
  }
  if (!body.includes("Momentum, not magic")) {
    blockers.push("/demo: missing trust line");
  }
  return blockers;
}

function checkInvestorPresentation(body: string, path: string): string[] {
  const blockers: string[] = [];
  if (
    !body.includes("No invented revenue") &&
    !body.includes("Demo Walkthrough Data (Not Real Traction)")
  ) {
    blockers.push(`${path}: missing investor safety banner`);
  }
  if (!body.includes("not yet proven") && !body.includes("Not Real Traction")) {
    blockers.push(`${path}: missing not-yet-proven traction labeling`);
  }
  return blockers;
}

function checkContactToolsDemo(body: string): string[] {
  const blockers: string[] = [];
  if (!/\bDemo\b/i.test(body)) {
    blockers.push("/demo/contact-tools: missing Demo label");
  }
  if (!body.includes("human-reviewed") && !body.includes("human review")) {
    blockers.push("/demo/contact-tools: missing human-review safety copy");
  }
  if (/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(body)) {
    blockers.push("/demo/contact-tools: response contains phone number pattern");
  }
  return blockers;
}

function checkHealthz(body: string): string[] {
  const blockers: string[] = [];
  try {
    const payload = JSON.parse(body) as Record<string, unknown>;
    if (typeof payload.ok !== "boolean") {
      blockers.push("/api/healthz: missing ok boolean");
    }
    if (typeof payload.appMode !== "string" && typeof payload.appEnv !== "string") {
      blockers.push("/api/healthz: missing appMode or appEnv");
    }
    if (containsSecretLeak(payload)) {
      blockers.push("/api/healthz: JSON contains secret-like values");
    }
    const serialized = JSON.stringify(payload);
    if (/DATABASE_URL/i.test(serialized)) {
      blockers.push("/api/healthz: exposes DATABASE_URL");
    }
    if (/"athleteGraph"/i.test(serialized) || /"nodes"\s*:/.test(serialized)) {
      blockers.push("/api/healthz: exposes raw Athlete Graph JSON");
    }
  } catch {
    blockers.push("/api/healthz: response is not valid JSON");
  }
  return blockers;
}

export function analyzeExternalRouteContent(
  path: string,
  status: number,
  body: string,
): ExternalRouteCheckResult {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (status !== 200 && !SAFE_REDIRECT_STATUSES.has(status)) {
    blockers.push(`${path}: unexpected status ${status}`);
  }

  // Legacy Recruiter Map must redirect even when status is in the redirect set.
  blockers.push(...checkLegacyRecruiterMapSurface(path, status, body));

  if (status === 200) {
    const common = checkCommonSafety(path, body);
    blockers.push(...common.blockers);
    warnings.push(...common.warnings);
    blockers.push(...findPublicSurfaceLeaks(path, body));

    if (path === "/demo") {
      blockers.push(...checkDemoPage(body));
    }
    if (path === "/investors" || path === "/investor-package") {
      blockers.push(...checkInvestorPresentation(body, path));
    }
    if (path === "/demo/contact-tools") {
      blockers.push(...checkContactToolsDemo(body));
    }
    if (path === "/api/healthz") {
      blockers.push(...checkHealthz(body));
    }
    if (path === "/football") {
      if (/Fictional sample schools/i.test(body)) {
        blockers.push(
          `${path}: football lead magnet must not show fictional sample schools`,
        );
      }
    }
  } else if (SAFE_REDIRECT_STATUSES.has(status)) {
    warnings.push(`${path}: returned redirect status ${status} (documented safe redirect)`);
    if (path === "/dashboard/recruiter-map") {
      warnings.push(
        `${path}: legacy Recruiter Map path redirects to Recruiting Board (documented)`,
      );
    }
    if (path === "/recruiting-board") {
      warnings.push(
        `${path}: public Recruiting Board alias redirects to /dashboard/recruiting-board (documented)`,
      );
    }
    if (path === "/investor-package") {
      warnings.push(
        `${path}: legacy investor package path redirects to /investors (documented)`,
      );
    }
  }

  return {
    path,
    status,
    passed: blockers.length === 0,
    blockers,
    warnings,
  };
}

export async function fetchAndCheckExternalRoute(
  baseUrl: string,
  routePath: string,
): Promise<ExternalRouteCheckResult> {
  const url = new URL(routePath, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  try {
    const response = await fetch(url.toString(), {
      redirect: "manual",
      headers: { Accept: "text/html,application/json" },
    });
    const body = await response.text();
    return analyzeExternalRouteContent(routePath, response.status, body);
  } catch (err) {
    return {
      path: routePath,
      status: null,
      passed: false,
      blockers: [
        `${routePath}: fetch failed (${redactStringForLogs(err instanceof Error ? err.message : String(err))})`,
      ],
      warnings: [],
    };
  }
}
