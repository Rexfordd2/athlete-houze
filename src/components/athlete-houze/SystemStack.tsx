import Link from "next/link";
import {
  SYSTEM_LAYER_LABELS,
  SYSTEM_MODULES,
  type SystemLayer,
} from "@/lib/athlete-houze/system-stack";

const LAYER_ORDER: SystemLayer[] = ["core", "surface", "vision"];

export function SystemStack() {
  return (
    <div className="space-y-8">
      {LAYER_ORDER.map((layer) => {
        const modules = SYSTEM_MODULES.filter((m) => m.layer === layer);
        return (
          <section key={layer}>
            <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
              {SYSTEM_LAYER_LABELS[layer]}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map((mod) => {
                const inner = (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
                        {mod.role}
                      </p>
                      <span className="font-hud text-[10px] uppercase tracking-wider text-muted">
                        {mod.availability}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-lg text-white group-hover:text-gold-light">
                      {mod.name}
                    </h3>
                    <p className="mt-2 text-sm text-muted">{mod.description}</p>
                  </>
                );

                if (mod.href) {
                  return (
                    <Link
                      key={mod.id}
                      href={mod.href}
                      className="group rounded-sm border border-white/10 bg-graphite/60 p-5 transition hover:border-gold/40"
                    >
                      {inner}
                    </Link>
                  );
                }

                return (
                  <div
                    key={mod.id}
                    className="rounded-sm border border-white/10 bg-graphite/60 p-5"
                  >
                    {inner}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
