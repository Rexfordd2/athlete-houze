import { cn } from "@/lib/cn";
import type { StartHereView } from "@/lib/next-step/start-here";

const STATE_LABEL = {
  earlier: "Earlier step",
  current: "You are here",
  upcoming: "Later",
} as const;

/**
 * Where the one next step sits in the athlete's first three stages.
 *
 * Orientation only: it has no links or buttons, so the emphasized
 * `NextStepCard` below stays the single thing to act on.
 */
export function StartHerePath({ view }: { view: StartHereView }) {
  return (
    <section
      aria-labelledby="start-here-heading"
      className="space-y-3"
      data-start-here="true"
      data-first-run={view.firstRun ? "true" : "false"}
      data-start-here-stage={view.currentStage}
    >
      <div className="space-y-1">
        <h2
          id="start-here-heading"
          className="font-hud text-[10px] uppercase tracking-[0.22em] text-muted"
        >
          {view.firstRun ? "Start here" : "Your path"}
        </h2>
        {view.firstRun ? (
          <p className="max-w-2xl text-sm text-white/85">
            Welcome to your private athlete workspace. There are three steps,
            one at a time — the card below is the only thing to do right now.
          </p>
        ) : null}
      </div>
      <ol className="grid gap-2 sm:grid-cols-3">
        {view.stages.map((stage, index) => {
          const current = stage.state === "current";
          return (
            <li
              key={stage.id}
              aria-current={current ? "step" : undefined}
              data-start-here-state={stage.state}
              className={cn(
                "rounded-sm border px-3 py-2",
                current
                  ? "border-white/25 bg-white/[0.05]"
                  : "border-white/10 bg-transparent",
              )}
            >
              <p
                className={cn(
                  "font-hud text-[10px] uppercase tracking-[0.16em]",
                  current ? "text-electric" : "text-muted",
                )}
              >
                Step {index + 1} · {STATE_LABEL[stage.state]}
              </p>
              <p
                className={cn(
                  "mt-0.5 text-sm",
                  current ? "text-white" : "text-white/60",
                )}
              >
                {stage.title}
              </p>
              {current ? (
                <p className="mt-1 hidden text-xs leading-snug text-muted sm:block">
                  {stage.summary}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
