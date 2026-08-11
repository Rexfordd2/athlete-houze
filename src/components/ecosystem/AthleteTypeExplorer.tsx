"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { ATHLETE_TYPES } from "@/lib/ecosystem";
import { AthleteTypeCard } from "./AthleteTypeCard";
import { MockupNotice } from "./MockupNotice";

export function AthleteTypeExplorer() {
  const [selectedId, setSelectedId] = useState(ATHLETE_TYPES[0]!.id);
  const selected = ATHLETE_TYPES.find((t) => t.id === selectedId)!;

  return (
    <div className="space-y-6">
      <MockupNotice variant="compact" />
      <p className="max-w-3xl text-sm leading-relaxed text-muted">
        Select an athlete type to see how Athlete Houze supports their specific
        needs across the ecosystem. All journeys are illustrative mockup flows.
      </p>

      <div className="flex gap-2 overflow-x-auto pb-2">
        {ATHLETE_TYPES.map((type) => (
          <button
            key={type.id}
            type="button"
            onClick={() => setSelectedId(type.id)}
            className={cn(
              "shrink-0 rounded-sm border px-3 py-2 font-hud text-[10px] tracking-wider uppercase transition-colors",
              selectedId === type.id
                ? "border-gold/50 bg-gold/10 text-gold-light"
                : "border-white/10 bg-white/5 text-muted hover:border-white/20 hover:text-white",
            )}
          >
            {type.name.split(" / ")[0]}
          </button>
        ))}
      </div>

      <AthleteTypeCard athleteType={selected} />
    </div>
  );
}
