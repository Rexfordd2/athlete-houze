import { GlassPanel } from "@/components/ui/GlassPanel";
import { DemoActions } from "./DemoActions";
import { DemoFeedbackNotes } from "./DemoFeedbackNotes";
import { DemoReadinessChecks } from "./DemoReadinessChecks";
import { DemoReadinessScore } from "./DemoReadinessScore";
import { DemoRouteCard } from "./DemoRouteCard";
import { DemoScriptPanel } from "./DemoScriptPanel";
import { DemoWalkthrough } from "./DemoWalkthrough";
import type { DemoDashboard } from "@/lib/demo";

interface DemoDashboardProps {
  dashboard: DemoDashboard;
  mutationsEnabled?: boolean;
  resetEnabled?: boolean;
}

export function DemoDashboardView({
  dashboard,
  mutationsEnabled = true,
  resetEnabled = false,
}: DemoDashboardProps) {
  const blockingFailures = dashboard.readinessChecks
    .filter((c) => c.status === "fail")
    .map((c) => c.title);
  const warnings = dashboard.readinessChecks
    .filter((c) => c.status === "warning")
    .map((c) => c.title);

  return (
    <div className="space-y-8">
      <section className="grid gap-4 lg:grid-cols-3">
        <DemoReadinessScore
          score={dashboard.readinessScore}
          status={dashboard.session?.status}
        />
        <div className="lg:col-span-2">
          <GlassPanel>
            <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
              Demo Athlete Summary
            </p>
            {dashboard.demoAthleteSummary ? (
              <div className="mt-3 grid gap-2 text-sm text-white sm:grid-cols-2">
                <p>
                  {dashboard.demoAthleteSummary.displayName ?? "Demo Athlete"}
                </p>
                <p className="text-muted">
                  Graph: {dashboard.demoAthleteSummary.hasGraph ? "✓" : "—"} ·
                  Plan: {dashboard.demoAthleteSummary.hasPlan ? "✓" : "—"} ·
                  Actions: {dashboard.demoAthleteSummary.hasActions ? "✓" : "—"}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted">Demo athlete not found.</p>
            )}
            {dashboard.missingItems.length > 0 ? (
              <ul className="mt-4 space-y-1 text-sm text-gold">
                {dashboard.missingItems.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            ) : null}
          </GlassPanel>
        </div>
      </section>

      <DemoActions
        sessionKey={dashboard.session?.sessionKey ?? "founder-demo-main"}
        audience={dashboard.session?.audience ?? "general"}
        mutationsEnabled={mutationsEnabled}
        resetEnabled={resetEnabled}
      />

      <DemoWalkthrough
        steps={dashboard.walkthroughSteps}
        activeStepKey={dashboard.session?.activeStepKey}
      />

      <section>
        <p className="mb-4 font-hud text-xs uppercase tracking-[0.2em] text-muted">
          Route Cards
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          {dashboard.routeMap.map((step) => (
            <DemoRouteCard
              key={step.stepKey}
              step={step}
              sharePath={dashboard.publicShareState.sharePath}
              audience={dashboard.session?.audience ?? "general"}
            />
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <DemoScriptPanel script={dashboard.founderTalkTrack} />
        <DemoReadinessChecks
          checks={dashboard.readinessChecks}
          blockingFailures={blockingFailures}
          warnings={warnings}
        />
      </section>

      <DemoFeedbackNotes notes={dashboard.feedbackNotes} />
    </div>
  );
}
