/**
 * Internal classification of AI assist / Workers AI failures.
 * Athlete-facing copy stays plain; tests and operators use these codes.
 */

export type AiAssistQuotaClass =
  | "athlete_hourly_limit"
  | "athlete_daily_limit"
  | "message_concurrency_limit"
  | "ip_rate_limit"
  | "cloudflare_workers_ai_allocation_exhausted"
  | "model_capacity_or_rate_limit"
  | "provider_unavailable"
  | "application_misclassification"
  | "none";

/** Application athlete usage limit (hour/day). */
export const AI_APPLICATION_LIMIT_PUBLIC =
  "AI coaching has reached your current usage limit. Your message is saved and you can continue writing.";

/** Cloudflare free Workers AI neuron allocation exhausted (preview). */
export const AI_PREVIEW_ALLOCATION_PUBLIC =
  "AI coaching has reached today’s preview capacity. Your message is saved and you can continue writing.";

/** Transient provider / binding failure. */
export const AI_PROVIDER_UNAVAILABLE_PUBLIC =
  "AI coaching is temporarily unavailable. Your message is saved and you can continue writing.";

/**
 * Audit outcomes that represent a real provider attempt and count toward
 * the athlete hour/day application limits.
 */
export const AI_QUOTA_CONSUMING_OUTCOMES = new Set([
  "ok",
  "invented_facts_blocked",
  "safety_blocked",
]);

/**
 * Outcomes that must not consume athlete hour/day application limits.
 */
export const AI_QUOTA_NON_CONSUMING_OUTCOMES = new Set([
  "quota_exhausted",
  "cloudflare_allocation_exhausted",
  "model_capacity_limited",
  "provider_error",
  "unavailable",
  "rate_limited",
  "busy",
  "denied_do_not_use",
  "denied_length",
  "in_flight",
]);

export function publicCopyForQuotaClass(cls: AiAssistQuotaClass): string {
  switch (cls) {
    case "athlete_hourly_limit":
    case "athlete_daily_limit":
      return AI_APPLICATION_LIMIT_PUBLIC;
    case "cloudflare_workers_ai_allocation_exhausted":
    case "model_capacity_or_rate_limit":
      return AI_PREVIEW_ALLOCATION_PUBLIC;
    case "message_concurrency_limit":
      return "AI help is already running for this message.";
    case "ip_rate_limit":
      return "Too many AI requests. Try again shortly.";
    case "provider_unavailable":
    case "application_misclassification":
      return AI_PROVIDER_UNAVAILABLE_PUBLIC;
    case "none":
      return AI_PROVIDER_UNAVAILABLE_PUBLIC;
  }
}

export function httpStatusForQuotaClass(cls: AiAssistQuotaClass): number {
  if (cls === "athlete_hourly_limit" || cls === "ip_rate_limit") return 429;
  if (cls === "message_concurrency_limit") return 503;
  return 503;
}

export function safetyOutcomeForQuotaClass(cls: AiAssistQuotaClass): string {
  switch (cls) {
    case "athlete_hourly_limit":
      return "rate_limited";
    case "athlete_daily_limit":
      return "quota_exhausted";
    case "message_concurrency_limit":
      return "busy";
    case "ip_rate_limit":
      return "rate_limited";
    case "cloudflare_workers_ai_allocation_exhausted":
      return "cloudflare_allocation_exhausted";
    case "model_capacity_or_rate_limit":
      return "model_capacity_limited";
    case "provider_unavailable":
      return "unavailable";
    case "application_misclassification":
      return "provider_error";
    case "none":
      return "provider_error";
  }
}

/**
 * Classify a Workers AI / binding error into an internal quota class.
 * Never logs or returns the raw provider body.
 */
export function classifyWorkersAiFailure(err: unknown): AiAssistQuotaClass {
  const text = err instanceof Error ? err.message : String(err ?? "");
  const lower = text.toLowerCase();
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";

  if (
    code === "quota_exhausted" ||
    lower.includes("free allocation") ||
    lower.includes("neurons") ||
    lower.includes("10,000") ||
    lower.includes("10000")
  ) {
    return "cloudflare_workers_ai_allocation_exhausted";
  }

  if (
    lower.includes("model") &&
    (lower.includes("capacity") || lower.includes("rate limit"))
  ) {
    return "model_capacity_or_rate_limit";
  }

  if (lower.includes("rate limit") || lower.includes("429")) {
    return "model_capacity_or_rate_limit";
  }

  if (code === "binding_missing" || code === "timeout" || code === "provider_error") {
    return "provider_unavailable";
  }

  return "provider_unavailable";
}

export function isNonRetryableWorkersAiError(err: unknown): boolean {
  if (
    err &&
    typeof err === "object" &&
    "code" in err &&
    (err as { code?: string }).code === "quota_exhausted"
  ) {
    return true;
  }
  const cls = classifyWorkersAiFailure(err);
  return (
    cls === "cloudflare_workers_ai_allocation_exhausted" ||
    cls === "model_capacity_or_rate_limit"
  );
}
