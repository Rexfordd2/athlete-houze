/**
 * 20-minute review scheduling. Fail closed when no approved destination is set.
 * Never invents a calendar booking or confirmation.
 */
export function resolveReviewSchedulingHref(
  value = process.env.REVIEW_SCHEDULING_URL,
): string | null {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol === "mailto:") return url.toString();
    if (url.protocol === "https:") return url.toString();
    return null;
  } catch {
    return null;
  }
}
