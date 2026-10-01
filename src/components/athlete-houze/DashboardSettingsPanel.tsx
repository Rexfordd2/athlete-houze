"use client";

import { SignOutButton, UserButton } from "@clerk/nextjs";
import { isClerkPublishableKeyConfigured } from "@/lib/auth/clerk-configured";

const CLERK_CONFIGURED = isClerkPublishableKeyConfigured();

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
      <SignOutButton redirectUrl="/football">
        <button
          type="button"
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-white transition hover:border-gold/40 hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Sign out
        </button>
      </SignOutButton>
    </div>
  );
}
