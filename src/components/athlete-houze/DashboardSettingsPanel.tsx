"use client";

import { SignOutButton, useClerk, UserButton } from "@clerk/nextjs";
import { isClerkPublishableKeyConfigured } from "@/lib/auth/clerk-configured";

const CLERK_CONFIGURED = isClerkPublishableKeyConfigured();

/**
 * Clerk's click handler is attached as soon as React hydrates, which is
 * before `Clerk.loaded`. A click in that gap never reaches the session API.
 * The control stays disabled until the loaded client has a session to revoke.
 */
function SettingsSignOut() {
  const clerk = useClerk();
  const canSignOut = clerk.loaded && Boolean(clerk.session);
  return (
    <SignOutButton redirectUrl="/">
      <button
        type="button"
        disabled={!canSignOut}
        className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-white transition hover:border-gold/40 hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:cursor-wait disabled:opacity-60"
      >
        Sign out
      </button>
    </SignOutButton>
  );
}

export function DashboardSettingsPanel() {
  if (!CLERK_CONFIGURED) {
    return (
      <p className="text-sm text-muted">
        Account controls are unavailable on this environment.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <UserButton />
      <SettingsSignOut />
    </div>
  );
}
