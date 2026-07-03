import { GlassPanel } from "@/components/ui/GlassPanel";
import type { SafeFoundingPackage } from "@/lib/pilot-proof/types";

interface FoundingPackagesTableProps {
  packages: SafeFoundingPackage[];
}

export function FoundingPackagesTable({ packages }: FoundingPackagesTableProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Founding Athlete Packages
      </p>
      {packages.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No founding packages yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 font-hud text-xs uppercase text-muted">
                <th className="pb-2 pr-4">Package</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2 pr-4">Payment</th>
                <th className="pb-2 pr-4">Deliverables</th>
                <th className="pb-2">Links</th>
              </tr>
            </thead>
            <tbody>
              {packages.map((pkg) => (
                <tr key={pkg.id} className="border-b border-white/5">
                  <td className="py-2 pr-4 text-white">{pkg.packageName}</td>
                  <td className="py-2 pr-4 text-muted">{pkg.status}</td>
                  <td className="py-2 pr-4 text-muted">{pkg.paymentStatus}</td>
                  <td className="py-2 pr-4 text-muted">
                    {pkg.completedDeliverables.length}/{pkg.deliverables.length}
                  </td>
                  <td className="py-2 text-xs text-muted">
                    {pkg.passportId ? "passport " : ""}
                    {pkg.shareLinkId ? "share " : ""}
                    {pkg.assessmentReportId ? "report" : ""}
                    {!pkg.passportId && !pkg.shareLinkId && !pkg.assessmentReportId
                      ? "—"
                      : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </GlassPanel>
  );
}
