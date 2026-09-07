import { GlassPanel } from "@/components/ui/GlassPanel";
import type { FamilySummaryModel } from "@/lib/support-team/family-summary";

/**
 * Printable family view. Every value comes from a saved record, so a family
 * with no Proof Sprint purchase still gets a real summary.
 */
export function FamilySummaryPanel({
  summary,
  heading = "Family summary",
}: {
  summary: FamilySummaryModel;
  heading?: string;
}) {
  return (
    <GlassPanel className="print:border-none print:bg-transparent print:text-black">
      <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-gold print:text-black">
        {heading}
      </h2>

      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-xs uppercase tracking-wide text-muted print:text-black">
            Review cadence
          </dt>
          <dd className="text-white/85 print:text-black">
            {summary.lastCheckInAt
              ? `Last check-in ${new Date(summary.lastCheckInAt).toLocaleDateString()}${
                  summary.daysSinceLastCheckIn != null
                    ? ` (${summary.daysSinceLastCheckIn} days ago)`
                    : ""
                }`
              : "No check-in has been submitted yet."}
          </dd>
        </div>

        <div>
          <dt className="text-xs uppercase tracking-wide text-muted print:text-black">
            Team
          </dt>
          <dd className="text-white/85 print:text-black">
            {summary.members.length === 0 ? (
              "No parents, coaches, or trainers are linked yet."
            ) : (
              <ul className="space-y-1">
                {summary.members.map((member, index) => (
                  <li key={`${member.roleLabel}-${index}`}>
                    {member.displayLabel ?? member.roleLabel} · {member.roleLabel}{" "}
                    · {member.status}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>

        <div>
          <dt className="text-xs uppercase tracking-wide text-muted print:text-black">
            Open asks
          </dt>
          <dd className="text-white/85 print:text-black">
            {summary.openAsks.length === 0 ? (
              "Nothing is outstanding."
            ) : (
              <ul className="space-y-1">
                {summary.openAsks.map((ask, index) => (
                  <li key={`${ask.label}-${index}`}>
                    {ask.label}
                    {ask.dueAt
                      ? ` · due ${new Date(ask.dueAt).toLocaleDateString()}`
                      : ""}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>

        {summary.openBarrierDomains.length > 0 ? (
          <div>
            <dt className="text-xs uppercase tracking-wide text-muted print:text-black">
              Recorded barriers
            </dt>
            <dd className="text-white/85 print:text-black">
              {summary.openBarrierDomains.join(", ")}
            </dd>
          </div>
        ) : null}

        <div>
          <dt className="text-xs uppercase tracking-wide text-muted print:text-black">
            Youth handling
          </dt>
          <dd className="text-white/85 print:text-black">
            {summary.isYouth
              ? `Treated as a youth athlete. ${summary.youthExplanation}`
              : `Treated as an adult athlete. ${summary.youthExplanation}`}
          </dd>
        </div>
      </dl>

      <p className="mt-4 text-xs text-muted print:text-black">
        {summary.provenanceNote}
      </p>
    </GlassPanel>
  );
}
