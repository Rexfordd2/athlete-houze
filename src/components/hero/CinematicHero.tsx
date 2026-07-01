"use client";

import { motion } from "framer-motion";
import { AHMonogram } from "@/components/brand/Logo";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { GlowButton } from "@/components/ui/GlowButton";
import { HeroHUDStrip } from "@/components/hud/HUDOverlay";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { goldShimmer, staggerContainer, staggerItem } from "@/lib/motion";

const keywords = [
  "Training",
  "Proof",
  "Profiles",
  "NIL",
  "Sponsors",
  "Opportunity",
];

export function CinematicHero() {
  const reducedMotion = useReducedMotion();

  return (
    <CarbonBackground className="relative flex min-h-[100svh] items-center overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_40%,rgba(77,107,255,0.14),transparent_55%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgba(201,169,98,0.06),transparent_50%)]" />

      {!reducedMotion && (
        <div
          className="hud-scan-line pointer-events-none absolute inset-x-0 top-1/3 h-px bg-gradient-to-r from-transparent via-[#4D6BFF]/40 to-transparent"
          aria-hidden
        />
      )}

      <div className="relative z-20 mx-auto grid w-full max-w-7xl items-center gap-10 px-4 pt-40 pb-20 lg:grid-cols-2 lg:gap-16 lg:pt-44">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="space-y-6 text-center lg:text-left"
        >
          <motion.div variants={staggerItem}>
            <p className="font-display text-xs tracking-[0.35em] text-gold md:text-sm">
              ATHLETE HOUZE
            </p>
          </motion.div>

          <motion.h1
            variants={staggerItem}
            className="font-display text-3xl leading-tight tracking-wide text-white text-balance md:text-4xl lg:text-5xl xl:text-[3.25rem]"
          >
            The Home Base for the{" "}
            <span className="gold-gradient-text">Modern Athlete</span>
          </motion.h1>

          <motion.p
            variants={staggerItem}
            className="mx-auto max-w-xl text-base leading-relaxed text-muted lg:mx-0 md:text-lg"
          >
            Train better. Get noticed. Build your brand. Create a future beyond the
            game.
          </motion.p>

          <motion.p
            variants={staggerItem}
            className="mx-auto max-w-xl text-sm leading-relaxed text-white/70 lg:mx-0 md:text-base"
          >
            Athlete Houze is building one connected platform for training, media,
            NIL, recovery, and athlete growth.
          </motion.p>

          <motion.div
            variants={staggerItem}
            className="flex flex-wrap items-center justify-center gap-x-1 gap-y-1 lg:justify-start"
          >
            {keywords.map((word, i) => (
              <span
                key={word}
                className="font-hud text-[10px] tracking-[0.15em] text-[#6B8AFF] uppercase"
              >
                {word}
                {i < keywords.length - 1 && (
                  <span className="mx-2 text-white/20">·</span>
                )}
              </span>
            ))}
          </motion.div>

          <motion.div variants={staggerItem}>
            <HeroHUDStrip className="justify-center lg:justify-start" />
          </motion.div>

          <motion.div
            variants={staggerItem}
            className="flex flex-col items-center justify-center gap-4 pt-2 sm:flex-row lg:justify-start"
          >
            <GlowButton href="#campus-map">Enter the Campus</GlowButton>
            <GlowButton href="/investor-deck" variant="ghost">
              View Investor Deck
            </GlowButton>
          </motion.div>
        </motion.div>

        <motion.div
          variants={goldShimmer}
          initial="hidden"
          animate="visible"
          className="relative mx-auto flex h-64 w-full max-w-md items-center justify-center lg:mx-0 lg:h-80 lg:max-w-none"
        >
          <div className="absolute inset-0 rounded-sm border border-[#4D6BFF]/20 bg-gradient-to-br from-[#4D6BFF]/10 via-transparent to-gold/5" />
          <div className="absolute inset-4 rounded-sm border border-white/5 bg-carbon/60 backdrop-blur-sm" />
          <div className="relative flex flex-col items-center gap-4 p-8">
            <div className="h-24 w-24 md:h-32 md:w-32">
              <AHMonogram />
            </div>
            <p className="font-hud text-[10px] tracking-[0.3em] text-muted uppercase">
              Campus Status: Online
            </p>
            <p className="text-center font-display text-xs tracking-[0.2em] text-white/80">
              9 CAMPUS AREAS · ONE PLATFORM · NIL READY
            </p>
          </div>
          <div className="hud-bracket absolute inset-0" aria-hidden />
        </motion.div>
      </div>

      {!reducedMotion && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2, duration: 1 }}
          className="absolute bottom-8 left-1/2 z-20 -translate-x-1/2"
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
      )}
    </CarbonBackground>
  );
}
