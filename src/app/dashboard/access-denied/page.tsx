import Link from "next/link";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";

export const dynamic = "force-dynamic";

export default function AccessDeniedPage() {
  return (
    <AthleteSurfaceState
      kind="forbidden"
      title="Access denied"
      body="You do not have access to this athlete workspace. This page does not confirm whether another profile exists."
    >
      <Link
        href="/dashboard"
        className="rounded-lg border border-gold/60 px-4 py-2 text-sm text-gold transition hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        Home
      </Link>
      <Link
        href="/dashboard/settings"
        className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        Settings
      </Link>
    </AthleteSurfaceState>
  );
}
