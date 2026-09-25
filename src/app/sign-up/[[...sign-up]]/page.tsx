import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SignUpPanel } from "@/components/auth/SignUpPanel";
import {
  SHARING_IS_SEPARATE_COPY,
  privateSavingCopy,
} from "@/lib/athlete-houze/athlete-workspace-copy";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";

export const metadata: Metadata = {
  title: "Sign up | Athlete Houze",
  description: "Create an Athlete Houze private beta account.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function SignUpPage() {
  const privateSavingEnabled = isPrivateOnboardingLegalAllowed();
  return (
    <main
      id="main"
      className="flex min-h-full flex-col items-center justify-center px-4 py-12"
    >
      <h1 className="mb-2 font-hud text-2xl tracking-wide text-white">
        Create account
      </h1>
      <p className="mb-2 max-w-md text-center text-sm text-muted">
        Join the Athlete Houze private beta. Your account opens a private athlete
        workspace with one clear next step.
      </p>
      <p
        className="mb-1 max-w-md text-center text-xs leading-relaxed text-white/80"
        data-private-saving={privateSavingEnabled ? "available" : "paused"}
      >
        {privateSavingCopy(privateSavingEnabled)}
      </p>
      <p className="mb-3 max-w-md text-center text-xs leading-relaxed text-white/80">
        {SHARING_IS_SEPARATE_COPY}
      </p>
      <p className="mb-6 max-w-md text-center text-xs leading-relaxed text-muted">
        You must be 13 or older. Athletes ages 13–17 need a parent or legal guardian.
        By creating an account, you agree to the{" "}
        <Link href="/terms" className="text-electric hover:underline">Terms</Link>
        {" "}and acknowledge the{" "}
        <Link href="/privacy" className="text-electric hover:underline">Privacy notice</Link>.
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
