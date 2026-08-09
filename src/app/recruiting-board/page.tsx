import type { Metadata } from "next";
import { PublicRecruitingBoardPage } from "@/components/recruiting-board/public/PublicRecruitingBoardPage";

/**
 * Public Recruiting Board — browse public-source opportunities, run progressive
 * intake when builds are available, and continue via the manual beta pathway.
 * Canonical authenticated durable board remains `/dashboard/recruiting-board`.
 * force-dynamic avoids year-long CDN caches of obsolete HTML.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recruiting Board · Athlete Houze",
  description:
    "Browse public-source football recruiting opportunities, understand fit, identify missing information, and take a clear next step. Draft-only — no automated outreach.",
};

export default function RecruitingBoardPublicPage() {
  return <PublicRecruitingBoardPage />;
}
