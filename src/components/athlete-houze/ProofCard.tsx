import type { ProofAsset } from "@/lib/athlete-houze/types";

interface ProofCardProps {
  asset: ProofAsset;
}

export function ProofCard({ asset }: ProofCardProps) {
  return (
    <article className="rounded-sm border border-white/10 bg-graphite/60 p-4">
      <p className="font-hud text-[10px] uppercase tracking-wider text-gold">{asset.type}</p>
      <h3 className="mt-1 font-display text-lg text-white">{asset.title}</h3>
      <p className="mt-2 text-sm text-muted">{asset.summary}</p>
      <p className="mt-3 text-xs text-white/50">Captured {asset.capturedAt}</p>
    </article>
  );
}
