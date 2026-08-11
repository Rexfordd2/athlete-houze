"use client";

import { useState } from "react";
import { ATHLETE_TYPES } from "@/lib/athlete-houze";

export function AthleteTypeGrid() {
  const [selectedId, setSelectedId] = useState(ATHLETE_TYPES[0]!.id);
  const selected = ATHLETE_TYPES.find((t) => t.id === selectedId)!;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {ATHLETE_TYPES.map((type) => (
          <button
            key={type.id}
            type="button"
            onClick={() => setSelectedId(type.id)}
            className={`rounded-sm border px-3 py-1.5 font-hud text-[10px] uppercase tracking-wider transition ${
              selectedId === type.id
                ? "border-gold bg-gold/15 text-gold"
                : "border-white/15 text-muted hover:border-white/30"
            }`}
          >
            {type.name}
          </button>
        ))}
      </div>
      <article className="rounded-sm border border-white/10 bg-graphite/60 p-5">
        <h3 className="font-display text-xl text-white">{selected.name}</h3>
        {selected.ageRange ? (
          <p className="mt-1 text-xs text-muted">{selected.ageRange}</p>
        ) : null}
        <p className="mt-3 text-sm text-muted">{selected.primaryProblem}</p>
        <p className="mt-2 text-sm text-white/90">{selected.houzeRole}</p>
        <p className="mt-4 font-hud text-[10px] uppercase tracking-wider text-gold">
          Modules: {selected.modules.join(", ")}
        </p>
      </article>
    </div>
  );
}
