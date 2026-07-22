import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SignInPanel } from "@/components/auth/SignInPanel";

export const metadata: Metadata = {
  title: "Sign in | Athlete Houze",
  description: "Sign in to Athlete Houze football beta preview.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function SignInPage() {
  return (
    <main
      id="main"
      className="flex min-h-full flex-col items-center justify-center px-4 py-12"
    >
      <h1 className="mb-2 font-hud text-2xl tracking-wide text-white">
        Sign in
      </h1>
      <p className="mb-6 max-w-md text-center text-sm text-muted">
        Welcome back. If your session expired, sign in again to return to your
        private athlete tools. New here? Create an account first.
      </p>
      <Suspense fallback={<div className="min-h-[20rem] w-full max-w-md" />}>
        <SignInPanel />
      </Suspense>
      <div className="mt-8 flex flex-col items-center gap-3 text-sm">
        <p className="text-muted">New to Athlete Houze?</p>
        <Link
          href="/sign-up"
          className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-gold hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Create account
        </Link>
      </div>
    </main>
  );
}
