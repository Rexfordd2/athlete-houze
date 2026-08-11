import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { buildProofChecklist, type ProofChecklistItem } from "@/lib/recruiting-board/proof-checklist";
import type { MissingProofItem } from "@/lib/recruiting-board/types";
import { cn } from "@/lib/cn";

const PRIORITY_STYLES = {
  High: "border-amber-500/30 bg-amber-500/10 text-amber-100",
  Medium: "border-sky-500/30 bg-sky-500/10 text-sky-100",
  Low: "border-white/15 bg-white/5 text-white/80",
} as const;

const PROOF_CHECKLIST_INTRO =
  "These updates can help coaches learn about you faster. Only share public links and info you are okay sharing.";

interface ProofChecklistProps {
  items: MissingProofItem[];
  setupHref?: string;
}

function ProofChecklistCard({ item }: { item: ProofChecklistItem }) {
  return (
    <li className="rounded-sm border border-white/10 bg-black/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-medium text-white">{item.whatIsMissing}</h3>
        <span
          className={cn(
            "rounded-sm border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider",
            PRIORITY_STYLES[item.priority],
          )}
        >
          {item.priority}
        </span>
      </div>

      <dl className="mt-3 space-y-2 text-sm">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wider text-muted">
            Why it matters
          </dt>
          <dd className="mt-1 text-white/90">{item.whyItMatters}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wider text-muted">
            How to fix
          </dt>
          <dd className="mt-1 text-white/90">{item.howToFix}</dd>
        </div>
      </dl>
    </li>
  );
}

export function ProofChecklist({ items, setupHref }: ProofChecklistProps) {
  const checklist = buildProofChecklist(items);

  if (checklist.length === 0) {
    return (
      <GlassPanel>
        <h2 className="font-display text-xl text-white">What to add</h2>
        <p className="mt-2 text-sm text-white/90">
          Your film and profile links look good. Double-check them before you reach out.
        </p>
      </GlassPanel>
    );
  }

  return (
    <section className="space-y-4">
      <GlassPanel className="space-y-3">
        <div>
          <h2 className="font-display text-xl text-white">What to add</h2>
          <p className="mt-2 text-sm text-muted">{PROOF_CHECKLIST_INTRO}</p>
        </div>
        {setupHref && (
          <p className="text-sm text-white/90">
            Update your info on the{" "}
            <Link href={setupHref} className="text-gold underline">
              setup page
            </Link>
            .
          </p>
        )}
      </GlassPanel>

      <ul className="space-y-3">
        {checklist.map((item) => (
          <ProofChecklistCard key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}
