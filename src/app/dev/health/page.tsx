import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { assertDevHealthEnabled } from "@/lib/dev/mvp-guards";
import { formatMissingEnvLabel, runHealthCheck } from "@/lib/dev/health";

export const dynamic = "force-dynamic";

export default async function DevHealthPage() {
  try {
    assertDevHealthEnabled();
  } catch {
    notFound();
  }

  const health = await runHealthCheck(db);

  const rows: Array<{ label: string; value: string | boolean }> = [
    { label: "Database connected", value: health.databaseConnected },
    { label: "Seeded athlete exists", value: health.seededAthleteExists },
    { label: "Athletes", value: String(health.athleteCount) },
    { label: "Agent runs", value: String(health.agentRunCount) },
    { label: "Generated plans", value: String(health.planCount) },
    { label: "Autopilot actions", value: String(health.actionCount) },
    { label: "AI provider", value: health.aiProvider },
    { label: "OpenAI configured", value: health.openaiConfigured },
    {
      label: "Last graph snapshot",
      value: health.lastGraphSnapshotAt ?? "none",
    },
    { label: "Environment", value: health.environmentMode },
    {
      label: "Missing required env",
      value: formatMissingEnvLabel(health.missingRequiredEnvVars),
    },
  ];

  return (
    <div className="min-h-screen bg-void p-8 text-white">
      <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
        Developer Health
      </p>
      <h1 className="mt-2 font-display text-3xl">Autopilot MVP Diagnostics</h1>
      <p className="mt-2 text-sm text-muted">Local debugging only — not for production.</p>

      {health.error ? (
        <p className="mt-6 rounded-sm border border-red-400/30 bg-red-400/10 p-4 text-sm text-red-200">
          {health.error}
        </p>
      ) : null}

      <dl className="mt-8 max-w-lg space-y-4">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between border-b border-white/10 pb-3"
          >
            <dt className="text-sm text-muted">{row.label}</dt>
            <dd className="font-hud text-sm">
              {typeof row.value === "boolean" ? (
                <span className={row.value ? "text-emerald" : "text-red-300"}>
                  {row.value ? "true" : "false"}
                </span>
              ) : (
                row.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
