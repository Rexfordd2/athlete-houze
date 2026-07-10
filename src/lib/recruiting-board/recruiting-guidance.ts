import { containsBannedClaim } from "@/lib/athlete-houze/safety";

export const RECRUITING_GUIDANCE = {
  intake:
    "Answer these questions like a coach is helping you build your recruiting board. Only use public recruiting info.",
  buildProgress: "We are building a board, not sending messages.",
  board:
    "Start with the Top 5. Open the source page. Confirm it is current. Then move to drafts.",
  drafts: "Make every message personal. Coaches can tell when it is generic.",
  plan: "Recruiting takes time. Small steps each week add up more than one big push.",
} as const;

export const WARNING_GUIDANCE = {
  needsReview: {
    label: "Needs review",
    message: "Look this path over before you use it.",
  },
  verifyBeforeUsing: {
    label: "Verify before using",
    message: "Open the source page and confirm it is still correct.",
  },
  mightBeOutdated: {
    label: "Might be outdated",
    message: "This link may be old. Check it again before outreach.",
  },
  fallbackPathOnly: {
    label: "Fallback path only",
    message: "This is a general path. Confirm it fits your goals.",
  },
} as const;

export function getTargetWarningGuidance(target: {
  contactPriority: string;
  reviewFlags: string[];
  isFallback: boolean;
  missingProof: string;
  warnings: string;
}): { label: string; message: string; detail?: string }[] {
  const items: { label: string; message: string; detail?: string }[] = [];

  if (target.contactPriority === "do_not_use") {
    items.push(WARNING_GUIDANCE.verifyBeforeUsing);
  } else if (target.reviewFlags.includes("needs_manual_review")) {
    items.push(WARNING_GUIDANCE.needsReview);
  }

  if (target.reviewFlags.includes("stale")) {
    items.push(WARNING_GUIDANCE.mightBeOutdated);
  }

  if (target.isFallback || target.reviewFlags.includes("fallback_only")) {
    items.push(WARNING_GUIDANCE.fallbackPathOnly);
  }

  if (target.missingProof.trim()) {
    items.push({
      label: WARNING_GUIDANCE.needsReview.label,
      message: "Add public proof first if you can.",
      detail: target.missingProof,
    });
  }

  if (target.warnings.trim()) {
    items.push({
      label: WARNING_GUIDANCE.needsReview.label,
      message: target.warnings,
    });
  }

  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.label}:${item.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function recruitingGuidanceCorpus(): string {
  return [
    ...Object.values(RECRUITING_GUIDANCE),
    ...Object.values(WARNING_GUIDANCE).flatMap((entry) => [entry.label, entry.message]),
  ].join(" ");
}

export function recruitingGuidanceIsSafe(): boolean {
  return !containsBannedClaim(recruitingGuidanceCorpus());
}
