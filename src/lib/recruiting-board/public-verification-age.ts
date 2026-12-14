/**
 * Display-time age of a public Recruiting Board verification claim.
 *
 * The contact policy (`tools/football-contact-engine/docs/CONTACT_VERIFICATION_POLICY.md`)
 * allows `verified_current` only when the official source was seen within 30 days,
 * and `verified_recent` within 90 days. Older official sources are `needs_recheck`.
 *
 * Stored rows and their source dates are not rewritten. A later re-check is what
 * moves a date; an HTTP 200 by itself does not.
 */
import {
  VERIFICATION_STATUS_LABELS,
  type ContactVerificationStatus,
} from "@/lib/athlete-houze/football-opportunity-graph";

/** Inclusive window for a "Verified current" claim. */
export const PUBLIC_VERIFICATION_CURRENT_DAYS = 30;
/** Inclusive window for a "Verified recent" claim. Past this, the claim is a recheck. */
export const PUBLIC_VERIFICATION_RECENT_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

function utcDayNumber(year: number, monthIndex: number, day: number): number | null {
  const time = Date.UTC(year, monthIndex, day);
  const check = new Date(time);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== monthIndex ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(time / DAY_MS);
}

/** Whole UTC days from a `YYYY-MM-DD` source date to `now`. Null when the date is unusable. */
export function publicVerificationAgeDays(
  lastVerifiedAt: string,
  now: Date,
): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(lastVerifiedAt.trim());
  if (!match) return null;
  const source = utcDayNumber(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (source == null) return null;
  const today = utcDayNumber(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (today == null) return null;
  return today - source;
}

/**
 * Downgrade a currentness claim that the source date no longer supports.
 * Statuses that do not claim currency (`fallback_only`, `needs_recheck`, `stale`,
 * `manual_review`, `do_not_use`) are left as stored.
 */
export function agePublicVerificationStatus(
  status: ContactVerificationStatus,
  lastVerifiedAt: string,
  now: Date,
): ContactVerificationStatus {
  if (status !== "verified_current" && status !== "verified_recent") return status;
  const age = publicVerificationAgeDays(lastVerifiedAt, now);
  if (age == null || age < 0) return "needs_recheck";
  if (age <= PUBLIC_VERIFICATION_CURRENT_DAYS && status === "verified_current") {
    return "verified_current";
  }
  if (age <= PUBLIC_VERIFICATION_RECENT_DAYS) return "verified_recent";
  return "needs_recheck";
}

function claimPrefix(status: ContactVerificationStatus): string {
  return VERIFICATION_STATUS_LABELS[status]?.label ?? "Recheck needed";
}

/**
 * Replace a leading "Verified current" / "Verified recent" phrase when the
 * effective status is older. The original source date stays in the sentence.
 */
export function publicVerificationClaim(
  storedLabel: string,
  storedStatus: ContactVerificationStatus,
  effectiveStatus: ContactVerificationStatus,
  lastVerifiedAt: string,
): string {
  const stored = storedLabel.trim();
  if (effectiveStatus === storedStatus) return stored;
  const prefix = claimPrefix(effectiveStatus);
  const tail = stored
    .replace(/^verified current\s*[—–-]\s*/i, "")
    .replace(/^verified recent\s*[—–-]\s*/i, "")
    .replace(/^verified current$/i, "")
    .replace(/^verified recent$/i, "")
    .trim();
  const date = lastVerifiedAt.trim();
  const datedTail =
    !date || tail.includes(date) ? tail : [tail, `source checked ${date}`].filter(Boolean).join(" — ");
  return datedTail ? `${prefix} — ${datedTail}` : `${prefix} — source date not recorded`;
}
