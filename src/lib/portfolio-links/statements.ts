/**
 * The one manual import: a sentence the athlete or guardian typed.
 *
 * The sentence is not fetched from the provider. A claim that a college is
 * actively recruiting the athlete is refused, because this repository has no
 * current direct source for that claim. A roster is not that source.
 */

import type { PortfolioDenial } from "./types";

export const IMPORTED_FACT_VERIFIED = "athlete_typed_this_label" as const;

export const IMPORTED_FACT_VERIFICATION =
  "Verified only that this person typed this label while consent was current. The provider page was not opened or copied. A public URL is not a data connection.";

export const UNVERIFIED_LINK_NOTE =
  "Nothing on the provider page is verified. Only the URL you pasted is stored.";

export const PORTFOLIO_RECHECK_PATH =
  "Open the saved link yourself before the recheck date. If it fails, mark it broken and replace or remove it here. Athlete Houze does not fetch the link.";

/** 30 days. A saved link or typed label expires and needs a human recheck. */
export const PORTFOLIO_RECHECK_MS = 30 * 24 * 60 * 60 * 1000;

const MAX_STATEMENT_LENGTH = 280;

/**
 * Claims that a college is recruiting this athlete, or that a roster proves it.
 * "My recruiting profile" does not match: that names the link, not a college.
 */
const COLLEGE_RECRUITING_CLAIM =
  /\b(actively recruiting|is recruiting|are recruiting|recruiting me|recruiting this athlete|recruiting you|offered (me |a )?scholarship|scholarship offer|roster spot|on (their|the|a) roster|verbal offer|offered a spot)\b/i;

export type StatementAssessment =
  | { ok: true; statement: string }
  | { ok: false; reason: PortfolioDenial; detail: string };

export function assessImportedStatement(raw: string): StatementAssessment {
  const statement = raw?.trim() ?? "";
  if (!statement) {
    return { ok: false, reason: "invalid_statement", detail: "empty label" };
  }
  if (statement.length > MAX_STATEMENT_LENGTH) {
    return {
      ok: false,
      reason: "invalid_statement",
      detail: "label is longer than 280 characters",
    };
  }
  if (/[\u0000-\u001f\u007f]/.test(statement) || /[<>]/.test(statement)) {
    return {
      ok: false,
      reason: "invalid_statement",
      detail: "label contains markup or control characters",
    };
  }
  if (/https?:\/\//i.test(statement)) {
    return {
      ok: false,
      reason: "invalid_statement",
      detail: "the source URL is already stored on the link",
    };
  }
  if (COLLEGE_RECRUITING_CLAIM.test(statement)) {
    return {
      ok: false,
      reason: "recruiting_claim_requires_direct_evidence",
      detail:
        "A claim that a college is recruiting this athlete needs current direct source evidence. A roster is not that evidence, and this repository does not have it.",
    };
  }
  return { ok: true, statement };
}

export function recheckFrom(now: Date): string {
  return new Date(now.getTime() + PORTFOLIO_RECHECK_MS).toISOString();
}
