/** Clear private-beta labeling for public pages — not a compliance claim. */
export function BetaStatusNote({ className }: { className?: string }) {
  return (
    <p
      className={
        className ??
        "rounded-sm border border-white/15 bg-white/5 px-3 py-2 text-xs text-muted"
      }
      role="status"
    >
      Athlete Houze is in private beta. Preview tools may be available. Durable private
      athlete profiles require current Privacy and Terms acknowledgement.
    </p>
  );
}
