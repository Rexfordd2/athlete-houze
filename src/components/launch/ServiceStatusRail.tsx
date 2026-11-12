import {
  SERVICE_STATUSES,
  SERVICE_STATUS_LABEL,
  type ServiceStatus,
} from "@/lib/launch-fulfillment/lifecycle";

export function ServiceStatusRail({ status }: { status: ServiceStatus }) {
  return (
    <ol aria-label="Service status" className="grid gap-2 sm:grid-cols-5">
      {SERVICE_STATUSES.map((item) => {
        const current = item === status;
        return (
          <li
            key={item}
            aria-current={current ? "step" : undefined}
            className={
              current
                ? "rounded-sm border border-gold/50 bg-gold/10 px-3 py-3 text-sm text-white"
                : "rounded-sm border border-white/10 px-3 py-3 text-sm text-muted"
            }
          >
            <span className="font-hud text-[10px] uppercase tracking-[0.16em]">
              {current ? "Current" : "Stage"}
            </span>
            <span className="mt-1 block text-white/90">{SERVICE_STATUS_LABEL[item]}</span>
          </li>
        );
      })}
    </ol>
  );
}
