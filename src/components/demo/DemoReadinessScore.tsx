interface DemoReadinessScoreProps {
  score: number;
  status?: string;
}

export function DemoReadinessScore({ score, status }: DemoReadinessScoreProps) {
  const color =
    score >= 80 ? "text-emerald" : score >= 50 ? "text-gold" : "text-red-400";

  return (
    <div className="glass-hud rounded-sm p-6 text-center">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
        Demo Readiness
      </p>
      <p className={`mt-2 font-display text-5xl ${color}`}>{score}</p>
      <p className="mt-1 text-sm text-muted">out of 100</p>
      {status ? (
        <p className="mt-3 font-hud text-xs uppercase tracking-wider text-gold">
          {status.replace("_", " ")}
        </p>
      ) : null}
    </div>
  );
}
