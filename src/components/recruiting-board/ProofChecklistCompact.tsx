import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { buildProofChecklist } from "@/lib/recruiting-board/proof-checklist";
import type { MissingProofItem } from "@/lib/recruiting-board/types";

interface ProofChecklistCompactProps {
  items: MissingProofItem[];
  planHref: string;
}

export function ProofChecklistCompact({ items, planHref }: ProofChecklistCompactProps) {
  const checklist = buildProofChecklist(items);

  if (checklist.length === 0) {
    return null;
  }

  const highPriorityCount = checklist.filter((item) => item.priority === "High").length;
  const preview = checklist.slice(0, 3);

  return (
    <GlassPanel className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg text-white">Proof Checklist</h2>
          <p className="mt-1 text-sm text-muted">
            {checklist.length} update{checklist.length === 1 ? "" : "s"} can strengthen outreach
            {highPriorityCount > 0
              ? ` · ${highPriorityCount} high priorit${highPriorityCount === 1 ? "y" : "ies"}`
              : ""}
            .
          </p>
        </div>
        <Link
          href={planHref}
          className="shrink-0 text-sm font-medium text-gold underline hover:text-gold/90"
        >
          View checklist
        </Link>
      </div>

      <ul className="space-y-2 text-sm text-white/90">
        {preview.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-white/10 bg-black/20 px-3 py-2"
          >
            <span>{item.whatIsMissing}</span>
            <span className="text-xs uppercase tracking-wider text-muted">{item.priority}</span>
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}
