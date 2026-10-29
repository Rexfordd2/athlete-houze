import { AHMonogram } from "@/components/brand/Logo";
import {
  FIRST_PARTY_APPS,
  dataLinkStatus,
  formatNameList,
  type DataLinkTone,
} from "@/lib/athlete-houze/ecosystem-home";
import { DataLinkDot } from "./badges";

const ORBIT_RADIUS = 38;

const LINE_STYLE: Record<DataLinkTone, { stroke: string; dash?: string; flow?: boolean }> = {
  active: { stroke: "rgba(0,180,255,0.75)", dash: "3 3", flow: true },
  ready: { stroke: "rgba(201,169,98,0.7)", dash: "1.5 2" },
  planned: { stroke: "rgba(255,255,255,0.25)", dash: "0.6 1.8" },
  link: { stroke: "rgba(255,255,255,0.35)" },
};

function nodePosition(index: number, count: number) {
  const angle = ((-90 + (360 / count) * index) * Math.PI) / 180;
  return {
    x: 50 + ORBIT_RADIUS * Math.cos(angle),
    y: 50 + ORBIT_RADIUS * Math.sin(angle),
  };
}

/**
 * Hero illustration: Athlete Houze at the center, first-party apps around it.
 * Connector style reflects the registry data-link status, never a per-athlete
 * connection. Read as a single image; the app cards below carry the links.
 */
export function HubOrbit() {
  const nodes = FIRST_PARTY_APPS.map((app, index) => ({
    app,
    status: dataLinkStatus(app.provider),
    ...nodePosition(index, FIRST_PARTY_APPS.length),
  }));

  const description = `Athlete Houze at the center as the intelligence hub, surrounded by its first-party apps: ${formatNameList(
    nodes.map(({ app, status }) => `${app.name} (${status.label.toLowerCase()})`),
  )}.`;

  return (
    <div
      role="img"
      aria-label={description}
      data-testid="hub-orbit"
      className="relative mx-auto aspect-square w-full max-w-[min(100%,30rem)]"
    >
      <div
        aria-hidden
        className="absolute inset-[12%] rounded-full bg-[radial-gradient(circle,rgba(0,180,255,0.18),transparent_70%)]"
      />

      <div aria-hidden className="hub-orbit-spin absolute inset-0">
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <circle
            cx="50"
            cy="50"
            r="47"
            fill="none"
            stroke="rgba(201,169,98,0.18)"
            strokeWidth="0.25"
            strokeDasharray="0.5 2.5"
          />
          {Array.from({ length: 12 }, (_, i) => {
            const angle = (i * 30 * Math.PI) / 180;
            return (
              <circle
                key={i}
                cx={50 + 47 * Math.cos(angle)}
                cy={50 + 47 * Math.sin(angle)}
                r="0.6"
                fill={i % 3 === 0 ? "rgba(201,169,98,0.8)" : "rgba(0,180,255,0.5)"}
              />
            );
          })}
        </svg>
      </div>

      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        <circle
          cx="50"
          cy="50"
          r={ORBIT_RADIUS}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="0.3"
        />
        {nodes.map(({ app, status, x, y }) => {
          const style = LINE_STYLE[status.tone];
          return (
            <line
              key={app.provider}
              x1="50"
              y1="50"
              x2={x}
              y2={y}
              stroke={style.stroke}
              strokeWidth="0.45"
              strokeDasharray={style.dash}
              strokeLinecap="round"
              className={style.flow ? "hub-flow-line" : undefined}
            />
          );
        })}
      </svg>

      <div
        aria-hidden
        className="absolute left-1/2 top-1/2 flex aspect-square w-[38%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-gold/40 bg-graphite/95 text-center shadow-[0_0_48px_rgba(201,169,98,0.18),inset_0_0_24px_rgba(0,180,255,0.12)]"
      >
        <div className="h-8 w-8 sm:h-11 sm:w-11">
          <AHMonogram />
        </div>
        <p className="mt-1.5 font-display text-[8px] tracking-[0.2em] text-white sm:text-[10px]">
          ATHLETE HOUZE
        </p>
        <p className="mt-0.5 font-hud text-[9px] font-semibold uppercase tracking-[0.18em] text-electric sm:text-[11px]">
          Intelligence hub
        </p>
      </div>

      {nodes.map(({ app, status, x, y }) => (
        <div
          key={app.provider}
          aria-hidden
          className="absolute w-[30%] max-w-[9.5rem] -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${x}%`, top: `${y}%` }}
        >
          <div
            className={`rounded-lg border bg-carbon/95 px-2 py-1.5 text-center shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${
              app.featured ? "border-gold/50" : "border-white/15"
            }`}
          >
            <p className="font-hud text-[10px] font-semibold uppercase leading-tight tracking-wide text-white sm:text-xs">
              {app.name}
            </p>
            <p className="mt-0.5 flex items-center justify-center gap-1 font-hud text-[9px] uppercase tracking-wide text-muted sm:text-[10px]">
              <DataLinkDot tone={status.tone} className="h-1.5 w-1.5" />
              {status.label}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
