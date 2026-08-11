import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Page not found | Athlete Houze",
  robots: { index: false, follow: false },
};

const DESTINATIONS = [
  { href: "/", label: "Home" },
  { href: "/dashboard/recruiting-board", label: "Recruiting Board" },
  { href: "/football", label: "Football game plan" },
  { href: "/investors", label: "Investors" },
];

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
        404
      </p>
      <h1 className="font-display text-3xl text-white sm:text-4xl">
        We could not find that page
      </h1>
      <p className="text-sm text-muted">
        The link may be out of date, or the page may have moved. Nothing on your
        account has changed.
      </p>
      <nav aria-label="Suggested destinations">
        <ul className="flex flex-wrap gap-3">
          {DESTINATIONS.map((destination) => (
            <li key={destination.href}>
              <Link
                href={destination.href}
                className="inline-block rounded-lg border border-white/20 px-4 py-2 text-sm text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                {destination.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
