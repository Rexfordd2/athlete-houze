"use server";

import { redirect } from "next/navigation";
import { getOptionalAuthenticatedIdentity } from "@/lib/auth/identity";
import { operatorAccessTokenMatches } from "@/lib/dev/mvp-guards";
import {
  clearOperatorSessionCookie,
  writeOperatorSessionCookie,
} from "@/lib/dev/operator-session";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function unlockOperatorSessionAction(formData: FormData) {
  const identity = await getOptionalAuthenticatedIdentity();
  if (!identity.authenticated) {
    redirect("/sign-in?redirect=%2Fdashboard%2Fproof-sprint-cases%2Funlock");
  }

  const limited = checkRateLimit(`operator-unlock:${identity.subject}`, {
    limit: 8,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.ok) {
    redirect("/dashboard/proof-sprint-cases/unlock?limited=1");
  }

  const submitted = String(formData.get("operatorCredential") ?? "");
  if (!operatorAccessTokenMatches(submitted, null)) {
    redirect("/dashboard/proof-sprint-cases/unlock?denied=1");
  }

  const wrote = await writeOperatorSessionCookie(identity.subject);
  if (!wrote) {
    redirect("/dashboard/proof-sprint-cases/unlock?denied=1");
  }

  redirect("/dashboard/proof-sprint-cases");
}

export async function endOperatorSessionAction() {
  await clearOperatorSessionCookie();
  redirect("/dashboard/proof-sprint-cases/unlock");
}
