import { GlassPanel } from "@/components/ui/GlassPanel";
import type { AssessmentEventRow } from "@/db/schema/pilot-proof";
import type { SafeEventRegistration } from "@/lib/pilot-proof/types";

interface AssessmentEventsTableProps {
  events: AssessmentEventRow[];
  registrations: SafeEventRegistration[];
}

export function AssessmentEventsTable({
  events,
  registrations,
}: AssessmentEventsTableProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Assessment Events
      </p>
      {events.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No assessment events yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 font-hud text-xs uppercase text-muted">
                <th className="pb-2 pr-4">Event</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2 pr-4">Date</th>
                <th className="pb-2 pr-4">Registered</th>
                <th className="pb-2">Offer</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id} className="border-b border-white/5">
                  <td className="py-2 pr-4 text-white">{event.title}</td>
                  <td className="py-2 pr-4 text-muted">{event.status}</td>
                  <td className="py-2 pr-4 text-muted">
                    {event.eventDate ?? "TBD"}
                  </td>
                  <td className="py-2 pr-4 text-white">
                    {event.registeredAthleteCount}/{event.targetAthleteCount}
                  </td>
                  <td className="py-2 text-muted">
                    {event.offerName
                      ? `${event.offerName}${event.offerPriceCents ? ` · $${(event.offerPriceCents / 100).toFixed(0)}` : ""}`
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {registrations.length > 0 ? (
        <div className="mt-4">
          <p className="font-hud text-xs uppercase text-muted">Registrations</p>
          <ul className="mt-2 space-y-1 text-sm">
            {registrations.map((r) => (
              <li key={r.id} className="text-muted">
                {r.prospectName ?? `Athlete ${r.athleteId?.slice(0, 8) ?? "prospect"}`}
                {" · "}
                <span className="text-white">{r.status}</span>
                {r.sport ? ` · ${r.sport}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </GlassPanel>
  );
}
