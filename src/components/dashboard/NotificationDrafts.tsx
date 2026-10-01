import { GlassPanel } from "@/components/ui/GlassPanel";
import type { NotificationDraftRow } from "@/lib/orchestration/types";

interface NotificationDraftsProps {
  drafts: NotificationDraftRow[];
}

const AUDIENCE_LABELS: Record<string, string> = {
  parent: "Parent Weekly Brief",
  athlete: "Athlete Next Actions",
  operator: "Operator Risk/Review Alert",
  coach: "Coach Brief",
  sponsor: "Sponsor Brief",
};

export function NotificationDrafts({ drafts }: NotificationDraftsProps) {
  const parentDraft = drafts.find((d) => d.audience === "parent");
  const athleteDraft = drafts.find((d) => d.audience === "athlete");
  const operatorDraft = drafts.find((d) => d.audience === "operator");

  const featured = [parentDraft, athleteDraft, operatorDraft].filter(Boolean);

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Notification Drafts
      </p>
      <p className="mt-1 text-xs text-muted">
        Draft messages only — not sent externally.
      </p>

      {featured.length > 0 ? (
        <div className="mt-4 space-y-4">
          {featured.map((draft) =>
            draft ? (
              <div
                key={draft.id}
                className="rounded-sm border border-white/10 bg-white/5 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-hud text-xs uppercase tracking-wider text-white">
                    {AUDIENCE_LABELS[draft.audience] ?? draft.title}
                  </p>
                  <span className="rounded-sm bg-white/10 px-2 py-0.5 text-xs capitalize text-muted">
                    {draft.status}
                  </span>
                </div>
                <p className="mt-2 text-sm font-medium text-white">{draft.title}</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-white/80">
                  {draft.body.length > 280 ? `${draft.body.slice(0, 280)}…` : draft.body}
                </p>
                <p className="mt-2 text-xs text-muted">
                  Channel: {draft.channel.replace("_", " ")}
                </p>
              </div>
            ) : null,
          )}
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">
          No notification drafts yet. Orchestration runs create draft parent, athlete, and operator messages.
        </p>
      )}
    </GlassPanel>
  );
}
