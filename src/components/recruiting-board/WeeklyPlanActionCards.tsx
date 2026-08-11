import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { WeeklyPlanAction } from "@/lib/recruiting-board/build-weekly-plan-actions";
import { cn } from "@/lib/cn";

interface WeeklyPlanActionCardsProps {
  primary: WeeklyPlanAction[];
  secondary: WeeklyPlanAction[];
}

function ownerLabel(owner: WeeklyPlanAction["owner"]): string {
  switch (owner) {
    case "parent":
      return "Parent";
    case "coach":
      return "Coach";
    case "trainer":
      return "Trainer";
    case "support_team":
      return "Support team";
    default:
      return "Athlete";
  }
}

function ActionCard({
  action,
  index,
  priority,
}: {
  action: WeeklyPlanAction;
  index?: number;
  priority: "primary" | "secondary";
}) {
  return (
    <li>
      <GlassPanel
        className={cn(
          "space-y-2 p-4",
          priority === "primary" && "border border-gold/25 bg-gold/5",
          action.completed && "opacity-70",
        )}
        data-weekly-action={priority}
        data-action-id={action.id}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-sm font-medium text-white">
            {typeof index === "number" ? `${index}. ` : ""}
            {action.title}
          </p>
          <span className="rounded-sm bg-white/10 px-2 py-1 text-[10px] uppercase text-muted">
            {priority}
          </span>
        </div>
        <dl className="grid gap-1.5 text-xs text-muted sm:grid-cols-2">
          <div>
            <dt className="uppercase tracking-wider">Owner</dt>
            <dd className="text-white/85">{ownerLabel(action.owner)}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-wider">Due</dt>
            <dd className="text-white/85">{action.dueDate ?? "Not set"}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="uppercase tracking-wider">Reason</dt>
            <dd className="text-white/85">{action.reason}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="uppercase tracking-wider">Linked school or Journey</dt>
            <dd className="text-white/85">
              {action.linkedSchoolOrJourneyDomain ?? "General recruiting"}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="uppercase tracking-wider">Evidence required</dt>
            <dd className="text-white/85">{action.evidenceRequired}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-wider">Completion</dt>
            <dd className="text-white/85">{action.completed ? "Done" : "Open"}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-wider">Barrier</dt>
            <dd className="text-white/85">{action.barrier ?? "None noted"}</dd>
          </div>
        </dl>
        {action.href ? (
          <Link
            href={action.href}
            className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Open →
          </Link>
        ) : null}
      </GlassPanel>
    </li>
  );
}

export function WeeklyPlanActionCards({
  primary,
  secondary,
}: WeeklyPlanActionCardsProps) {
  return (
    <section className="space-y-4" aria-labelledby="weekly-actions-heading">
      <div>
        <h2 id="weekly-actions-heading" className="font-display text-lg text-white">
          This week&apos;s actions
        </h2>
        <p className="mt-1 text-sm text-muted">
          Up to three primary actions. Secondary items are optional.
        </p>
      </div>
      <ul className="space-y-3">
        {primary.map((action, i) => (
          <ActionCard key={action.id} action={action} index={i + 1} priority="primary" />
        ))}
      </ul>
      {primary.length === 0 ? (
        <p className="text-sm text-muted" data-empty-state="weekly-primary">
          Primary actions appear when your board session is ready.
        </p>
      ) : null}
      {secondary.length > 0 ? (
        <>
          <h3 className="font-hud text-xs uppercase tracking-wider text-muted">
            Optional secondary
          </h3>
          <ul className="space-y-3">
            {secondary.map((action) => (
              <ActionCard key={action.id} action={action} priority="secondary" />
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
