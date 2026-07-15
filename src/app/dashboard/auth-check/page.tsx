import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCheckSignOut } from "@/components/auth/AuthCheckSignOut";
import { getOptionalAuthenticatedIdentity } from "@/lib/auth/identity";

export const metadata: Metadata = {
  title: "Authentication check | Athlete Houze",
  description: "Clerk authentication canary — no athlete data.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Auth canary only. No athlete data, email, provider subject, or tokens.
 * Athlete ownership is intentionally not wired here.
 */
export default async function AuthCheckPage() {
  const identity = await getOptionalAuthenticatedIdentity();
  if (!identity.authenticated) {
    redirect("/sign-in");
  }

  return (
    <main id="main" className="mx-auto max-w-lg px-4 py-16">
      <h1 className="font-hud text-2xl tracking-wide text-white">
        Authentication check
      </h1>
      <p className="mt-4 text-base text-foreground">
        Authentication is active. Athlete ownership setup is the next step.
      </p>
      <p className="mt-2 text-sm text-muted">
        This page confirms a valid session only. It does not load athlete data
        or bind this account to a demo athlete.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <AuthCheckSignOut />
        <Link
          href="/football"
          className="font-hud text-sm text-gold underline-offset-4 hover:underline focus:outline-none focus:ring-2 focus:ring-gold/60"
        >
          Back to football
        </Link>
      </div>
    </main>
  );
}
