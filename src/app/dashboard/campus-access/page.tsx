import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { getOwnershipStore, requireCurrentInternalUser } from "@/lib/auth";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { hasEntitlement } from "@/lib/access";
import { resolveUserAccess } from "@/lib/access/store";

export const dynamic = "force-dynamic";

export default async function CampusAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ organizationId?: string }>;
}) {
  let userId: string;
  try {
    const user = await requireCurrentInternalUser(getOwnershipStore());
    userId = user.id;
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      redirect("/sign-in");
    }
    redirect("/dashboard/access-denied");
  }

  const organizationId = (await searchParams).organizationId?.trim() ?? null;
  const access = await resolveUserAccess(db, {
    userId,
    organizationId,
  }).catch(() => null);

  if (!access || !hasEntitlement(access, "campus.dashboard")) {
    return (
      <AthleteSurfaceState
        kind="forbidden"
        title="Campus Access is not on this plan"
        body="Athlete Houze Campus Access is an organization entitlement billed through Athlete Houze. This page does not list other campuses or athletes."
      >
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white"
        >
          Back to Home
        </Link>
      </AthleteSurfaceState>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Athlete Houze Campus Access
        </p>
        <h1 className="font-display text-2xl text-white sm:text-3xl">Campus</h1>
        <p className="max-w-2xl text-sm text-muted">
          Organization-level view over athletes you are explicitly authorized to
          see. Sharing a campus never exposes another athlete&apos;s private
          record.
        </p>
      </header>
      <section className="glass-hud space-y-3 rounded-sm border border-white/10 p-4 sm:p-6">
        <h2 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Entitlements on this account
        </h2>
        <ul className="flex flex-wrap gap-2">
          {[...access.entitlements].map((key) => (
            <li
              key={key}
              className="rounded-sm border border-white/15 px-2 py-1 font-hud text-[10px] uppercase tracking-wider text-muted"
            >
              {key}
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted">
          Plans: {access.planCodes.join(", ") || "none"}. Billing for Campus
          Access is owned by Athlete Houze — connected apps do not sell this
          product.
        </p>
      </section>
    </div>
  );
}
