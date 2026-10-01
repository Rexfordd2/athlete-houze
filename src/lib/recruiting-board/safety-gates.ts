import { containsBannedClaim, redactUnsafeDemoText } from "@/lib/athlete-houze/safety";
import { operatorSourceModeForBuild } from "./source-mode";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { toClientBuildFailure } from "./build-failure";
import type {
  AthleteFacingWeeklyPackage,
  ClientRecruitingPackage,
  OutreachDraft,
  ParsedWeeklyPackage,
  RecruitingTarget,
  UrlVerification,
  WeeklyRecruitingTracker,
  TargetStatusMap,
} from "./types";
import { normalizeWeeklyTracker } from "./weekly-tracker";
import {
  computeTargetStatusProgress,
  normalizeTargetStatuses,
} from "./target-status";

const BLOCKED_URL_SCHEMES = ["mailto:", "sms:", "tel:", "smsto:"] as const;

const PRIVATE_FIELD_KEYS = new Set([
  "best_email",
  "email",
  "phone",
  "parent_email",
  "parent_phone",
  "guardian_phone",
  "home_address",
  "mailing_address",
  "minor_dob",
  "student_id",
]);

/** Operator/engine docs — never send to athlete-facing clients by default. */

export function isRecruitingBoardInternalDiagnosticsEnabled(): boolean {
  return process.env.ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS === "true";
}

/**
 * Strip unused CSV/file/engine operator metadata from packages returned to the browser.
 * Operator doc keys are omitted entirely (not blanked). Server-side storage may keep them.
 */
export function sanitizePackageForClient(
  pkg: ParsedWeeklyPackage | null,
): AthleteFacingWeeklyPackage | null {
  if (!pkg) return null;
  return {
    parsedAt: pkg.parsedAt,
    best25Targets: pkg.best25Targets,
    additional75Targets: pkg.additional75Targets,
    outreachDrafts: pkg.outreachDrafts,
    missingProof: pkg.missingProof,
    pathwaySummary: pkg.pathwaySummary,
  };
}

/** Re-attach empty operator doc fields when a client-safe package must be stored as ParsedWeeklyPackage. */
export function toStoredWeeklyPackage(
  pkg: AthleteFacingWeeklyPackage | ParsedWeeklyPackage,
): ParsedWeeklyPackage {
  return {
    ...pkg,
    targetExpansionReportMd:
      "targetExpansionReportMd" in pkg && typeof pkg.targetExpansionReportMd === "string"
        ? pkg.targetExpansionReportMd
        : "",
    readmeWeeklyUseMd:
      "readmeWeeklyUseMd" in pkg && typeof pkg.readmeWeeklyUseMd === "string"
        ? pkg.readmeWeeklyUseMd
        : "",
  };
}

/**
 * Redact engine/file/path details from job log lines before persistence.
 * Keeps athlete-safe progress messages; drops CSV paths, run.py, contact-lake dumps.
 */
export function sanitizeRecruitingJobLogLine(line: string): string {
  let cleaned = line.trim();
  if (!cleaned) return cleaned;

  cleaned = cleaned.replace(/[A-Za-z]:\\[^\s]+/g, "[path]");
  cleaned = cleaned.replace(/(?:\/(?:Users|home|tmp|var|opt|app)\/|[\\/](?:tools|data|outputs)[\\/])[^\s]*/gi, "[path]");
  cleaned = cleaned.replace(/\b[\w.-]+\.csv\b/gi, "[file]");
  cleaned = cleaned.replace(/\bpython(?:3)?\s+run\.py\b/gi, "engine step");
  cleaned = cleaned.replace(/\brun\.py\b/gi, "engine");
  cleaned = cleaned.replace(/\bcontact[-_ ]lake\b/gi, "contact data");
  cleaned = cleaned.replace(/\bfootball-contact-engine\b/gi, "recruiting engine");
  cleaned = cleaned.replace(/\bdata\/athletes\/[^\s]+/gi, "[athlete profile]");

  if (
    /\[path\]|\[file\]|engine step|\bstderr:/i.test(cleaned) &&
    /backup|zip|count|traceback|exception|enoent/i.test(cleaned)
  ) {
    return "Engine progress update.";
  }

  return cleaned;
}

export function isBlockedOutreachUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return BLOCKED_URL_SCHEMES.some((scheme) => lower.startsWith(scheme));
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** Narrow matcher for `/passport/share/<token>` paths. Does not relax `isSafeHttpUrl`. */
export function isPassportSharePath(url: string): boolean {
  try {
    const parsed = new URL(url);
    return /\/passport\/share\/[^/]+$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function extractHttpUrls(text: string): string[] {
  return text.match(/https?:\/\/[^\s)>\]]+/gi) ?? [];
}

/**
 * True only when `candidate` is the currently approved, owned Passport share.
 * Arbitrary pasted tokens fail even if they look like share URLs.
 */
export function isApprovedPassportShareUrl(
  candidate: string,
  approvedShareUrl: string | null | undefined,
): boolean {
  if (
    !approvedShareUrl ||
    !isSafeHttpUrl(candidate) ||
    !isSafeHttpUrl(approvedShareUrl) ||
    !isPassportSharePath(candidate)
  ) {
    return false;
  }
  try {
    const a = new URL(candidate);
    const b = new URL(approvedShareUrl);
    return a.origin === b.origin && a.pathname === b.pathname;
  } catch {
    return false;
  }
}

const HOST_LIKE_SOURCE =
  /^(?:www\.)?[\w.-]+\.[a-z]{2,}(?:[/:?#].*)?$/i;

/**
 * Public matcher/source URLs must be http(s). IPEDS/Scorecard official
 * websites sometimes omit the scheme (`www.gatech.edu/`). Normalize those
 * to https:// so a missing scheme never drops a qualifying program.
 * Blocked outreach schemes stay empty.
 */
export function normalizePublicSourceUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (isBlockedOutreachUrl(trimmed)) return "";
  if (isSafeHttpUrl(trimmed)) return trimmed;
  if (HOST_LIKE_SOURCE.test(trimmed)) {
    const candidate = `https://${trimmed.replace(/^\/+/, "")}`;
    return isSafeHttpUrl(candidate) ? candidate : "";
  }
  return "";
}

export function assertSafeSourceUrl(url: string): void {
  if (!url.trim()) {
    throw new Error("Source URL is required before outreach.");
  }
  if (isBlockedOutreachUrl(url)) {
    throw new Error("Automated outreach links are not allowed. Open the web page only.");
  }
  if (!isSafeHttpUrl(url)) {
    throw new Error("Source URL must start with http:// or https://");
  }
}

export function sanitizeDisplayText(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (containsBannedClaim(trimmed)) {
    return redactUnsafeDemoText(trimmed);
  }
  return trimmed;
}

export function stripPrivateFieldsFromRecord(
  record: Record<string, string>,
): Record<string, string> {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(record)) {
    if (PRIVATE_FIELD_KEYS.has(key)) continue;
    cleaned[key] = value;
  }
  return cleaned;
}

export function computeTargetReviewFlags(target: RecruitingTarget): RecruitingTarget["reviewFlags"] {
  const flags: RecruitingTarget["reviewFlags"] = [];
  if (target.isFallback || target.verificationStatus === "fallback_only") {
    flags.push("fallback_only");
  }
  if (target.verificationStatus === "needs_recheck") {
    flags.push("stale");
  }
  if (target.recheckAfter) {
    const recheck = Date.parse(target.recheckAfter);
    if (!Number.isNaN(recheck) && recheck < Date.now()) {
      if (!flags.includes("stale")) flags.push("stale");
    }
  }
  if (
    target.verificationStatus === "manual_review" ||
    target.contactPriority === "do_not_use"
  ) {
    flags.push("needs_manual_review");
  }
  return flags;
}

export function buildTargetId(organizationId: string, targetRank: number): string {
  return `${organizationId}-${targetRank}`;
}

export function mapCsvRowToTarget(row: Record<string, string>): RecruitingTarget | null {
  const organizationId = row.organization_id ?? "";
  const organizationName = row.organization_name ?? "";
  const bestContactUrl = row.best_contact_url ?? "";
  const targetRank = Number.parseInt(row.target_rank ?? "0", 10);

  if (!organizationId || !organizationName || !bestContactUrl || !targetRank) {
    return null;
  }

  if (isBlockedOutreachUrl(bestContactUrl) || !isSafeHttpUrl(bestContactUrl)) {
    return null;
  }

  const target: RecruitingTarget = {
    id: buildTargetId(organizationId, targetRank),
    athleteId: row.athlete_id ?? "",
    organizationId,
    organizationName,
    opportunityLevel: sanitizeDisplayText(row.opportunity_level ?? ""),
    bestContactPathType: sanitizeDisplayText(row.best_contact_path_type ?? ""),
    bestContactUrl,
    verificationStatus: row.verification_status ?? "",
    contactPriority: row.contact_priority ?? "",
    recheckAfter: row.recheck_after ?? "",
    nextAction: sanitizeDisplayText(row.next_action ?? ""),
    warnings: sanitizeDisplayText(row.warnings ?? ""),
    missingProof: sanitizeDisplayText(row.missing_proof ?? ""),
    targetTier: row.target_tier ?? "",
    targetRank,
    pathwayType: row.pathway_type ?? "",
    isFallback: (row.is_fallback ?? "").toLowerCase() === "true",
    whyThisTarget: sanitizeDisplayText(row.why_this_target ?? ""),
    expansionTier: row.expansion_tier ?? "",
    fitReason: sanitizeDisplayText(row.fit_reason ?? ""),
    whyRecommended: sanitizeDisplayText(row.why_recommended ?? ""),
    riskWarning: sanitizeDisplayText(row.risk_warning ?? ""),
    reviewFlags: [],
  };

  target.reviewFlags = computeTargetReviewFlags(target);
  return target;
}

export function mapCsvRowToDraft(
  row: Record<string, string>,
  index: number,
): OutreachDraft | null {
  const organizationName = row.organization_name ?? "";
  const draftBody = row.draft_body ?? "";
  if (!organizationName || !draftBody) return null;

  return {
    id: `draft-${index}-${organizationName.replace(/\s+/g, "-").toLowerCase()}`,
    athleteId: row.athlete_id ?? "",
    organizationName,
    draftSubject: sanitizeDisplayText(row.draft_subject ?? ""),
    draftBody: sanitizeDisplayText(draftBody),
    followUpDays: Number.parseInt(row.follow_up_days ?? "7", 10) || 7,
    warnings: sanitizeDisplayText(row.warnings ?? ""),
    draftOnly: true,
  };
}

export function gatePackageForClient(
  sessionId: string,
  status: ClientRecruitingPackage["status"],
  stage: ClientRecruitingPackage["stage"],
  pkg: ParsedWeeklyPackage | null,
  verifications: UrlVerification[],
  publicError?: string,
  weeklyTracker?: WeeklyRecruitingTracker | null,
  targetStatuses?: TargetStatusMap | null,
  isDevDemo?: boolean,
  draftCount?: number,
  extras?: {
    internalErrorCode?: string | null;
    occurredAt?: string | null;
    athleteId?: string | null;
    engineUsed?: boolean;
  },
): ClientRecruitingPackage {
  const safePackage = sanitizePackageForClient(pkg);
  const best25 = safePackage?.best25Targets ?? [];
  const verifiedIds = new Set(verifications.map((v) => v.targetId));
  const verifiedCount = best25.filter((t) => verifiedIds.has(t.id)).length;
  const normalizedStatuses = normalizeTargetStatuses(best25, targetStatuses, verifications);

  const response: ClientRecruitingPackage = {
    sessionId,
    status,
    stage,
    isDevDemo: isDevDemo === true ? true : undefined,
    package: safePackage,
    verifications,
    verificationProgress: {
      total: best25.length,
      verified: verifiedCount,
      allVerified: best25.length > 0 && verifiedCount === best25.length,
    },
    weeklyTracker: normalizeWeeklyTracker(weeklyTracker),
    targetStatuses: normalizedStatuses,
    targetStatusProgress: computeTargetStatusProgress(best25, normalizedStatuses),
    draftCount:
      typeof draftCount === "number"
        ? draftCount
        : (safePackage?.outreachDrafts.length ?? 0),
  };

  // Athlete-safe public error only — never attach internal codes, job ids, or stacks.
  if (status === "failed" && publicError?.trim()) {
    response.error = sanitizeDisplayText(publicError);
    response.failure = toClientBuildFailure({
      internalErrorCode: extras?.internalErrorCode,
      publicError,
      failedStage: stage,
      occurredAt: extras?.occurredAt,
    });
  }

  if (extras?.athleteId) {
    response.boardKind = isOwnedAthleteUuid(extras.athleteId)
      ? "owned"
      : "claim_limited";
  }
  response.sourceMode = operatorSourceModeForBuild({
    ownedAthlete: response.boardKind === "owned",
    engineUsed: extras?.engineUsed === true,
    status,
    targetCount: best25.length,
  });

  if (isRecruitingBoardInternalDiagnosticsEnabled() && pkg) {
    response.diagnostics = {
      targetExpansionReportMd: pkg.targetExpansionReportMd,
      readmeWeeklyUseMd: pkg.readmeWeeklyUseMd,
    };
  }

  return response;
}

export function assertOutreachAllowed(
  target: RecruitingTarget,
  verifications: UrlVerification[],
): void {
  assertSafeSourceUrl(target.bestContactUrl);
  const verified = verifications.some((v) => v.targetId === target.id);
  if (!verified) {
    throw new Error(
      "Open and confirm the source link before you copy any outreach message.",
    );
  }
  if (target.reviewFlags.includes("needs_manual_review")) {
    throw new Error("This target needs manual review before outreach.");
  }
}

export const RECRUITING_SAFETY_COPY = {
  headline: "You control every message. We never send email or texts for you.",
  verifyRule:
    "Open each source link in a new tab. Confirm it is the real team or school page before outreach.",
  draftRule: "Drafts are for copy and edit only — not auto-sent.",
  noGuarantee:
    "This board shows possible paths. It does not promise offers, scholarships, or replies.",
  fallbackWarning:
    "Fallback contacts are general paths. Double-check they fit your goals.",
  staleWarning:
    "This link may be old. Re-check the page before you reach out.",
} as const;
