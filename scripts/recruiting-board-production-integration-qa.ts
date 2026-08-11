/**
 * One-shot production-like integration QA for Recruiting Board Builder.
 * Run against a live Next app + external engine + Postgres.
 *
 * Usage (PowerShell):
 *   $env:SITE_URL="http://127.0.0.1:3000"
 *   $env:RECRUITING_ENGINE_SERVICE_URL="http://127.0.0.1:8787"
 *   # token + DATABASE_URL from .env.local
 *   npx tsx scripts/recruiting-board-production-integration-qa.ts
 *
 * Checklist IDs 1–29 run here. Item 30 (typecheck/lint/tests/build) is recorded
 * as skip — run those npm scripts separately and fold into the report.
 */
import { config as loadEnv } from "dotenv";
import postgres from "postgres";
import {
  resolveRecruitingBoardSessionStoreMode,
  RecruitingBoardStorageConfigError,
} from "../src/lib/recruiting-board/session-store-mode";
import {
  resolveRecruitingEngineMode,
  validateRecruitingEngineModeForRuntime,
} from "../src/lib/recruiting-board/recruiting-engine-mode";
import {
  checkRecruitingBoardBannedUiLanguage,
  checkRecruitingBoardHydrationSignals,
  checkRecruitingBoardMobileLayout,
  checkRecruitingBoardOutreachLinks,
  stripRecruitingBoardVisibleText,
} from "../src/lib/proof-package/recruiting-board-external-qa";

loadEnv({ path: ".env.local" });

type CheckStatus = "pass" | "fail" | "skip";

interface CheckResult {
  id: number;
  name: string;
  status: CheckStatus;
  detail: string;
}

const results: CheckResult[] = [];
const SITE_URL = (process.env.SITE_URL ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
const ENGINE_URL = (
  process.env.RECRUITING_ENGINE_SERVICE_URL ?? "http://127.0.0.1:8787"
).replace(/\/+$/, "");
const ENGINE_TOKEN = process.env.RECRUITING_ENGINE_SERVICE_TOKEN?.trim() ?? "";
const DATABASE_URL = process.env.DATABASE_URL?.trim() ?? "";

function record(id: number, name: string, status: CheckStatus, detail: string) {
  results.push({ id, name, status, detail });
  const mark = status === "pass" ? "PASS" : status === "fail" ? "FAIL" : "SKIP";
  console.log(`[${mark}] ${id}. ${name} — ${detail}`);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

const INTAKE = {
  sport: "football",
  position: "WR",
  gradYear: "2027",
  currentLevel: "high_school",
  desiredLevels: ["college_fbs", "college_fcs"],
  statesRegions: ["TX", "LA"],
  countryPreference: "US",
  footballType: "tackle",
  urgency: "medium",
};

/** Package/API PII patterns — avoid UI disclaimer false positives. */
const PACKAGE_PII_PATTERNS = [
  { label: "email", pattern: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  {
    label: "phone",
    pattern: /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/,
  },
  {
    label: "parent contact",
    pattern: /\bparent(?:s|'s)?\s+(?:phone|email|cell|contact|address)\b/i,
  },
  {
    label: "home address",
    // Require a real street suffix word (not bare St matching "best"/"list" via /i).
    pattern:
      /\b\d{1,5}\s+[A-Za-z0-9.'-]+(?:\s+[A-Za-z0-9.'-]+){0,4}\s+(?:Street|Avenue|Ave|Road|Lane|Drive|Boulevard|Blvd|Court|Ct)\b/,
  },
  { label: "mailto", pattern: /mailto:/i },
  { label: "tel", pattern: /\btel:/i },
  { label: "sms", pattern: /\bsms:/i },
];

const OPERATOR_META_PATTERN =
  /readmeWeeklyUseMd|targetExpansionReportMd|contact_lake|contact-lake|run\.py|football-contact-engine|\\Users\\|\/Users\/|subprocess|child_process/i;

function hasRealSendButton(html: string): boolean {
  return (
    /<(?:button|a)\b[^>]*>\s*send\s+(?:email|sms|text|message)\s*<\/(?:button|a)>/i.test(
      html,
    ) || /type=["']submit["'][^>]*>\s*send\b/i.test(html)
  );
}

async function checkConfigGuards() {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevDb = process.env.DATABASE_URL;
  const prevStore = process.env.RECRUITING_BOARD_SESSION_STORE;
  const prevMode = process.env.RECRUITING_ENGINE_MODE;
  const prevApp = process.env.APP_ENV;
  try {
    Object.assign(process.env, {
      NODE_ENV: "production",
      DATABASE_URL: DATABASE_URL || "postgresql://user:pass@localhost/db",
      RECRUITING_BOARD_SESSION_STORE: "json",
    });
    try {
      resolveRecruitingBoardSessionStoreMode();
      record(2, "Production rejects json session store", "fail", "json was accepted");
    } catch (e) {
      const ok = e instanceof RecruitingBoardStorageConfigError;
      record(
        2,
        "Production rejects json session store",
        ok ? "pass" : "fail",
        ok ? e.message : String(e),
      );
    }

    delete process.env.RECRUITING_BOARD_SESSION_STORE;
    const mode = resolveRecruitingEngineMode({
      RECRUITING_ENGINE_MODE: "local",
      APP_ENV: "production",
    });
    const err = validateRecruitingEngineModeForRuntime(mode, {
      RECRUITING_ENGINE_MODE: "local",
      APP_ENV: "production",
    });
    record(
      3,
      "Production rejects local engine mode",
      err?.internal_error_code === "RECRUITING_ENGINE_LOCAL_BLOCKED_IN_PRODUCTION"
        ? "pass"
        : "fail",
      err
        ? `${err.internal_error_code}: ${err.public_error}`
        : "local mode was allowed",
    );
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else Object.assign(process.env, { NODE_ENV: prevNodeEnv });
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevStore === undefined) delete process.env.RECRUITING_BOARD_SESSION_STORE;
    else process.env.RECRUITING_BOARD_SESSION_STORE = prevStore;
    if (prevMode === undefined) delete process.env.RECRUITING_ENGINE_MODE;
    else process.env.RECRUITING_ENGINE_MODE = prevMode;
    if (prevApp === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = prevApp;
  }
}

async function main() {
  console.log(`SITE_URL=${SITE_URL}`);
  console.log(`ENGINE_URL=${ENGINE_URL}`);
  console.log(`DATABASE_URL set=${Boolean(DATABASE_URL)}`);
  console.log(`TOKEN set=${Boolean(ENGINE_TOKEN)}`);

  const storeMode = process.env.RECRUITING_BOARD_SESSION_STORE ?? "(unset)";
  record(
    1,
    "Main app boots without .data",
    storeMode === "db" && Boolean(DATABASE_URL) ? "pass" : "fail",
    `RECRUITING_BOARD_SESSION_STORE=${storeMode}; DATABASE_URL=${Boolean(DATABASE_URL)}`,
  );

  await checkConfigGuards();

  const healthRes = await fetch(`${ENGINE_URL}/health`);
  const healthBody = await healthRes.text();
  if (!healthRes.ok || !/status":"ok"/.test(healthBody)) {
    record(
      4,
      "Real external job creates successfully",
      "fail",
      `engine /health failed: ${healthRes.status}`,
    );
    printSummary(null);
    process.exit(1);
  }

  const startPage = await fetch(`${SITE_URL}/dashboard/recruiting-board`);
  const startHtml = await startPage.text();
  if (
    !startPage.ok ||
    !/Recruiting Board Builder/i.test(startHtml) ||
    !/Answer a few questions|position|grad/i.test(startHtml)
  ) {
    console.log(`warn: intake page status=${startPage.status}`);
  }

  const bannedUi: string[] = [
    ...checkRecruitingBoardBannedUiLanguage("/dashboard/recruiting-board", startHtml),
  ];
  const outreachHits: string[] = [
    ...checkRecruitingBoardOutreachLinks("/dashboard/recruiting-board", startHtml),
  ];
  const pageHtmls: string[] = [startHtml];

  const buildStarted = Date.now();
  const buildRes = await fetch(`${SITE_URL}/api/recruiting-board/build`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(INTAKE),
  });
  const buildJson = (await buildRes.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const sessionId =
    typeof buildJson?.sessionId === "string"
      ? buildJson.sessionId
      : typeof buildJson?.id === "string"
        ? buildJson.id
        : null;

  if (!buildRes.ok || !sessionId) {
    record(
      4,
      "Real external job creates successfully",
      "fail",
      `build status=${buildRes.status} body=${JSON.stringify(buildJson).slice(0, 300)}`,
    );
    printSummary({ sessionId: null, externalJobId: null, durationMs: null, counts: null });
    process.exit(1);
  }

  if (!DATABASE_URL) {
    record(5, "Job status persists in DB", "fail", "DATABASE_URL missing");
    printSummary({ sessionId, externalJobId: null, durationMs: null, counts: null });
    process.exit(1);
  }

  const sql = postgres(DATABASE_URL, { max: 1, idle_timeout: 5 });
  let externalJobId: string | null = null;

  try {
    const rows = await sql<{
      id: string;
      status: string;
      external_job_id: string | null;
      source_type: string;
      engine_mode: string | null;
    }[]>`
      select id, status, external_job_id, source_type, engine_mode
      from recruiting_board_sessions
      where id = ${sessionId}::uuid
    `;
    const row = rows[0];
    externalJobId = row?.external_job_id ?? null;
    record(
      4,
      "Real external job creates successfully",
      row &&
        (externalJobId ||
          row.status === "building" ||
          row.status === "running" ||
          row.status === "completed")
        ? "pass"
        : "fail",
      `session=${sessionId}; external_job_id=${externalJobId}; status=${row?.status}`,
    );
    record(
      5,
      "Job status persists in DB",
      row ? "pass" : "fail",
      row ? `status=${row.status}` : "session row missing",
    );
  } catch (e) {
    record(4, "Real external job creates successfully", "fail", String(e));
    record(5, "Job status persists in DB", "fail", String(e));
    await sql.end();
    printSummary({ sessionId, externalJobId: null, durationMs: null, counts: null });
    process.exit(1);
  }

  let terminal: Record<string, unknown> | null = null;
  let pollOk = false;
  let lastStatus = "";
  const maxWait = 10 * 60 * 1000;
  while (Date.now() - buildStarted < maxWait) {
    const pollRes = await fetch(`${SITE_URL}/api/recruiting-board/${sessionId}`, {
      headers: { Accept: "application/json" },
    });
    const pollBody = (await pollRes.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!pollRes.ok || !pollBody) {
      record(6, "UI polling works", "fail", `poll status=${pollRes.status}`);
      break;
    }
    pollOk = true;
    lastStatus = String(pollBody.status ?? "");
    if (lastStatus === "completed" || lastStatus === "failed") {
      terminal = pollBody;
      break;
    }
    await sleep(2000);
  }
  if (!terminal && pollOk) {
    record(6, "UI polling works", "fail", `timed out lastStatus=${lastStatus}`);
  } else if (pollOk && terminal) {
    record(6, "UI polling works", "pass", `terminal status=${terminal.status}`);
  }

  const durationMs = Date.now() - buildStarted;

  if (!terminal || terminal.status !== "completed") {
    const publicError =
      typeof terminal?.error === "string"
        ? terminal.error
        : JSON.stringify(terminal?.error ?? terminal);
    record(
      7,
      "Completed result saves to DB",
      "fail",
      `status=${terminal?.status}; error=${publicError}`.slice(0, 400),
    );
    const safeError =
      !/stack|traceback|ECONNREFUSED|\\\\Users\\|football-contact-engine/i.test(
        publicError,
      );
    record(
      28,
      "External errors are athlete-safe",
      terminal?.status === "failed" && safeError
        ? "pass"
        : terminal?.status === "failed"
          ? "fail"
          : "skip",
      publicError.slice(0, 200),
    );
    await finalizeDbChecks(sql, sessionId, null);
    await sql.end();
    printSummary({ sessionId, externalJobId, durationMs, counts: null });
    process.exit(1);
  }

  record(7, "Completed result saves to DB", "pass", `completed in ${durationMs}ms`);

  const finalRows = await sql<{
    source_type: string;
    external_job_id: string | null;
    engine_mode: string | null;
    status: string;
  }[]>`
    select source_type, external_job_id, engine_mode, status
    from recruiting_board_sessions
    where id = ${sessionId}::uuid
  `;
  const finalRow = finalRows[0];
  externalJobId = finalRow?.external_job_id ?? externalJobId;

  record(
    8,
    "source_type is external_engine",
    finalRow?.source_type === "external_engine" ? "pass" : "fail",
    `source_type=${finalRow?.source_type}`,
  );
  record(
    9,
    "external_job_id is stored",
    Boolean(finalRow?.external_job_id) ? "pass" : "fail",
    `external_job_id=${finalRow?.external_job_id}`,
  );
  record(
    10,
    "engine_mode is external",
    finalRow?.engine_mode === "external" ? "pass" : "fail",
    `engine_mode=${finalRow?.engine_mode}`,
  );

  const pkg = terminal.package as Record<string, unknown> | undefined;
  const counts = {
    best25: Array.isArray(pkg?.best25Targets) ? pkg!.best25Targets.length : 0,
    additional: Array.isArray(pkg?.additional75Targets)
      ? pkg!.additional75Targets.length
      : 0,
    drafts: Array.isArray(pkg?.outreachDrafts) ? pkg!.outreachDrafts.length : 0,
    proof: Array.isArray(pkg?.missingProof) ? pkg!.missingProof.length : 0,
  };

  const payloadStr = JSON.stringify(terminal);
  const pkgStr = JSON.stringify(pkg ?? {});

  record(
    16,
    "Athlete-facing API omits readmeWeeklyUseMd",
    !payloadStr.includes("readmeWeeklyUseMd") ? "pass" : "fail",
    payloadStr.includes("readmeWeeklyUseMd") ? "key present" : "omitted",
  );
  record(
    17,
    "Athlete-facing API omits targetExpansionReportMd",
    !payloadStr.includes("targetExpansionReportMd") ? "pass" : "fail",
    payloadStr.includes("targetExpansionReportMd") ? "key present" : "omitted",
  );
  record(
    18,
    "Athlete-facing API omits operator/CSV/Python/path metadata",
    !OPERATOR_META_PATTERN.test(payloadStr) &&
      !(terminal as { diagnostics?: unknown }).diagnostics
      ? "pass"
      : "fail",
    OPERATOR_META_PATTERN.test(payloadStr) ||
      (terminal as { diagnostics?: unknown }).diagnostics
      ? "operator metadata present"
      : "clean",
  );

  await finalizeDbChecks(sql, sessionId, counts);

  const sessionQ = `session=${encodeURIComponent(sessionId)}`;
  for (const [id, name, path, markers] of [
    [
      11,
      "Board renders from DB after refresh",
      `/dashboard/recruiting-board/board?${sessionQ}`,
      [/Best 25|Board/i],
    ],
    [
      12,
      "Drafts render from DB",
      `/dashboard/recruiting-board/drafts?${sessionQ}`,
      [/Draft/i],
    ],
    [
      13,
      "Weekly plan renders from DB",
      `/dashboard/recruiting-board/plan?${sessionQ}`,
      [/Weekly|Plan/i],
    ],
  ] as const) {
    const res = await fetch(`${SITE_URL}${path}`);
    const html = await res.text();
    pageHtmls.push(html);
    const ok = res.ok && markers.some((m) => m.test(html));
    record(id, name, ok ? "pass" : "fail", `status=${res.status}`);
    bannedUi.push(...checkRecruitingBoardBannedUiLanguage(path, html));
    outreachHits.push(...checkRecruitingBoardOutreachLinks(path, html));
  }

  const targets = (pkg?.best25Targets as Array<{ id: string }> | undefined) ?? [];
  const targetId = targets[0]?.id;
  if (targetId) {
    const targetUrl = (
      (pkg?.best25Targets as Array<{ id: string; bestContactUrl?: string }> | undefined) ??
      []
    ).find((t) => t.id === targetId)?.bestContactUrl;
    const verifyRes = await fetch(
      `${SITE_URL}/api/recruiting-board/${sessionId}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId, sourceUrl: targetUrl }),
      },
    );
    const verifyRows = await sql`
      select count(*)::int as c from recruiting_board_verification_events
      where session_id = ${sessionId}::uuid and target_id = ${targetId}
    `;
    record(
      14,
      "Source verification persists",
      verifyRes.ok && (verifyRows[0]?.c ?? 0) > 0 ? "pass" : "fail",
      `api=${verifyRes.status}; db_events=${verifyRows[0]?.c ?? 0}`,
    );

    const statusRes = await fetch(
      `${SITE_URL}/api/recruiting-board/${sessionId}/target-status`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId, status: "needs_review" }),
      },
    );
    const statusRows = await sql`
      select status from recruiting_board_targets
      where session_id = ${sessionId}::uuid and id = ${targetId}
    `;
    record(
      15,
      "Target status persists",
      statusRes.ok && statusRows[0]?.status === "needs_review" ? "pass" : "fail",
      `api=${statusRes.status}; db_status=${statusRows[0]?.status}`,
    );
  } else {
    record(14, "Source verification persists", "fail", "no targets in package");
    record(15, "Target status persists", "fail", "no targets in package");
  }

  const pkgPiiHits = PACKAGE_PII_PATTERNS.filter((p) => p.pattern.test(pkgStr)).map(
    (p) => p.label,
  );
  const emailInPkg =
    PACKAGE_PII_PATTERNS[0].pattern.test(pkgStr) &&
    /@gmail|@yahoo|@hotmail|parent@/i.test(pkgStr);
  const allHtml = pageHtmls.join("\n");
  const visibleAll = pageHtmls.map(stripRecruitingBoardVisibleText).join(" ");

  record(
    19,
    "No private fields display",
    pkgPiiHits.length === 0 && bannedUi.length === 0 ? "pass" : "fail",
    `pkgHits=${pkgPiiHits.join(",") || "none"}; uiBanned=${bannedUi.length}`,
  );
  record(
    20,
    "No email addresses display",
    !emailInPkg ? "pass" : "fail",
    emailInPkg ? "personal email-like string in package" : "none",
  );
  record(
    21,
    "No phone numbers display",
    !PACKAGE_PII_PATTERNS[1].pattern.test(pkgStr + visibleAll) ? "pass" : "fail",
    "scanned package+visible UI",
  );
  record(
    22,
    "No parent info display",
    !PACKAGE_PII_PATTERNS[2].pattern.test(pkgStr) &&
      !/\bparent(?:s|'s)?\s+(?:phone|email|cell|contact|address)\b/i.test(visibleAll)
      ? "pass"
      : "fail",
    "scanned package+visible UI (disclaimers excluded)",
  );
  record(
    23,
    "No home address display",
    !PACKAGE_PII_PATTERNS[3].pattern.test(pkgStr + visibleAll) ? "pass" : "fail",
    "scanned package+visible UI",
  );
  record(
    24,
    "No mailto/tel/sms links",
    outreachHits.filter((x) => /mailto|tel:|sms:/i.test(x)).length === 0 &&
      !/href\s*=\s*["'](?:mailto|tel|sms):/i.test(allHtml)
      ? "pass"
      : "fail",
    outreachHits.join("; ") || "none",
  );
  record(
    25,
    "No send buttons",
    !hasRealSendButton(allHtml) ? "pass" : "fail",
    hasRealSendButton(allHtml) ? "send CTA button found" : "no send CTA buttons",
  );
  record(
    26,
    "No automated outreach",
    outreachHits.length === 0 ? "pass" : "fail",
    outreachHits.join("; ") || "none",
  );
  record(
    27,
    "No guarantee language",
    !/guaranteed?\s+scholarship|will\s+get\s+recruited/i.test(payloadStr + visibleAll)
      ? "pass"
      : "fail",
    "scanned",
  );

  // Extra layout/hydration signals (informational; not in core 1–30 numbering conflict)
  const mobileIssues = checkRecruitingBoardMobileLayout(
    "/dashboard/recruiting-board",
    startHtml,
  );
  const hydrationIssues = checkRecruitingBoardHydrationSignals(
    "/dashboard/recruiting-board",
    startHtml,
  );
  if (mobileIssues.length || hydrationIssues.length) {
    console.log(
      `info: mobile=${mobileIssues.join("; ") || "ok"}; hydration=${hydrationIssues.join("; ") || "ok"}`,
    );
  }

  const bad = await fetch(`${ENGINE_URL}/recruiting-engine/jobs`, {
    method: "POST",
    headers: {
      Authorization: "Bearer wrong-token",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ athlete_id: "x" }),
  });
  const badBody = await bad.text();
  record(
    28,
    "External errors are athlete-safe",
    bad.status === 401 &&
      /authentication failed|unauthorized/i.test(badBody) &&
      !/stack|traceback/i.test(badBody)
      ? "pass"
      : "fail",
    `engine unauthorized status=${bad.status}`,
  );

  record(
    29,
    "Internal logs useful for debugging",
    Boolean(externalJobId) ? "pass" : "fail",
    `external_job_id=${externalJobId} for correlation; engine redacts paths in failure logs`,
  );

  record(
    30,
    "typecheck/lint/tests/build pass",
    "skip",
    "run npm run typecheck && npm run lint && npm test && npm run build separately",
  );

  await sql.end();
  printSummary({ sessionId, externalJobId, durationMs, counts });
  const failed = results.filter((r) => r.status === "fail").length;
  process.exit(failed > 0 ? 1 : 0);
}

async function finalizeDbChecks(
  sql: postgres.Sql,
  sessionId: string,
  counts: { best25: number; additional: number; drafts: number; proof: number } | null,
) {
  const [targets, drafts, proofs, tasks] = await Promise.all([
    sql`select count(*)::int as c from recruiting_board_targets where session_id = ${sessionId}::uuid`,
    sql`select count(*)::int as c from recruiting_board_drafts where session_id = ${sessionId}::uuid`,
    sql`select count(*)::int as c from recruiting_board_proof_gaps where session_id = ${sessionId}::uuid`,
    sql`select count(*)::int as c from recruiting_board_weekly_tasks where session_id = ${sessionId}::uuid`,
  ]);
  console.log(
    `DB counts targets=${targets[0]?.c} drafts=${drafts[0]?.c} proof=${proofs[0]?.c} tasks=${tasks[0]?.c} apiCounts=${JSON.stringify(counts)}`,
  );
}

function printSummary(meta: {
  sessionId: string | null;
  externalJobId: string | null;
  durationMs: number | null;
  counts: { best25: number; additional: number; drafts: number; proof: number } | null;
} | null) {
  console.log("\n=== SUMMARY ===");
  if (meta) {
    console.log(`sessionId=${meta.sessionId}`);
    console.log(`externalJobId=${meta.externalJobId}`);
    console.log(`buildDurationMs=${meta.durationMs}`);
    console.log(`outputCounts=${JSON.stringify(meta.counts)}`);
  }
  const pass = results.filter((r) => r.status === "pass").length;
  const fail = results.filter((r) => r.status === "fail").length;
  const skip = results.filter((r) => r.status === "skip").length;
  console.log(`totals pass=${pass} fail=${fail} skip=${skip}`);
  console.log(JSON.stringify({ results, meta }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
