import { RecruitingFitMapExploreClient } from "@/components/fitmap/experience/RecruitingFitMapClient";

export const dynamic = "force-dynamic";

/**
 * The FitMap root is the program search. The promotional hub still resolves at
 * `recruiting-fitmap/overview` for anyone who bookmarked it.
 */
export default function RecruitingFitMapHomePage() {
  return <RecruitingFitMapExploreClient />;
}
