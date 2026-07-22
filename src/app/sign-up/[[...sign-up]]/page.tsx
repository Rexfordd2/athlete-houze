import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SignUpPanel } from "@/components/auth/SignUpPanel";

export const metadata: Metadata = {
  title: "Sign up | Athlete Houze",
  description: "Create an Athlete Houze football beta preview account.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function SignUpPage() {
  return (
    <main
      id="main"
      className="flex min-h-full flex-col items-center justify-center px-4 py-12"
    >
      <h1 className="mb-2 font-hud text-2xl tracking-wide text-white">
        Create account
      </h1>
      <p className="mb-6 max-w-md text-center text-sm text-muted">
        Create your Athlete Houze account to save your recruiting board and open
        your private athlete dashboard.
      </p>
      <Suspense fallback={<div className="min-h-[20rem] w-full max-w-md" />}>
        <SignUpPanel />
      </Suspense>
      <div className="mt-8 flex flex-col items-center gap-3 text-sm">
        <p className="text-muted">Already have an account?</p>
        <Link
          href="/sign-in"
          className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-electric hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Sign in
        </Link>
      </div>
    </main>
  );
}
