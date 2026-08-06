import { redirect } from "next/navigation";
import { buildRecruitingBoardAliasTarget } from "@/lib/athlete-houze/athlete-nav";

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Public alias for the working Recruiting Board.
 * Canonical authenticated surface remains `/dashboard/recruiting-board`.
 * force-dynamic avoids year-long CDN caches of obsolete HTML.
 */
export const dynamic = "force-dynamic";

export default async function RecruitingBoardAliasPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  redirect(buildRecruitingBoardAliasTarget(params));
}
