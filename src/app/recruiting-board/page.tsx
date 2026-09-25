import type { Metadata } from "next";
import { PublicRecruitingBoardPage } from "@/components/recruiting-board/public/PublicRecruitingBoardPage";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";

/**
 * Public Recruiting Board research preview — browse public-source
 * opportunities and run progressive intake against the local catalog matcher
 * (session-only). It is not the athlete's board: the private, Athlete
 * Graph-personalized board is `/dashboard/recruiting-board`, and the page says
 * so and links there.
 * force-dynamic avoids year-long CDN caches of obsolete HTML.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Public Recruiting Board Preview · Athlete Houze",
  description:
    "A public research preview of football recruiting opportunities from public sources. Your private Recruiting Board is personalized to your Athlete Graph. Draft-only — no automated outreach.",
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
