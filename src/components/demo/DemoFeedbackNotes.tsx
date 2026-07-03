import { GlassPanel } from "@/components/ui/GlassPanel";
import type { SafeDemoFeedbackNote } from "@/lib/demo";

interface DemoFeedbackNotesProps {
  notes: SafeDemoFeedbackNote[];
}

export function DemoFeedbackNotes({ notes }: DemoFeedbackNotesProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Demo Feedback Notes
      </p>
      {notes.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No feedback recorded yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {notes.map((note) => (
            <li
              key={note.id}
              className="rounded-sm border border-white/10 bg-white/5 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-hud text-xs uppercase text-gold">
                  {note.audience} · {note.sentiment}
                </span>
                {note.followUpNeeded ? (
                  <span className="font-hud text-xs text-electric">
                    Follow-up needed
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-sm text-white">{note.note}</p>
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}
