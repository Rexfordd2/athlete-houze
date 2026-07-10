import Link from "next/link";
import { DashboardHeader } from "@/components/athlete-houze/DashboardHeader";
import { FOUNDER_TOOLS_LINK } from "@/components/athlete-houze/SystemNav";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-carbon">
      <DashboardHeader />
      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6">{children}</main>
      <footer className="border-t border-white/10 bg-graphite/40">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs text-muted">Momentum, not magic.</p>
          <div className="flex flex-wrap gap-4 font-hud text-[10px] uppercase tracking-wider text-muted">
            <Link href="/demo" className="hover:text-gold">
              Experience
            </Link>
            <Link href="/dashboard/profile" className="hover:text-gold">
              Opportunity Profile
            </Link>
            <Link href="/dashboard/pilot-proof" className="hover:text-gold">
              Pilot Proof
            </Link>
            <Link href="/dashboard/gtm-proof" className="hover:text-gold">
              GTM Pipeline
            </Link>
            <Link href="/dashboard/deployment" className="hover:text-gold">
              Deployment
            </Link>
            <Link href={FOUNDER_TOOLS_LINK.href} className="hover:text-gold">
              {FOUNDER_TOOLS_LINK.label}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
