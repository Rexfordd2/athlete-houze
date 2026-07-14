import Link from "next/link";
import { DashboardHeader } from "@/components/athlete-houze/DashboardHeader";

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
            <Link
              href="/privacy"
              className="hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Terms
            </Link>
            <Link
              href="/privacy/request"
              className="hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Data request
            </Link>
            <Link
              href="/demo"
              className="hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Experience
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
