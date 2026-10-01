import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getOptionalAuthenticatedIdentity } from "@/lib/auth/identity";
import {
  assertOperatorUiEnabled,
  operatorAccessTokenMatches,
} from "@/lib/dev/mvp-guards";
import { hasValidOperatorSession } from "@/lib/dev/operator-session";

/**
 * Soft operator UI gate (env / optional token). Not a full auth replacement.
 * Used by existing founder/demo/GTM surfaces. ENABLE_OPERATOR_UI=true still
 * opens those pages for every caller — do not use this for privileged case
 * mutations.
 */
export async function requireOperatorUiPage(searchParams?: {
  token?: string | string[];
}): Promise<void> {
  const h = await headers();
  const headerToken =
    h.get("x-operator-token") ?? h.get("x-athlete-houze-operator-token");
  const raw = searchParams?.token;
  const token = Array.isArray(raw) ? raw[0] : raw;
  try {
    assertOperatorUiEnabled({ token, headerToken });
  } catch {
    notFound();
  }
}

function operatorHeaderToken(h: Headers): string | null {
  return h.get("x-operator-token") ?? h.get("x-athlete-houze-operator-token");
}

/**
 * Privileged operator queue: signed-in Clerk user plus a valid operator
 * session cookie or matching operator header. Does not honor
 * ENABLE_OPERATOR_UI=true and does not read ?token= query strings.
 */
export async function requireOperatorCredentialPage(): Promise<void> {
  const identity = await getOptionalAuthenticatedIdentity();
  if (!identity.authenticated) {
    notFound();
  }

  if (await hasValidOperatorSession(identity.subject)) {
    return;
  }

  const headerToken = operatorHeaderToken(await headers());
  if (operatorAccessTokenMatches(null, headerToken)) {
    return;
  }

  redirect("/dashboard/proof-sprint-cases/unlock");
}
