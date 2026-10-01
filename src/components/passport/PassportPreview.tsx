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

      {/*
        The facts a coach reads first, shown so the athlete can check them
        against their own record. "Not recorded" is the honest value for a
        school with no supported record — a target college is not one.
      */}
      <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-3">
        {[
          { label: "Position", value: passport.primaryPosition },
          { label: "Class", value: passport.graduationYear },
          { label: "Current school", value: passport.schoolName },
        ].map((fact) => (
          <div key={fact.label}>
            <dt className="text-xs uppercase tracking-wider text-muted">
              {fact.label}
            </dt>
            <dd
              className="mt-0.5 text-sm text-white"
              data-passport-fact={fact.label}
            >
              {fact.value ? fact.value : <span className="text-muted">Not recorded</span>}
            </dd>
          </div>
        ))}
      </dl>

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
