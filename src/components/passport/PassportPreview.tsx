import { GlassPanel } from "@/components/ui/GlassPanel";
import type { AthletePassportRow } from "@/db/schema/passport";

interface PassportPreviewProps {
  passport: AthletePassportRow | null;
}

export function PassportPreview({ passport }: PassportPreviewProps) {
  if (!passport) {
    return (
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Passport Preview
        </p>
        <p className="mt-3 text-sm text-muted">
          No passport draft yet. Use Generate Passport Draft to create one.
        </p>
      </GlassPanel>
    );
  }

  return (
    <GlassPanel accentColor="#c9a962">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Passport Preview
      </p>
      <h3 className="mt-2 font-display text-2xl text-white">{passport.displayName}</h3>
      {passport.headline ? (
        <p className="mt-1 text-sm text-electric">{passport.headline}</p>
      ) : null}
      <div className="mt-4 grid gap-3 text-sm text-white/85">
        {passport.bio ? <p>{passport.bio}</p> : null}
        {passport.athleteStory ? (
          <p className="text-muted">{passport.athleteStory}</p>
        ) : null}
        {passport.strengths.length > 0 ? (
          <div>
            <p className="font-hud text-xs uppercase text-gold">Strengths</p>
            <ul className="mt-1 list-inside list-disc">
              {passport.strengths.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {passport.developmentFocus.length > 0 ? (
          <div>
            <p className="font-hud text-xs uppercase text-gold">Development Focus</p>
            <ul className="mt-1 list-inside list-disc">
              {passport.developmentFocus.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {passport.recruitingFitSummary ? (
          <div>
            <p className="font-hud text-xs uppercase text-muted">Recruiting Fit</p>
            <p>{passport.recruitingFitSummary}</p>
          </div>
        ) : null}
        {passport.sponsorFitSummary ? (
          <div>
            <p className="font-hud text-xs uppercase text-muted">Sponsor Fit</p>
            <p>{passport.sponsorFitSummary}</p>
          </div>
        ) : null}
      </div>
    </GlassPanel>
  );
}
