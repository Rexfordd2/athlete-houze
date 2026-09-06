import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { getOptionalAuthenticatedIdentity } from "@/lib/auth/identity";
import { hasValidOperatorSession } from "@/lib/dev/operator-session";
import { unlockOperatorSessionAction } from "@/app/actions/operator-unlock-actions";
import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ProofSprintOperatorUnlockPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string; limited?: string }>;
}) {
  const identity = await getOptionalAuthenticatedIdentity();
  if (!identity.authenticated) {
    notFound();
  }
  if (await hasValidOperatorSession(identity.subject)) {
    redirect("/dashboard/proof-sprint-cases");
  }

  const params = await searchParams;
  const denied = params.denied === "1";
  const limited = params.limited === "1";

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">Operator</p>
        <h1 className="font-display text-3xl text-white">Unlock Proof Sprint cases</h1>
        <p className="max-w-3xl text-sm text-muted">
          Sign in is not enough. Enter the operator credential from the secret store. It is
          verified on the server and is not stored in the browser or in page links.
        </p>
        <Link href="/dashboard" className="font-hud text-xs uppercase tracking-wider text-muted hover:text-gold">
          ← Dashboard
        </Link>
      </header>

      <GlassPanel className="max-w-lg space-y-4 p-6">
        <form action={unlockOperatorSessionAction} className="space-y-4" method="post">
          <label className="block space-y-2 text-sm text-white/90" htmlFor="operatorCredential">
            Operator credential
            <input
              id="operatorCredential"
              name="operatorCredential"
              type="password"
              required
              autoComplete="off"
              spellCheck={false}
              className="min-h-11 w-full rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            />
          </label>
          <GlowButton type="submit">Unlock operator board</GlowButton>
        </form>
        {denied ? (
          <p className="text-sm text-red-200">Operator access was not granted.</p>
        ) : null}
        {limited ? (
          <p className="text-sm text-red-200">Too many attempts. Try again later.</p>
        ) : null}
      </GlassPanel>
    </div>
  );
}
