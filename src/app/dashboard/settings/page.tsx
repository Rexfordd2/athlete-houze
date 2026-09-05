import Link from "next/link";
import { DashboardSettingsPanel } from "@/components/athlete-houze/DashboardSettingsPanel";

export const dynamic = "force-dynamic";

export default function DashboardSettingsPage() {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <DashboardSettingsPanel />
      <ul className="space-y-2 text-sm">
        <li>
          <Link
            href="/privacy"
            prefetch={false}
            className="text-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Privacy
          </Link>
        </li>
        <li>
          <Link
            href="/terms"
            prefetch={false}
            className="text-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Terms
          </Link>
        </li>
        <li>
          <Link
            href="/privacy/request"
            prefetch={false}
            className="text-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Data request
          </Link>
        </li>
      </ul>
    </div>
  );
}
