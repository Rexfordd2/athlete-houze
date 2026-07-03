import Link from "next/link";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-carbon">
      <header className="border-b border-white/10 bg-graphite/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div>
            <p className="font-display text-sm tracking-widest text-gold">
              ATHLETE HOUZE
            </p>
            <h1 className="font-hud text-lg text-white">Autopilot Dashboard</h1>
          </div>
          <nav className="flex gap-4 font-hud text-sm uppercase tracking-wider">
            <Link href="/dashboard" className="text-gold hover:text-gold-light">
              Momentum
            </Link>
            <Link
              href="/dashboard/profile"
              className="text-muted hover:text-white"
            >
              NIL Roster
            </Link>
            <Link
              href="/dashboard/passport"
              className="text-muted hover:text-white"
            >
              Passport
            </Link>
            <Link
              href="/dashboard/pilot-proof"
              className="text-muted hover:text-white"
            >
              Pilot Proof
            </Link>
            <Link
              href="/dashboard/gtm-proof"
              className="text-muted hover:text-white"
            >
              GTM Proof
            </Link>
            <Link
              href="/dashboard/demo"
              className="text-muted hover:text-white"
            >
              Demo
            </Link>
            <Link href="/" className="text-muted hover:text-white">
              Campus
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
