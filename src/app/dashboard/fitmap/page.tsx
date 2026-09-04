import { redirect } from "next/navigation";
import { buildFitMapAliasTarget } from "@/lib/athlete-houze/athlete-nav";

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Legacy FitMap bookmark — redirects to the production Recruiting FitMap.
 * Preserves safe session/query context only.
 */
export const dynamic = "force-dynamic";

export default async function FitMapLegacyRedirectPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  redirect(buildFitMapAliasTarget(params));
}
