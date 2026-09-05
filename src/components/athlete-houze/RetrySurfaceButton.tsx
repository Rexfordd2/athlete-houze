"use client";

type RetrySurfaceButtonProps = {
  label?: string;
};

export function RetrySurfaceButton({
  label = "Retry",
}: RetrySurfaceButtonProps) {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="rounded-lg border border-gold/60 px-4 py-2 text-sm text-gold transition hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
    >
      {label}
    </button>
  );
}
