"use client";

import { motion } from "framer-motion";
import { AHMonogram } from "@/components/brand/Logo";
import { GlowButton } from "@/components/ui/GlowButton";

export function SiteChrome() {
  return (
    <header className="fixed top-0 right-0 left-0 z-50 flex items-center justify-between px-4 py-4 md:px-8">
      <motion.a
        href="#"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-3"
      >
        <div className="h-9 w-9">
          <AHMonogram />
        </div>
        <div className="hidden sm:block">
          <p className="font-display text-[10px] tracking-[0.25em] text-white">ATHLETE</p>
          <p className="font-display text-[10px] tracking-[0.35em] text-gold">HOUZE</p>
        </div>
      </motion.a>

      <motion.nav
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="flex items-center gap-4"
      >
        <a
          href="#campus-map"
          className="font-hud hidden text-xs tracking-widest text-muted uppercase transition-colors hover:text-white md:block"
        >
          Campus
        </a>
        <a
          href="#districts"
          className="font-hud hidden text-xs tracking-widest text-muted uppercase transition-colors hover:text-white md:block"
        >
          Districts
        </a>
        <GlowButton href="#investor" variant="ghost" className="!px-4 !py-2 !text-xs">
          Investor Briefing
        </GlowButton>
      </motion.nav>
    </header>
  );
}
