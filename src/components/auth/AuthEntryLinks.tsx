"use client";

import { SignOutButton, useAuth } from "@clerk/nextjs";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { isClerkPublishableKeyConfigured } from "@/lib/auth/clerk-configured";
import { buildAuthEntryHref } from "@/lib/auth/safe-redirect";
import { cn } from "@/lib/cn";

type AuthEntryLinksProps = {
  /** Optional return path after auth (validated server/client by resolver). */
  returnTo?: string | null;
  className?: string;
  /** Compact header style vs stacked prompt style. */
  variant?: "header" | "stack" | "inline";
  /** When true, show Continue setup for signed-in users without implying dashboard access. */
  showContinueSetup?: boolean;
};

function signedOutLinks({
  returnTo,
  className,
  variant,
}: Pick<AuthEntryLinksProps, "returnTo" | "className" | "variant">) {
  const signUpHref = buildAuthEntryHref("sign-up", returnTo ?? null);
  const signInHref = buildAuthEntryHref("sign-in", returnTo ?? null);
  const linkClass =
    variant === "header"
      ? "inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-muted transition hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      : variant === "stack"
        ? "inline-flex min-h-11 w-full items-center justify-center rounded-sm px-4 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        : "inline-flex min-h-11 items-center text-sm text-electric underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60";

  return (
    <div
      className={cn(
        variant === "stack"
          ? "flex flex-col gap-2"
          : "flex flex-wrap items-center gap-3 sm:gap-4",
        className,
      )}
    >
      <PrefetchSafeLink
        href={signUpHref}
        className={cn(
          linkClass,
          variant === "stack" &&
            "bg-gradient-to-r from-gold to-gold-dark font-hud text-[10px] uppercase tracking-wider text-carbon",
          variant === "header" && "text-gold hover:text-white",
        )}
      >
        Create account
      </PrefetchSafeLink>
      <PrefetchSafeLink
        href={signInHref}
        className={cn(
          linkClass,
          variant === "stack" &&
            "border border-white/20 bg-white/5 font-hud text-[10px] uppercase tracking-wider text-white hover:bg-white/10",
        )}
      >
        Sign in
      </PrefetchSafeLink>
    </div>
  );
}

function AuthEntryLinksWithClerk({
  returnTo = null,
  className,
  variant = "header",
  showContinueSetup = true,
}: AuthEntryLinksProps) {
  const { isLoaded, isSignedIn } = useAuth();
  const linkClass =
    variant === "header"
      ? "inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-muted transition hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
      : variant === "stack"
        ? "inline-flex min-h-11 w-full items-center justify-center rounded-sm px-4 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        : "inline-flex min-h-11 items-center text-sm text-electric underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60";

  if (!isLoaded) {
    return <div className={cn("min-h-11 min-w-[8rem]", className)} aria-hidden />;
  }

  if (!isSignedIn) {
    return signedOutLinks({ returnTo, className, variant });
  }

  return (
    <div
      className={cn(
        variant === "stack"
          ? "flex flex-col gap-2"
          : "flex flex-wrap items-center gap-3 sm:gap-4",
        className,
      )}
    >
      {showContinueSetup ? (
        <PrefetchSafeLink href="/dashboard/setup" className={linkClass}>
          Continue setup
        </PrefetchSafeLink>
      ) : (
        <PrefetchSafeLink href="/dashboard" className={linkClass}>
          Dashboard
        </PrefetchSafeLink>
      )}
      <SignOutButton redirectUrl="/football">
        <button type="button" className={linkClass}>
          Sign out
        </button>
      </SignOutButton>
    </div>
  );
}

/**
 * Explicit Create account + Sign in for signed-out visitors.
 * Signed-in users see Continue setup / Dashboard + Sign out instead of redundant auth CTAs.
 * When Clerk is not configured, renders signed-out CTAs without Clerk hooks.
 */
export function AuthEntryLinks(props: AuthEntryLinksProps) {
  if (!isClerkPublishableKeyConfigured()) {
    return signedOutLinks({
      returnTo: props.returnTo,
      className: props.className,
      variant: props.variant ?? "header",
    });
  }
  return <AuthEntryLinksWithClerk {...props} />;
}
