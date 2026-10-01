import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { RECRUITING_BOARD_START_PATH } from "@/lib/athlete-houze/athlete-nav";
import type { StudioSessionChoice } from "@/lib/recruiting-board/message-studio/resume-studio-session";

export function StudioSessionPicker({
  sessions,
}: {
  sessions: readonly StudioSessionChoice[];
}) {
  if (sessions.length === 0) {
    return (
      <GlassPanel className="space-y-4">
        <h1 className="font-display text-2xl text-white">Message Studio</h1>
        <p className="text-sm text-muted">
          No recruiting board is ready to resume. Build a board first, then
          return here to write one school message at a time.
        </p>
        <p className="text-xs text-amber-100/90" data-outreach-guarantee="no-auto-send">
          Athlete Houze never auto-sends recruiting messages.
        </p>
        <Link
          href={RECRUITING_BOARD_START_PATH}
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Build a board
        </Link>
      </GlassPanel>
    );
  }

  return (
    <div className="space-y-4">
      <header className="space-y-2">
        <h1 className="font-display text-2xl text-white">Message Studio</h1>
        <p className="text-sm text-muted">
          Choose which recruiting board to open. Studio never guesses when more
          than one authorized session is available.
        </p>
      </header>
      <ul className="space-y-3">
        {sessions.map((session) => (
          <li key={session.sessionId}>
            <GlassPanel className="space-y-2">
              <p className="text-sm font-medium text-white">
                {session.position} · {session.desiredLevelsLabel}
              </p>
              <p className="text-xs text-muted">
                Updated {session.createdDateLabel} · Status: {session.status}
              </p>
              <Link
                href={session.href}
                prefetch={false}
                className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                Open this board
              </Link>
            </GlassPanel>
          </li>
        ))}
      </ul>
    </div>
  );
}
