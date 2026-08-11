"use client";

import { SignOutButton } from "@clerk/nextjs";

/** Sign-out returns to the public football lead magnet. */
export function AuthCheckSignOut() {
  return (
    <SignOutButton redirectUrl="/football">
      <button
        type="button"
        className="rounded-sm border border-gold/40 bg-carbon px-4 py-2 font-hud text-sm text-white transition hover:border-gold/70 focus:outline-none focus:ring-2 focus:ring-gold/60"
      >
        Sign out
      </button>
    </SignOutButton>
  );
}
