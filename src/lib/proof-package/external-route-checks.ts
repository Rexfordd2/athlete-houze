import { containsUnsafePii, hasUnsafeGuaranteeLanguage } from "@/lib/demo/types";
import { containsSecretLeak, redactStringForLogs } from "@/lib/deployment";
import type { ExternalRouteCheckResult } from "./types";

export const EXTERNAL_DEMO_ROUTES = [
  { path: "/api/healthz", label: "Health check" },
  { path: "/demo", label: "Public demo" },
  { path: "/investor-package", label: "Investor package" },
  { path: "/dashboard", label: "Command center" },
  { path: "/dashboard/demo", label: "Demo readiness" },
  { path: "/dashboard/deployment", label: "Deployment readiness" },
  { path: "/dashboard/passport", label: "Athlete Passport" },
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
  if (hasUnsafeGuaranteeLanguage(body)) {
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

function extractWhatIsBuiltSection(body: string): string {
  const start = body.indexOf("What Is Built");
  if (start === -1) return "";
  const boundaries = [
    body.indexOf("Demo Walkthrough Data", start),
    body.indexOf("What Is Stubbed", start),
    body.indexOf("What Must Be Proven", start),
  ].filter((index) => index > start);
  const end =
    boundaries.length > 0 ? Math.min(...boundaries) : start + 2500;
  return body.slice(start, end);
}

function checkInvestorPackage(body: string): string[] {
  const blockers: string[] = [];
  const mentionsDemoData =
    /demo-seeded|walkthrough only|not real traction|demo walkthrough/i.test(body);

  if (mentionsDemoData) {
    if (!body.includes("Demo Walkthrough Data (Not Real Traction)")) {
      blockers.push("/investor-package: demo data not labeled as not real traction");
    }
    if (!body.includes("not presented as evidenced customer traction")) {
      blockers.push("/investor-package: missing demo traction disclaimer");
    }
  }

  const builtSection = extractWhatIsBuiltSection(body);
  if (/demo-seeded|walkthrough only|not real traction/i.test(builtSection)) {
    blockers.push("/investor-package: may promote demo data as real proof in What Is Built");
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
    if (typeof payload.appEnv !== "string") {
      blockers.push("/api/healthz: missing appEnv");
    }
    if (containsSecretLeak(payload)) {
      blockers.push("/api/healthz: JSON contains secret-like values");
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

  if (status === 200) {
    const common = checkCommonSafety(path, body);
    blockers.push(...common.blockers);
    warnings.push(...common.warnings);

    if (path === "/demo") {
      blockers.push(...checkDemoPage(body));
    }
    if (path === "/investor-package") {
      blockers.push(...checkInvestorPackage(body));
    }
    if (path === "/api/healthz") {
      blockers.push(...checkHealthz(body));
    }
  } else if (SAFE_REDIRECT_STATUSES.has(status)) {
    warnings.push(`${path}: returned redirect status ${status} (documented safe redirect)`);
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
