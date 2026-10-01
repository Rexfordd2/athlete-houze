export function AnnouncementBar() {
  return (
    <div
      className="fixed top-0 right-0 left-0 z-[60] border-b border-gold/25 bg-carbon/95 px-4 py-2.5 text-center backdrop-blur-xl"
      role="banner"
      aria-label="Athlete Houze mission"
    >
      <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
        Private beta
      </p>
      <p className="font-display text-sm tracking-wide text-white md:text-base">
        Get Better. Get Seen. Organize Proof. Build Trusted Momentum.
      </p>
      <p className="mx-auto mt-1 max-w-2xl text-xs leading-relaxed text-muted md:text-sm">
        Athlete Houze helps athletes train, document proof, and become
        recruiting-ready — without outcome guarantees.
      </p>
    </div>
  );
}
