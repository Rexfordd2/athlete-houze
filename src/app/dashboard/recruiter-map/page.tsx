import { redirect } from "next/navigation";
import { buildRecruiterMapRedirectTarget } from "@/lib/athlete-houze/athlete-nav";

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Legacy Recruiter Map bookmark — redirects to the working Recruiting Board.
 * Preserves safe session/query context only.
 * force-dynamic avoids year-long CDN caches of the obsolete fictional map HTML.
 */
export const dynamic = "force-dynamic";

export default async function RecruiterMapRedirectPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  redirect(buildRecruiterMapRedirectTarget(params));
}
