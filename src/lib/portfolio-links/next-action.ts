/**
 * One concrete next step for the athlete's saved film and profile links.
 *
 * The five questions match the ecosystem handoff contract. The step stays in
 * Athlete Houze: Hudl and SportsRecruits are not handoff providers, and a
 * saved URL is not a connection.
 */

import { PORTFOLIO_RECHECK_PATH } from "./statements";
import type {
  PortfolioLinkProjection,
  PortfolioNextAction,
  PortfolioProjection,
} from "./types";
import { PORTFOLIO_RELATIONSHIP_LABELS } from "./types";

const SYNC_EXPLANATION =
  "Nothing is copied from the provider. Provider data sync is unavailable / planned. A saved public URL is not a data connection.";

const RETURN_INSTRUCTION =
  "You are already in Athlete Houze. Finish this here. Opening the saved page in a new tab leaves Athlete Houze open, and coming back does not mark the step done.";

function action(
  partial: Omit<
    PortfolioNextAction,
    | "providerSync"
    | "providerSyncLabel"
    | "syncExplanation"
    | "returnInstruction"
    | "selfReportCompletes"
  > & { syncExplanation?: string; returnInstruction?: string },
): PortfolioNextAction {
  return {
    ...partial,
    providerSync: "unavailable_planned",
    providerSyncLabel: "Unavailable / planned",
    syncExplanation: partial.syncExplanation ?? SYNC_EXPLANATION,
    returnInstruction: partial.returnInstruction ?? RETURN_INSTRUCTION,
    selfReportCompletes: false,
  };
}

function byProvider(
  records: readonly PortfolioLinkProjection[],
  provider: "hudl" | "sportsrecruits",
): PortfolioLinkProjection | null {
  return records.find((record) => record.provider === provider) ?? null;
}

/**
 * Choose the single portfolio step.
 *
 * Broken or stale saved links come first. A missing Hudl film link comes
 * before a missing profile. When both links are current, the step is to type
 * a label for the Hudl link, which is the manual import.
 */
export function portfolioNextAction(input: {
  consent: PortfolioProjection["consent"];
  records: readonly PortfolioLinkProjection[];
}): PortfolioNextAction {
  if (input.consent === "missing") {
    return action({
      id: "portfolio-consent",
      taskLabel: "Allow Athlete Houze to store a link you paste",
      reason:
        "A Hudl film link or SportsRecruits profile can be stored only after you allow it. The page itself is not read.",
      completionDefinition:
        "You allow storage, or you leave the links unsaved.",
      relationship: "unavailable_planned",
      relationshipLabel: PORTFOLIO_RELATIONSHIP_LABELS.unavailable_planned,
      manualFallback:
        "When you are ready, allow storage and paste one link you already created.",
      referralUrl: null,
    });
  }

  if (input.consent === "withdrawn") {
    return action({
      id: "portfolio-consent-withdrawn",
      taskLabel: "Restore consent or remove the saved links",
      reason:
        "Consent was withdrawn. The saved links stay visible to you and your guardian, and they are hidden from everyone else.",
      completionDefinition:
        "You restore consent, or you remove each saved link.",
      relationship: "unavailable_planned",
      relationshipLabel: PORTFOLIO_RELATIONSHIP_LABELS.unavailable_planned,
      manualFallback:
        "Remove a link you no longer want stored, or allow storage again before pasting a new one.",
      referralUrl: null,
    });
  }

  const hudl = byProvider(input.records, "hudl");
  const profile = byProvider(input.records, "sportsrecruits");

  const broken = hudl?.standing === "broken" ? hudl : profile?.standing === "broken" ? profile : null;
  if (broken) {
    return action({
      id: `portfolio-broken-${broken.id}`,
      taskLabel: `Replace or remove your broken ${broken.providerLabel} link`,
      reason: `You marked this ${broken.providerLabel} link broken. Athlete Houze did not open it, and it is still an external link only.`,
      completionDefinition:
        "You paste a replacement link, or you remove this one.",
      relationship: broken.relationship,
      relationshipLabel: broken.relationshipLabel,
      manualFallback: `Paste a new ${broken.providerLabel} link, or remove this one. Do not paste a private dashboard URL.`,
      referralUrl: broken.canonicalUrl,
    });
  }

  const stale = hudl?.standing === "stale" ? hudl : profile?.standing === "stale" ? profile : null;
  if (stale) {
    return action({
      id: `portfolio-stale-${stale.id}`,
      taskLabel: `Recheck your ${stale.providerLabel} link`,
      reason: `This ${stale.providerLabel} link is past its recheck date. A saved URL does not stay current on its own.`,
      completionDefinition:
        "You replace the link, remove it, or type a new label after you have opened it yourself.",
      relationship: stale.relationship,
      relationshipLabel: stale.relationshipLabel,
      manualFallback: PORTFOLIO_RECHECK_PATH,
      referralUrl: stale.canonicalUrl,
    });
  }

  if (!hudl) {
    return action({
      id: "portfolio-add-hudl",
      taskLabel: "Add your Hudl film link",
      reason:
        "Paste the Hudl video or embed link you already created. Athlete Houze stores that public URL as an external link and does not sign in to Hudl.",
      completionDefinition:
        "A Hudl video or embed link is saved here, or you decide not to add one.",
      relationship: "external_link_only",
      relationshipLabel: PORTFOLIO_RELATIONSHIP_LABELS.external_link_only,
      manualFallback:
        "Copy the video or embed link from your own Hudl page and paste it here. A profile page, a highlight from someone else, and a private dashboard URL are refused.",
      referralUrl: null,
    });
  }

  if (!profile) {
    return action({
      id: "portfolio-add-sportsrecruits",
      taskLabel: "Add your SportsRecruits profile link",
      reason:
        "Paste the SportsRecruits profile link from your own account. The saved URL is an external link. The protected profile is not read.",
      completionDefinition:
        "Your SportsRecruits profile link is saved here, or you decide not to add one.",
      relationship: "external_link_only",
      relationshipLabel: PORTFOLIO_RELATIONSHIP_LABELS.external_link_only,
      manualFallback:
        "Copy the profile URL from your SportsRecruits address bar. It looks like sportsrecruits.com/athlete/your_name.",
      referralUrl: null,
    });
  }

  if (!hudl.importStatement) {
    return action({
      id: `portfolio-import-${hudl.id}`,
      taskLabel: "Type what your Hudl film link is",
      reason:
        "Your Hudl link is saved as an external link only. A short label you type becomes athlete-authorized imported evidence. Athlete Houze still does not open Hudl.",
      completionDefinition:
        "The label is saved on this link with who typed it, when, and a recheck date, or you remove the link.",
      relationship: "external_link_only",
      relationshipLabel: PORTFOLIO_RELATIONSHIP_LABELS.external_link_only,
      manualFallback:
        "Type one sentence you wrote, such as Junior highlight reel. Do not paste a college's interest, a roster, or text copied from Hudl.",
      referralUrl: hudl.canonicalUrl,
    });
  }

  return action({
    id: `portfolio-recheck-${hudl.id}`,
    taskLabel: "Recheck your Hudl film link on its expiration date",
    reason: `Your Hudl link and label are on file. They expire on ${hudl.expiresAt.slice(0, 10)}. Until you recheck them, they stay an external link plus a label you typed.`,
    completionDefinition:
      "On or before the recheck date, you open the link yourself and replace it, update the label, or remove it.",
    relationship: hudl.relationship,
    relationshipLabel: hudl.relationshipLabel,
    manualFallback: PORTFOLIO_RECHECK_PATH,
    referralUrl: hudl.canonicalUrl,
  });
}

/** Empty-string answers are missing answers. A self report never completes the step. */
export function missingPortfolioActionAnswers(
  next: PortfolioNextAction,
): string[] {
  const missing: string[] = [];
  if (!next.reason.trim()) missing.push("reason");
  if (!next.taskLabel.trim()) missing.push("taskLabel");
  if (!next.completionDefinition.trim()) missing.push("completionDefinition");
  if (!next.syncExplanation.trim()) missing.push("syncExplanation");
  if (!next.returnInstruction.trim()) missing.push("returnInstruction");
  if (!next.manualFallback.trim()) missing.push("manualFallback");
  if (next.selfReportCompletes !== false) missing.push("selfReportCompletes");
  if (next.providerSync !== "unavailable_planned") missing.push("providerSync");
  return missing;
}
