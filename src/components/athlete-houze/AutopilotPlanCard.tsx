import { DEMO_AUTOPILOT_MISSIONS } from "@/lib/athlete-houze";

export function AutopilotPlanCard() {
  return (
    <div className="rounded-sm border border-white/10 bg-graphite/60 p-5">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Today&apos;s missions
      </p>
      <p className="mt-1 text-xs text-muted">Draft-only — human review required</p>
      <ul className="mt-4 space-y-3">
        {DEMO_AUTOPILOT_MISSIONS.map((mission) => (
          <li key={mission.id} className="rounded-sm border border-white/10 p-3">
            <p className="font-display text-base text-white">{mission.title}</p>
            <p className="mt-1 text-sm text-muted">{mission.description}</p>
            <p className="mt-2 font-hud text-[10px] uppercase tracking-wider text-electric">
              {mission.draftOnly ? "Draft only" : mission.status}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
