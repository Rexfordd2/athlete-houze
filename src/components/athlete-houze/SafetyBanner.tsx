import { ECOSYSTEM_PUBLIC_DISCLAIMER } from "@/lib/athlete-houze";

interface SafetyBannerProps {
  message?: string;
}

export function SafetyBanner({ message = ECOSYSTEM_PUBLIC_DISCLAIMER }: SafetyBannerProps) {
  return (
    <div
      role="note"
      className="rounded-sm border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-100/90"
    >
      {message}
    </div>
  );
}
