import Link from "next/link";
import type { DemoRouteCard } from "@/lib/athlete-houze/types";

interface RouteCardGridProps {
  routes: DemoRouteCard[];
}

export function RouteCardGrid({ routes }: RouteCardGridProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {routes.map((route) => (
        <Link
          key={route.href}
          href={route.href}
          className="group rounded-sm border border-white/10 bg-graphite/60 p-5 transition hover:border-gold/40"
        >
          <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
            {route.availability}
          </p>
          <h3 className="mt-2 font-display text-lg text-white group-hover:text-gold-light">
            {route.title}
          </h3>
          <p className="mt-2 text-sm text-muted">{route.description}</p>
        </Link>
      ))}
    </div>
  );
}
