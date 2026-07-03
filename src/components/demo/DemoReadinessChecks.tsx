import { GlassPanel } from "@/components/ui/GlassPanel";
import type { SafeDemoReadinessCheck } from "@/lib/demo";

interface DemoReadinessChecksProps {
  checks: SafeDemoReadinessCheck[];
  blockingFailures?: string[];
  warnings?: string[];
}

const STATUS_STYLES: Record<string, string> = {
  pass: "text-emerald",
  fail: "text-red-400",
  warning: "text-gold",
  not_run: "text-muted",
};

export function DemoReadinessChecks({
  checks,
  blockingFailures = [],
  warnings = [],
}: DemoReadinessChecksProps) {
  const grouped = checks.reduce(
    (acc, check) => {
      const list = acc[check.category] ?? [];
      list.push(check);
      acc[check.category] = list;
      return acc;
    },
    {} as Record<string, SafeDemoReadinessCheck[]>,
  );

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Readiness Checks
      </p>

      {blockingFailures.length > 0 ? (
        <div className="mt-4 rounded-sm border border-red-400/30 bg-red-400/10 p-3">
          <p className="font-hud text-xs uppercase text-red-400">Blocking</p>
          <ul className="mt-2 space-y-1 text-sm text-white">
            {blockingFailures.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="mt-4 rounded-sm border border-gold/30 bg-gold/10 p-3">
          <p className="font-hud text-xs uppercase text-gold">Warnings</p>
          <ul className="mt-2 space-y-1 text-sm text-white">
            {warnings.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-4 space-y-4">
        {Object.entries(grouped).map(([category, categoryChecks]) => (
          <div key={category}>
            <p className="font-hud text-xs uppercase tracking-wider text-muted">
              {category.replace("_", " ")}
            </p>
            <ul className="mt-2 space-y-2">
              {categoryChecks.map((check) => (
                <li
                  key={check.checkKey}
                  className="flex items-start justify-between gap-2 text-sm"
                >
                  <span className="text-white">{check.title}</span>
                  <span
                    className={`shrink-0 font-hud text-xs uppercase ${STATUS_STYLES[check.status]}`}
                  >
                    {check.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </GlassPanel>
  );
}
