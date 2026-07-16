import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { requireCurrentInternalUser, getOwnershipStore } from "@/lib/auth";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { AccountDisabledError } from "@/lib/auth/internal-user";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Honest empty state when a signed-in user has no owned athlete yet.
 * Never falls back to DEMO_ATHLETE_ID.
 */
export default async function DashboardSetupPage() {
  const store = getOwnershipStore();
  try {
    await requireCurrentInternalUser(store);
  } catch (err) {
    if (
      err instanceof AuthenticationRequiredError ||
      err instanceof AccountDisabledError
    ) {
      redirect("/sign-in");
    }
    throw err;
  }

  const user = await requireCurrentInternalUser(store);
  const relationships = await store.listActiveRelationshipsForUser(user.id);
  if (relationships.some((r) => r.relationshipType === "athlete_self")) {
    redirect("/dashboard");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <GlassPanel className="space-y-4 p-6">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Private beta · Athlete ownership
        </p>
        <h1 className="font-display text-2xl text-white">
          No athlete profile linked yet
        </h1>
        <p className="text-sm text-muted">
          You are signed in, but this account does not own a recruiting board yet.
          Start with the free football game plan, then use Save Board while signed in
          to claim your private board. Demo athlete data is never shared across accounts.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/football">
            <GlowButton type="button" className="min-h-11 px-4 py-2 text-sm">
              Build football game plan
            </GlowButton>
          </Link>
          <Link
            href="/dashboard/auth-check"
            className="inline-flex min-h-11 items-center text-sm text-electric hover:underline"
          >
            Auth status
          </Link>
        </div>
      </GlassPanel>
    </div>
  );
}
