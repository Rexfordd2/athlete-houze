/**
 * Safe cell / snippet formatting for Autopilot Plan History.
 * Prevents TypeError on `.slice` and avoids raw null/undefined/[object Object]/NaN text.
 */

export function formatPlanHistoryCell(value: unknown): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : "—";
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return "—";
}

export function formatPlanHistorySnippet(
  value: unknown,
  maxLength: number,
): string {
  const text = formatPlanHistoryCell(value);
  if (text === "—") return text;
  if (maxLength <= 0 || text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}…`;
}

export function formatPlanHistoryDate(planDate: Date): string {
  if (!(planDate instanceof Date) || Number.isNaN(planDate.getTime())) {
    return "—";
  }
  return planDate.toLocaleDateString();
}
