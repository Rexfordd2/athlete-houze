import type { SafeOutreachDraft } from "@/lib/gtm-proof/types";
import { GlassPanel } from "@/components/ui/GlassPanel";

interface OutreachDraftsPanelProps {
  drafts: SafeOutreachDraft[];
}

export function OutreachDraftsPanel({ drafts }: OutreachDraftsPanelProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Outreach Drafts
      </p>
      <p className="mt-1 text-xs text-muted">
        Drafts only — no email, SMS, or external sending
      </p>
      {drafts.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No outreach drafts yet</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {drafts.map((draft) => (
            <li
              key={draft.id}
              className="rounded border border-white/5 bg-white/5 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-hud text-xs uppercase text-electric">
                  {draft.audience} · {draft.draftType.replace(/_/g, " ")}
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase text-muted">
                  {draft.status}
                </span>
              </div>
              <p className="mt-2 font-medium text-white">{draft.title}</p>
              <p className="mt-1 line-clamp-3 text-sm text-muted">{draft.body}</p>
              <p className="mt-2 text-[10px] uppercase text-muted">
                Channel: {draft.channel.replace(/_/g, " ")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}
