import type { Metadata } from "next";
import { PublicRecruitingBoardPage } from "@/components/recruiting-board/public/PublicRecruitingBoardPage";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";

/**
 * Public Recruiting Board — browse public-source opportunities, run progressive
 * intake against the local catalog matcher (session-only), and continue via the
 * manual beta pathway. Private athlete saving remains blocked; authenticated
 * dashboard board remains `/dashboard/recruiting-board`.
 * force-dynamic avoids year-long CDN caches of obsolete HTML.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recruiting Board · Athlete Houze",
  description:
    "Browse public-source football recruiting opportunities, understand fit, identify missing information, and take a clear next step. Draft-only — no automated outreach.",
};

export default function RecruitingBoardPublicPage() {
  // Resolved on the server so the blocked saving funnel is never sent to the
  // browser — hiding it with CSS would still ship the consent controls.
  return (
    <PublicRecruitingBoardPage
      privateSavingEnabled={isPrivateOnboardingLegalAllowed()}
    />
  );
}
