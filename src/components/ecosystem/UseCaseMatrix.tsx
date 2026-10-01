import { cn } from "@/lib/cn";
import { ATHLETE_TYPE_IDS, ATHLETE_TYPES, USE_CASE_MATRIX } from "@/lib/ecosystem";
import { MockupNotice } from "./MockupNotice";

export function UseCaseMatrix() {
  return (
    <div className="space-y-6">
      <MockupNotice variant="compact" />
      <p className="max-w-3xl text-sm leading-relaxed text-muted">
        Use case relevance across athlete types. Checkmarks indicate where each
        capability applies; notes clarify context where helpful.
      </p>

      <div className="overflow-x-auto rounded-sm border border-white/10">
        <div className="min-w-[720px]">
          <div
            className="grid border-b border-white/10 bg-white/5"
            style={{
              gridTemplateColumns: `minmax(140px, 1.5fr) repeat(${ATHLETE_TYPE_IDS.length}, minmax(72px, 1fr))`,
            }}
          >
            <div className="sticky left-0 z-10 border-r border-white/10 bg-graphite px-3 py-3 font-hud text-[10px] tracking-wider text-gold uppercase">
              Use Case
            </div>
            {ATHLETE_TYPES.map((type) => (
              <div
                key={type.id}
                className="px-2 py-3 text-center font-hud text-[9px] leading-tight tracking-wider text-muted uppercase"
              >
                {type.name.split(" ")[0]}
              </div>
            ))}
          </div>

          {USE_CASE_MATRIX.map((row, rowIndex) => (
            <div
              key={row.id}
              className={cn(
                "grid border-b border-white/5",
                rowIndex % 2 === 0 ? "bg-transparent" : "bg-white/[0.02]",
              )}
              style={{
                gridTemplateColumns: `minmax(140px, 1.5fr) repeat(${ATHLETE_TYPE_IDS.length}, minmax(72px, 1fr))`,
              }}
            >
              <div className="sticky left-0 z-10 border-r border-white/10 bg-graphite px-3 py-2.5 text-xs text-white/90">
                {row.label}
              </div>
              {ATHLETE_TYPE_IDS.map((typeId) => {
                const cell = row.relevance[typeId];
                return (
                  <div
                    key={typeId}
                    className="flex flex-col items-center justify-center px-1 py-2.5 text-center"
                  >
                    {cell.relevant ? (
                      <>
                        <span className="text-emerald" aria-label="Relevant">
                          ✓
                        </span>
                        {cell.note && (
                          <span className="mt-0.5 text-[9px] leading-tight text-muted">
                            {cell.note}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-white/20">—</span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
