import { GlassPanel } from "@/components/ui/GlassPanel";

interface AthleteGraphSummaryProps {
  displayName: string;
  gradYear: number;
  archetype: string;
  brandLane: string;
  strengths: string[];
  weaknesses: string[];
  targetSchools: string[];
  momentumSignals?: string[];
}

export function AthleteGraphSummary({
  displayName,
  gradYear,
  archetype,
  brandLane,
  strengths,
  weaknesses,
  targetSchools,
  momentumSignals = [],
}: AthleteGraphSummaryProps) {
  return (
    <GlassPanel accentColor="#00b4ff">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
        Athlete Graph Summary
      </p>
      <h3 className="mt-2 font-display text-xl text-white">{displayName}</h3>
      <p className="text-sm text-muted">
        Class of {gradYear} · {archetype}
      </p>
      <p className="mt-3 text-sm italic text-white/80">{brandLane}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <p className="font-hud text-xs uppercase text-emerald">Strengths</p>
          <ul className="mt-1 list-inside list-disc text-sm text-white/85">
            {strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-hud text-xs uppercase text-gold">Focus Areas</p>
          <ul className="mt-1 list-inside list-disc text-sm text-white/85">
            {weaknesses.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-4 font-hud text-xs uppercase text-muted">Target Schools</p>
      <p className="text-sm text-white/85">{targetSchools.join(" · ")}</p>
      {momentumSignals.length > 0 ? (
        <>
          <p className="mt-4 font-hud text-xs uppercase text-muted">Top Signals</p>
          <ul className="mt-1 list-inside list-disc text-sm text-white/85">
            {momentumSignals.slice(0, 4).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </>
      ) : null}
    </GlassPanel>
  );
}
