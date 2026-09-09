import { RECRUITING_SAFETY_COPY } from "@/lib/recruiting-board/safety-gates";
import {
  isSafeRecruitingEnginePublicError,
  validateRecruitingEngineModeForRuntime,
} from "@/lib/recruiting-board/recruiting-engine-mode";
import type { ExternalRouteCheckResult } from "./types";
import {
  analyzeExternalRouteContent,
  redactBodySnippet,
} from "./external-route-checks";

export const RECRUITING_BOARD_EXTERNAL_QA_PATHS = [
  "/dashboard/recruiting-board",
  "/dashboard/recruiting-board/board",
  "/dashboard/recruiting-board/drafts",
  "/dashboard/recruiting-board/plan",
] as const;

const HYDRATION_ERROR_PATTERNS = [
  /Hydration failed/i,
  /Text content does not match server-rendered HTML/i,
  /There was an error while hydrating/i,
  /Minified React error #418/i,
  /Minified React error #425/i,
] as const;

const RECRUITING_BOARD_BANNED_UI_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: "run.py reference", pattern: /\brun\.py\b/i },
  { label: "contact lake reference", pattern: /contact[-_ ]lake/i },
  { label: "subprocess reference", pattern: /\bsubprocess\b/i },
  { label: "Python engine reference", pattern: /\bpython\s+run\.py\b/i },
  { label: "Python runtime leak", pattern: /\b(?:python3?|pip3?)\s+(?:run|install|-m)\b/i },
  { label: "engine root path", pattern: /football-contact-engine/i },
  { label: "CSV artifact reference", pattern: /\b(?:athlete_)?[a-z0-9_-]+\.csv\b/i },
  { label: "terminal command leak", pattern: /\b(?:npm run|tsx|spawn|child_process)\b/i },
  { label: "absolute file path", pattern: /(?:[A-Za-z]:\\|\/(?:Users|home|tmp|var)\/)/i },
  { label: "operator engine language", pattern: /\b(?:operator[- ]only|engine[- ]runner|weekly package dir)\b/i },
];

const OUTREACH_LINK_PATTERNS = [
  /href\s*=\s*["']mailto:/i,
  /href\s*=\s*["']tel:/i,
  /href\s*=\s*["']sms:/i,
  /href\s*=\s*["']smsto:/i,
] as const;

const MOBILE_OVERFLOW_RISK_PATTERNS = [
  /min-w-\[(?:1[2-9]\d{2,}|[2-9]\d{3,})px\]/i,
  /style\s*=\s*["'][^"']*width\s*:\s*(?:1[2-9]\d{2,}|[2-9]\d{3,})px/i,
] as const;

const EMPTY_STATE_MARKERS: Record<
  (typeof RECRUITING_BOARD_EXTERNAL_QA_PATHS)[number],
  RegExp[]
> = {
  "/dashboard/recruiting-board": [/Recruiting Board Builder/i, /Answer a few questions/i],
  "/dashboard/recruiting-board/board": [
    /Best 25 Board|Recruiting board sections|setup page|start page|Loading/i,
  ],
  "/dashboard/recruiting-board/drafts": [
    /Draft Center|Message Studio|Recruiting Message Studio|Recruiting board sections|start page|Loading/i,
  ],
  "/dashboard/recruiting-board/plan": [
    /Weekly Plan|Recruiting board sections|start page|Loading/i,
  ],
};

export interface RecruitingBoardQaOptions {
  requireDevSeed?: boolean;
  coachReviewEnabled?: boolean;
}

export interface RecruitingBoardDevSeedResult {
  sessionId: string;
  skipped: false;
}

export interface RecruitingBoardDevSeedSkipped {
  skipped: true;
  reason: string;
  status: number | null;
}

export type RecruitingBoardDevSeedOutcome =
  | RecruitingBoardDevSeedResult
  | RecruitingBoardDevSeedSkipped;

function stripNonVisibleHtml(body: string): string {
  return body
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
}

export function stripRecruitingBoardVisibleText(body: string): string {
  return stripNonVisibleHtml(body).replace(/\s+/g, " ").trim();
}

export function checkRecruitingBoardBannedUiLanguage(
  path: string,
  body: string,
): string[] {
  const visible = stripRecruitingBoardVisibleText(body);
  const blockers: string[] = [];

  for (const { label, pattern } of RECRUITING_BOARD_BANNED_UI_PATTERNS) {
    if (pattern.test(visible)) {
      blockers.push(`${path}: athlete-facing UI exposes ${label}`);
    }
  }

  return blockers;
}

function hasAutomatedOutreachActionCopy(visible: string): boolean {
  const patterns = [
    { pattern: /\bsend\s+email\b/i, negation: /\b(?:never|not)\s+$/i },
    { pattern: /\bsend\s+sms\b/i, negation: /\b(?:never|not)\s+$/i },
    { pattern: /\bsend\s+text\b/i, negation: /\b(?:never|not)\s+$/i },
    { pattern: /\bauto[-\s]?send\b/i, negation: /\bnot\s+$/i },
  ];

  for (const { pattern, negation } of patterns) {
    const match = pattern.exec(visible);
    if (!match || match.index == null) continue;
    const before = visible.slice(Math.max(0, match.index - 24), match.index);
    if (negation.test(before)) continue;
    return true;
  }

  return false;
}

export function checkRecruitingBoardOutreachLinks(path: string, body: string): string[] {
  const visible = stripRecruitingBoardVisibleText(body);
  const blockers: string[] = [];

  for (const pattern of OUTREACH_LINK_PATTERNS) {
    if (pattern.test(visible)) {
      blockers.push(`${path}: response contains blocked outreach link scheme`);
      break;
    }
  }

  if (hasAutomatedOutreachActionCopy(visible)) {
    blockers.push(`${path}: response contains automated outreach action copy`);
  }

  return blockers;
}

export function checkRecruitingBoardHydrationSignals(path: string, body: string): string[] {
  const blockers: string[] = [];
  for (const pattern of HYDRATION_ERROR_PATTERNS) {
    if (pattern.test(body)) {
      blockers.push(`${path}: hydration error marker detected in HTML`);
      break;
    }
  }
  return blockers;
}

export function checkRecruitingBoardMobileLayout(path: string, body: string): string[] {
  const visible = stripRecruitingBoardVisibleText(body);
  const blockers: string[] = [];

  if (!/overflow-x-hidden/i.test(visible)) {
    blockers.push(`${path}: missing overflow-x-hidden guard for mobile layout`);
  }

  for (const pattern of MOBILE_OVERFLOW_RISK_PATTERNS) {
    if (pattern.test(visible)) {
      blockers.push(`${path}: wide fixed-width layout may cause horizontal scroll`);
      break;
    }
  }

  return blockers;
}

export function checkRecruitingBoardSafetyBanner(path: string, body: string): string[] {
  const visible = stripRecruitingBoardVisibleText(body);
  const blockers: string[] = [];

  if (!visible.includes(RECRUITING_SAFETY_COPY.headline)) {
    blockers.push(`${path}: missing recruiting safety banner headline`);
  }
  if (!visible.includes(RECRUITING_SAFETY_COPY.draftRule)) {
    blockers.push(`${path}: missing draft-only safety copy`);
  }
  if (!visible.includes(RECRUITING_SAFETY_COPY.noGuarantee)) {
    blockers.push(`${path}: missing no-guarantee safety copy`);
  }
  if (!visible.includes(RECRUITING_SAFETY_COPY.verifyRule)) {
    blockers.push(`${path}: missing verify-before-outreach safety copy`);
  }

  return blockers;
}

export function checkRecruitingBoardEmptyState(
  path: (typeof RECRUITING_BOARD_EXTERNAL_QA_PATHS)[number],
  body: string,
): string[] {
  const visible = stripRecruitingBoardVisibleText(body);
  const markers = EMPTY_STATE_MARKERS[path];
  const matched = markers.some((pattern) => pattern.test(visible));

  if (!matched) {
    return [
      `${path}: empty-state copy missing (${markers.map((m) => m.source).join(", ")})`,
    ];
  }

  return [];
}

export function analyzeRecruitingBoardRouteContent(
  path: string,
  status: number,
  body: string,
  options?: { expectEmptyState?: boolean; expectSafetyBanner?: boolean },
): ExternalRouteCheckResult {
  const base = analyzeExternalRouteContent(path, status, body);
  const blockers = [...base.blockers];
  const warnings = [...base.warnings];

  if (status === 200) {
    blockers.push(...checkRecruitingBoardBannedUiLanguage(path, body));
    blockers.push(...checkRecruitingBoardOutreachLinks(path, body));
    blockers.push(...checkRecruitingBoardHydrationSignals(path, body));
    blockers.push(...checkRecruitingBoardMobileLayout(path, body));

    if (options?.expectSafetyBanner !== false) {
      blockers.push(...checkRecruitingBoardSafetyBanner(path, body));
    }

    if (options?.expectEmptyState) {
      if (
        RECRUITING_BOARD_EXTERNAL_QA_PATHS.includes(
          path as (typeof RECRUITING_BOARD_EXTERNAL_QA_PATHS)[number],
        )
      ) {
        blockers.push(
          ...checkRecruitingBoardEmptyState(
            path as (typeof RECRUITING_BOARD_EXTERNAL_QA_PATHS)[number],
            body,
          ),
        );
      }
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

export function isCoachReviewEnabledInHtml(body: string): boolean {
  const visible = stripRecruitingBoardVisibleText(body);
  if (/Coach review is internal-only/i.test(visible)) {
    return false;
  }
  return /Coach review/i.test(visible);
}

export async function fetchRecruitingBoardDevSeedSession(
  baseUrl: string,
): Promise<RecruitingBoardDevSeedOutcome> {
  const url = new URL("/api/recruiting-board/dev-seed", baseUrl);
  try {
    const response = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
    });
    const body = await response.text();

    if (!response.ok) {
      return {
        skipped: true,
        reason: `dev-seed unavailable (${response.status}: ${redactBodySnippet(body, 80)})`,
        status: response.status,
      };
    }

    let sessionId: string | undefined;
    try {
      const json = JSON.parse(body) as { sessionId?: string };
      sessionId = json.sessionId;
    } catch {
      return {
        skipped: true,
        reason: "dev-seed returned invalid JSON",
        status: response.status,
      };
    }

    if (!sessionId) {
      return {
        skipped: true,
        reason: "dev-seed response missing sessionId",
        status: response.status,
      };
    }

    return { sessionId, skipped: false };
  } catch (error) {
    return {
      skipped: true,
      reason: `dev-seed fetch failed (${error instanceof Error ? error.message : String(error)})`,
      status: null,
    };
  }
}

async function fetchRecruitingBoardRoute(
  baseUrl: string,
  path: string,
  options?: Parameters<typeof analyzeRecruitingBoardRouteContent>[3],
): Promise<{ result: ExternalRouteCheckResult; body: string }> {
  const url = new URL(path, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  try {
    const response = await fetch(url.toString(), {
      redirect: "manual",
      headers: { Accept: "text/html,application/json" },
    });
    const body = await response.text();
    return {
      body,
      result: analyzeRecruitingBoardRouteContent(path, response.status, body, options),
    };
  } catch (error) {
    return {
      body: "",
      result: {
        path,
        status: null,
        passed: false,
        blockers: [
          `${path}: fetch failed (${error instanceof Error ? error.message : String(error)})`,
        ],
        warnings: [],
      },
    };
  }
}

function analyzeRecruitingBoardSessionApi(
  path: string,
  status: number,
  body: string,
): ExternalRouteCheckResult {
  const base = analyzeRecruitingBoardRouteContent(path, status, body, {
    expectEmptyState: false,
    expectSafetyBanner: false,
  });
  const blockers = [...base.blockers];

  if (status === 200) {
    try {
      const payload = JSON.parse(body) as Record<string, unknown>;
      const serialized = JSON.stringify(payload);
      if (/best_email|parent_phone|guardian_phone|home_address/i.test(serialized)) {
        blockers.push(`${path}: session API exposes private contact fields`);
      }
      if (/mailto:|tel:|sms:/i.test(serialized)) {
        blockers.push(`${path}: session API exposes blocked outreach URLs`);
      }
    } catch {
      blockers.push(`${path}: session API response is not valid JSON`);
    }
  }

  return {
    path,
    status,
    passed: blockers.length === 0,
    blockers,
    warnings: base.warnings,
  };
}

export async function runRecruitingBoardExternalQa(
  baseUrl: string,
  options: RecruitingBoardQaOptions = {},
): Promise<ExternalRouteCheckResult[]> {
  const results: ExternalRouteCheckResult[] = [];

  for (const path of RECRUITING_BOARD_EXTERNAL_QA_PATHS) {
    const { result } = await fetchRecruitingBoardRoute(baseUrl, path, {
      expectEmptyState: true,
      expectSafetyBanner: true,
    });
    results.push(result);
  }

  const devSeed = await fetchRecruitingBoardDevSeedSession(baseUrl);
  if (devSeed.skipped) {
    const devSeedResult: ExternalRouteCheckResult = {
      path: "/api/recruiting-board/dev-seed",
      status: devSeed.status,
      passed: !options.requireDevSeed,
      blockers: options.requireDevSeed
        ? [`/api/recruiting-board/dev-seed: ${devSeed.reason}`]
        : [],
      warnings: options.requireDevSeed
        ? []
        : [`Recruiting board dev seed skipped — ${devSeed.reason}`],
    };
    results.push(devSeedResult);
    results.push(...runRecruitingEngineModeSafetyQa());
    results.push(...(await runLiveRecruitingEngineExternalQa()));
    return results;
  }

  results.push({
    path: "/api/recruiting-board/dev-seed",
    status: 200,
    passed: true,
    blockers: [],
    warnings: [],
  });

  const sessionQuery = `session=${encodeURIComponent(devSeed.sessionId)}`;
  const seededRoutes = [
    `/dashboard/recruiting-board/board?${sessionQuery}`,
    `/dashboard/recruiting-board/drafts?${sessionQuery}`,
    `/dashboard/recruiting-board/plan?${sessionQuery}`,
  ] as const;

  let coachReviewEnabled = options.coachReviewEnabled;
  for (const path of seededRoutes) {
    const { result, body } = await fetchRecruitingBoardRoute(baseUrl, path, {
      expectEmptyState: false,
      expectSafetyBanner: true,
    });
    results.push(result);

    if (coachReviewEnabled === undefined && result.status === 200) {
      coachReviewEnabled = isCoachReviewEnabledInHtml(body);
    }
  }

  const sessionApiPath = `/api/recruiting-board/${devSeed.sessionId}`;
  try {
    const response = await fetch(
      new URL(sessionApiPath, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`).toString(),
      { headers: { Accept: "application/json" } },
    );
    const body = await response.text();
    results.push(analyzeRecruitingBoardSessionApi(sessionApiPath, response.status, body));
  } catch (error) {
    results.push({
      path: sessionApiPath,
      status: null,
      passed: false,
      blockers: [
        `${sessionApiPath}: fetch failed (${error instanceof Error ? error.message : String(error)})`,
      ],
      warnings: [],
    });
  }

  if (coachReviewEnabled) {
    const reviewPath = `/dashboard/recruiting-board/review/${encodeURIComponent(devSeed.sessionId)}`;
    const { result } = await fetchRecruitingBoardRoute(baseUrl, reviewPath, {
      expectEmptyState: false,
      expectSafetyBanner: true,
    });
    results.push(result);
  } else {
    results.push({
      path: "/dashboard/recruiting-board/review/[sessionId]",
      status: null,
      passed: true,
      blockers: [],
      warnings: ["Coach review route skipped — NEXT_PUBLIC_ENABLE_COACH_REVIEW is not enabled"],
    });
  }

  results.push(...runRecruitingEngineModeSafetyQa());
  results.push(...(await runLiveRecruitingEngineExternalQa()));

  return results;
}

/**
 * In-process engine mode contracts — no live Python / HTTP required.
 * Covers missing external config and production local-engine block.
 */
export function runRecruitingEngineModeSafetyQa(): ExternalRouteCheckResult[] {
  const results: ExternalRouteCheckResult[] = [];

  const missingUrl = validateRecruitingEngineModeForRuntime("external", {
    RECRUITING_ENGINE_MODE: "external",
  });
  const missingUrlBlockers: string[] = [];
  if (!missingUrl || missingUrl.internal_error_code !== "RECRUITING_ENGINE_EXTERNAL_URL_MISSING") {
    missingUrlBlockers.push(
      "engine-mode: missing external URL did not return RECRUITING_ENGINE_EXTERNAL_URL_MISSING",
    );
  } else if (!isSafeRecruitingEnginePublicError(missingUrl.public_error)) {
    missingUrlBlockers.push(
      "engine-mode: missing external URL public error is not athlete-safe",
    );
  }
  results.push({
    path: "engine-mode:external-missing-url",
    status: null,
    passed: missingUrlBlockers.length === 0,
    blockers: missingUrlBlockers,
    warnings: [],
  });

  const missingToken = validateRecruitingEngineModeForRuntime("external", {
    RECRUITING_ENGINE_MODE: "external",
    RECRUITING_ENGINE_SERVICE_URL: "https://engine.example-preview.workers.dev",
  });
  const missingTokenBlockers: string[] = [];
  if (
    !missingToken ||
    missingToken.internal_error_code !== "RECRUITING_ENGINE_EXTERNAL_TOKEN_MISSING"
  ) {
    missingTokenBlockers.push(
      "engine-mode: missing external token did not return RECRUITING_ENGINE_EXTERNAL_TOKEN_MISSING",
    );
  } else if (!isSafeRecruitingEnginePublicError(missingToken.public_error)) {
    missingTokenBlockers.push(
      "engine-mode: missing external token public error is not athlete-safe",
    );
  }
  results.push({
    path: "engine-mode:external-missing-token",
    status: null,
    passed: missingTokenBlockers.length === 0,
    blockers: missingTokenBlockers,
    warnings: [],
  });

  const placeholderUrl = validateRecruitingEngineModeForRuntime("external", {
    RECRUITING_ENGINE_MODE: "external",
    RECRUITING_ENGINE_SERVICE_URL: "https://engine-preview.invalid",
    RECRUITING_ENGINE_SERVICE_TOKEN: "token",
  });
  const placeholderBlockers: string[] = [];
  if (
    !placeholderUrl ||
    placeholderUrl.internal_error_code !== "RECRUITING_ENGINE_EXTERNAL_URL_MISSING"
  ) {
    placeholderBlockers.push(
      "engine-mode: placeholder .invalid URL did not return RECRUITING_ENGINE_EXTERNAL_URL_MISSING",
    );
  }
  results.push({
    path: "engine-mode:external-placeholder-url",
    status: null,
    passed: placeholderBlockers.length === 0,
    blockers: placeholderBlockers,
    warnings: [],
  });

  const localBlocked = validateRecruitingEngineModeForRuntime(
    "local",
    { RECRUITING_ENGINE_MODE: "local", APP_ENV: "production" },
    { resolveAppEnv: () => "production" },
  );
  const localBlockers: string[] = [];
  if (
    !localBlocked ||
    localBlocked.internal_error_code !== "RECRUITING_ENGINE_LOCAL_BLOCKED_IN_PRODUCTION"
  ) {
    localBlockers.push(
      "engine-mode: production local mode did not return RECRUITING_ENGINE_LOCAL_BLOCKED_IN_PRODUCTION",
    );
  } else if (!isSafeRecruitingEnginePublicError(localBlocked.public_error)) {
    localBlockers.push(
      "engine-mode: production local-block public error is not athlete-safe",
    );
  }
  results.push({
    path: "engine-mode:production-local-blocked",
    status: null,
    passed: localBlockers.length === 0,
    blockers: localBlockers,
    warnings: [],
  });

  return results;
}

const LIVE_QA_SAMPLE_REQUEST = {
  athlete_id: "web-athlete-external-qa",
  sport: "football",
  position: "WR",
  grad_year: "2027",
  current_level: "high_school",
  desired_levels: ["college_fcs"],
  states_regions: ["TX"],
  country_preference: "US",
  football_type: "tackle",
  urgency: "medium",
} as const;

const LIVE_QA_POLL_INTERVAL_MS = 2_000;
const LIVE_QA_MAX_WAIT_MS = 10 * 60 * 1_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Optional live external engine job. Skipped unless LIVE_RECRUITING_ENGINE_QA=true.
 * Does not require local Python — talks to RECRUITING_ENGINE_SERVICE_URL.
 */
export async function runLiveRecruitingEngineExternalQa(
  options: {
    enabled?: boolean;
    serviceUrl?: string | null;
    serviceToken?: string | null;
    fetchImpl?: typeof fetch;
    pollIntervalMs?: number;
    maxWaitMs?: number;
  } = {},
): Promise<ExternalRouteCheckResult[]> {
  const enabled =
    options.enabled ?? process.env.LIVE_RECRUITING_ENGINE_QA === "true";

  if (!enabled) {
    return [
      {
        path: "live-recruiting-engine",
        status: null,
        passed: true,
        blockers: [],
        warnings: [
          "Live recruiting engine QA skipped — set LIVE_RECRUITING_ENGINE_QA=true with RECRUITING_ENGINE_SERVICE_URL/TOKEN to enable",
        ],
      },
    ];
  }

  const serviceUrl = (
    options.serviceUrl === undefined
      ? process.env.RECRUITING_ENGINE_SERVICE_URL ?? ""
      : options.serviceUrl ?? ""
  )
    .trim()
    .replace(/\/+$/, "");
  const serviceToken = (
    options.serviceToken === undefined
      ? process.env.RECRUITING_ENGINE_SERVICE_TOKEN ?? ""
      : options.serviceToken ?? ""
  ).trim();
  const fetchImpl = options.fetchImpl ?? fetch;
  const pollIntervalMs = options.pollIntervalMs ?? LIVE_QA_POLL_INTERVAL_MS;
  const maxWaitMs = options.maxWaitMs ?? LIVE_QA_MAX_WAIT_MS;

  if (!serviceUrl || !serviceToken) {
    return [
      {
        path: "live-recruiting-engine",
        status: null,
        passed: false,
        blockers: [
          "LIVE_RECRUITING_ENGINE_QA=true but RECRUITING_ENGINE_SERVICE_URL and/or RECRUITING_ENGINE_SERVICE_TOKEN are missing",
        ],
        warnings: [],
      },
    ];
  }

  const authHeaders = {
    Authorization: `Bearer ${serviceToken}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  try {
    const healthResponse = await fetchImpl(`${serviceUrl}/health`, {
      headers: { Accept: "application/json" },
    });
    const healthBody = await healthResponse.text();
    if (!healthResponse.ok) {
      return [
        {
          path: "live-recruiting-engine:/health",
          status: healthResponse.status,
          passed: false,
          blockers: [
            `live engine health failed (${healthResponse.status}: ${redactBodySnippet(healthBody)})`,
          ],
          warnings: [],
        },
      ];
    }
    if (/token|SECRET|stack|traceback|workRoot|engineRoot/i.test(healthBody)) {
      return [
        {
          path: "live-recruiting-engine:/health",
          status: healthResponse.status,
          passed: false,
          blockers: ["live engine /health response leaked secrets or technical paths"],
          warnings: [],
        },
      ];
    }

    const createResponse = await fetchImpl(`${serviceUrl}/recruiting-engine/jobs`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify(LIVE_QA_SAMPLE_REQUEST),
    });
    const createBody = await createResponse.text();
    if (!createResponse.ok) {
      return [
        {
          path: "live-recruiting-engine:create-job",
          status: createResponse.status,
          passed: false,
          blockers: [
            `live engine create job failed (${createResponse.status}: ${redactBodySnippet(createBody)})`,
          ],
          warnings: [],
        },
      ];
    }

    let jobId: string | undefined;
    try {
      const parsed = JSON.parse(createBody) as { external_job_id?: string };
      jobId = parsed.external_job_id;
    } catch {
      return [
        {
          path: "live-recruiting-engine:create-job",
          status: createResponse.status,
          passed: false,
          blockers: ["live engine create job returned invalid JSON"],
          warnings: [],
        },
      ];
    }

    if (!jobId) {
      return [
        {
          path: "live-recruiting-engine:create-job",
          status: createResponse.status,
          passed: false,
          blockers: ["live engine create job missing external_job_id"],
          warnings: [],
        },
      ];
    }

    const startedAt = Date.now();
    let terminalStatus: string | null = null;
    let lastStatusBody = "";

    while (Date.now() - startedAt < maxWaitMs) {
      const statusResponse = await fetchImpl(
        `${serviceUrl}/recruiting-engine/jobs/${encodeURIComponent(jobId)}`,
        { headers: authHeaders },
      );
      lastStatusBody = await statusResponse.text();
      if (!statusResponse.ok) {
        return [
          {
            path: "live-recruiting-engine:poll",
            status: statusResponse.status,
            passed: false,
            blockers: [
              `live engine status poll failed (${statusResponse.status}: ${redactBodySnippet(lastStatusBody)})`,
            ],
            warnings: [],
          },
        ];
      }

      let status: string | undefined;
      try {
        status = (JSON.parse(lastStatusBody) as { status?: string }).status;
      } catch {
        return [
          {
            path: "live-recruiting-engine:poll",
            status: statusResponse.status,
            passed: false,
            blockers: ["live engine status response was not valid JSON"],
            warnings: [],
          },
        ];
      }

      if (status === "completed" || status === "failed") {
        terminalStatus = status;
        break;
      }

      await sleep(pollIntervalMs);
    }

    if (!terminalStatus) {
      return [
        {
          path: "live-recruiting-engine:poll",
          status: null,
          passed: false,
          blockers: ["live engine job timed out before completion"],
          warnings: [],
        },
      ];
    }

    if (terminalStatus === "failed") {
      const publicErrorMatch = /"public_error"\s*:\s*"([^"]+)"/.exec(lastStatusBody);
      const publicError = publicErrorMatch?.[1] ?? "";
      if (publicError && !isSafeRecruitingEnginePublicError(publicError)) {
        return [
          {
            path: "live-recruiting-engine:job-failed",
            status: 200,
            passed: false,
            blockers: ["live engine failure public_error is not athlete-safe"],
            warnings: [],
          },
        ];
      }
      return [
        {
          path: "live-recruiting-engine:job-failed",
          status: 200,
          passed: false,
          blockers: [
            `live engine job failed${publicError ? `: ${publicError}` : ""}`,
          ],
          warnings: [],
        },
      ];
    }

    const resultResponse = await fetchImpl(
      `${serviceUrl}/recruiting-engine/jobs/${encodeURIComponent(jobId)}/result`,
      { headers: authHeaders },
    );
    const resultBody = await resultResponse.text();
    if (!resultResponse.ok) {
      return [
        {
          path: "live-recruiting-engine:result",
          status: resultResponse.status,
          passed: false,
          blockers: [
            `live engine result fetch failed (${resultResponse.status}: ${redactBodySnippet(resultBody)})`,
          ],
          warnings: [],
        },
      ];
    }

    const resultBlockers: string[] = [];
    if (/best_email|parent_phone|guardian_phone|home_address|mailto:|tel:|sms:/i.test(resultBody)) {
      resultBlockers.push("live engine result exposes private contact or outreach schemes");
    }
    if (/stack|traceback|run\.py|contact[-_ ]lake|football-contact-engine/i.test(resultBody)) {
      resultBlockers.push("live engine result exposes technical engine metadata");
    }
    try {
      const parsed = JSON.parse(resultBody) as {
        best_25_targets?: unknown[];
      };
      if (!Array.isArray(parsed.best_25_targets) || parsed.best_25_targets.length === 0) {
        resultBlockers.push("live engine result missing best_25_targets");
      }
    } catch {
      resultBlockers.push("live engine result is not valid JSON");
    }

    return [
      {
        path: "live-recruiting-engine",
        status: resultResponse.status,
        passed: resultBlockers.length === 0,
        blockers: resultBlockers,
        warnings: [],
      },
    ];
  } catch (error) {
    return [
      {
        path: "live-recruiting-engine",
        status: null,
        passed: false,
        blockers: [
          `live engine QA failed (${error instanceof Error ? error.message : String(error)})`,
        ],
        warnings: [],
      },
    ];
  }
}
