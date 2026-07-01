"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useId, useRef } from "react";
import { BuildingIcon } from "@/components/icons/EcosystemIcons";
import { GlowButton } from "@/components/ui/GlowButton";
import type { Building } from "@/lib/buildings";
import { modalOverlay, modalPanel } from "@/lib/motion";

interface BuildingModalProps {
  building: Building | null;
  onClose: () => void;
  onEnter: (building: Building) => void;
}

export function BuildingModal({ building, onClose, onEnter }: BuildingModalProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!building) return;

    triggerRef.current = document.activeElement as HTMLElement;
    closeRef.current?.focus();
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }

      if (e.key !== "Tab" || !panelRef.current) return;

      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
      triggerRef.current?.focus();
    };
  }, [building, onClose]);

  const scrollToMap = () => {
    onClose();
    document.getElementById("campus-map")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <AnimatePresence>
      {building && (
        <motion.div
          variants={modalOverlay}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm md:items-center md:p-6"
          onClick={onClose}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            variants={modalPanel}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="glass-hud hud-bracket max-h-[90svh] w-full max-w-2xl overflow-y-auto rounded-t-lg p-6 md:rounded-sm md:p-8"
            style={{ borderTopColor: building.accentColor, borderTopWidth: 3 }}
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <div
                  className="flex h-16 w-16 shrink-0 items-center justify-center p-3"
                  style={{ backgroundColor: `${building.accentColor}18` }}
                >
                  <BuildingIcon
                    id={building.iconId}
                    color={building.accentColor}
                    className="h-12 w-12"
                  />
                </div>
                <div>
                  <h2
                    id={titleId}
                    className="font-display text-xl tracking-wide text-white md:text-2xl"
                  >
                    {building.name}
                  </h2>
                  <p
                    className="mt-1 font-hud text-sm"
                    style={{ color: building.accentColor }}
                  >
                    {building.tagline}
                  </p>
                </div>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                className="focus-ring glass-hud flex h-10 w-10 shrink-0 items-center justify-center text-muted transition-colors hover:text-white"
                aria-label="Close campus area details"
              >
                ✕
              </button>
            </div>

            <div className="space-y-6">
              <div>
                <h3 className="font-hud text-[10px] tracking-[0.25em] text-gold uppercase">
                  What It Does
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted md:text-base">
                  {building.role}
                </p>
              </div>

              <div>
                <h3 className="font-hud text-[10px] tracking-[0.25em] text-gold uppercase">
                  Visual Identity
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {building.visualIdentity}
                </p>
              </div>

              <div>
                <h3 className="font-hud text-[10px] tracking-[0.25em] text-gold uppercase">
                  Capabilities
                </h3>
                <ul className="mt-3 space-y-2">
                  {building.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-3 font-hud text-sm text-white/90"
                    >
                      <span
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: building.accentColor }}
                      />
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <GlowButton
                  variant="accent"
                  accentColor={building.accentColor}
                  onClick={() => onEnter(building)}
                >
                  {building.ctaLabel}
                </GlowButton>
                <GlowButton variant="ghost" onClick={scrollToMap}>
                  Explore Campus Map
                </GlowButton>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
