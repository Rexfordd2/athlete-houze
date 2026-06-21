"use client";

import { motion } from "framer-motion";
import { AHMonogram } from "@/components/brand/Logo";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { GlowButton } from "@/components/ui/GlowButton";
import { HeroHUDStrip } from "@/components/hud/HUDOverlay";
import { goldShimmer, staggerContainer, staggerItem } from "@/lib/motion";

export function CinematicHero() {
  return (
    <CarbonBackground className="relative flex min-h-[100svh] items-center justify-center">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,rgba(0,180,255,0.08),transparent_60%)]" />

      <div className="relative z-20 mx-auto max-w-5xl px-4 pt-24 pb-16 text-center">
        <motion.div
          variants={goldShimmer}
          initial="hidden"
          animate="visible"
          className="mx-auto mb-8 h-20 w-20 md:h-28 md:w-28"
        >
          <AHMonogram />
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="space-y-6"
        >
          <motion.div variants={staggerItem}>
            <p className="font-display text-xs tracking-[0.35em] text-gold md:text-sm">
              ATHLETE HOUZE
            </p>
          </motion.div>

          <motion.h1
            variants={staggerItem}
            className="font-display text-3xl leading-tight tracking-wide text-white text-balance md:text-5xl lg:text-6xl"
          >
            The Virtual
            <br />
            <span className="gold-gradient-text">Performance Campus</span>
          </motion.h1>

          <motion.p
            variants={staggerItem}
            className="font-accent text-lg text-gold-light italic md:text-2xl"
          >
            Building the Future of the Athlete Economy
          </motion.p>

          <motion.p
            variants={staggerItem}
            className="mx-auto max-w-2xl text-base leading-relaxed text-muted md:text-lg"
          >
            A luxury digital destination where nine integrated districts converge —
            performance, innovation, NIL, recovery, education, and media — into one
            investor-ready athlete development ecosystem.
          </motion.p>

          <motion.div variants={staggerItem}>
            <HeroHUDStrip className="justify-center" />
          </motion.div>

          <motion.div
            variants={staggerItem}
            className="flex flex-col items-center justify-center gap-4 pt-4 sm:flex-row"
          >
            <GlowButton href="#campus-map">Explore Campus</GlowButton>
            <GlowButton href="#investor" variant="ghost">
              Request Investor Deck
            </GlowButton>
          </motion.div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2, duration: 1 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2"
        >
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
            className="flex flex-col items-center gap-2"
          >
            <span className="font-hud text-[10px] tracking-[0.25em] text-muted uppercase">
              Scroll to Enter
            </span>
            <div className="h-8 w-px bg-gradient-to-b from-gold/60 to-transparent" />
          </motion.div>
        </motion.div>
      </div>
    </CarbonBackground>
  );
}
