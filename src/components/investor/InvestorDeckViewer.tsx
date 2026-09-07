"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AHMonogram } from "@/components/brand/Logo";
import { GlowButton } from "@/components/ui/GlowButton";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import {
  type InvestorDeckSlide,
  getDeckSlideSrc,
  investorDeckSlides,
} from "@/lib/investor-deck";

/**
 * Title card for sections whose narrative is approved but whose visual has not
 * been produced. Shows the real headline and says so plainly rather than
 * rendering an error that reads like a broken asset.
 */
function PendingVisualCard({
  slide,
  compact,
}: {
  slide: InvestorDeckSlide;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex aspect-video flex-col justify-center gap-2 bg-gradient-to-br from-graphite to-carbon text-left ${
        compact ? "p-2" : "p-8 md:p-12"
      }`}
    >
      <p
        className={`font-hud tracking-[0.25em] text-gold uppercase ${
          compact ? "text-[6px]" : "text-[10px]"
        }`}
      >
        {slide.id}
      </p>
      <p
        className={`font-display leading-snug text-white ${
          compact ? "line-clamp-3 text-[7px]" : "text-lg md:text-3xl"
        }`}
      >
        {slide.title}
      </p>
      {!compact ? (
        <p className="mt-3 font-hud text-xs tracking-wide text-muted">
          Visual in production — the section content above is final.
        </p>
      ) : null}
    </div>
  );
}

function SlideImage({
  src,
  alt,
  priority,
  lazy,
  className,
}: {
  src: string;
  alt: string;
  priority?: boolean;
  lazy?: boolean;
  className?: string;
}) {
  const [error, setError] = useState(false);

  if (error) {
    return (
      <div
        role="alert"
        className="flex aspect-video items-center justify-center bg-graphite p-8 text-center"
      >
        <p className="font-hud text-sm text-muted">
          This slide image did not load. Try reloading the page.
        </p>
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={1920}
      height={1080}
      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 90vw, 1152px"
      className={className}
      priority={priority}
      loading={lazy ? "lazy" : undefined}
      onError={() => setError(true)}
    />
  );
}

export function InvestorDeckViewer() {
  const [activeIndex, setActiveIndex] = useState(0);
  const reducedMotion = useReducedMotion();
  const total = investorDeckSlides.length;
  const activeSlide = investorDeckSlides[activeIndex];

  const goNext = useCallback(() => {
    setActiveIndex((i) => Math.min(i + 1, total - 1));
  }, [total]);

  const goPrev = useCallback(() => {
    setActiveIndex((i) => Math.max(i - 1, 0));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev]);

  return (
    <CarbonBackground className="min-h-[100svh]">
      <header className="fixed top-0 right-0 left-0 z-50 flex items-center justify-between border-b border-white/10 bg-carbon/80 px-4 py-4 backdrop-blur-xl md:px-8">
        <Link href="/" className="focus-ring flex items-center gap-3 rounded-sm">
          <div className="h-8 w-8">
            <AHMonogram />
          </div>
          <span className="font-display text-[10px] tracking-[0.2em] text-white">
            ATHLETE HOUZE
          </span>
        </Link>
        <p className="font-hud text-xs tracking-[0.15em] text-muted uppercase hidden sm:block">
          Investor Deck
        </p>
        <GlowButton href="/#investor" variant="ghost" className="!px-4 !py-2 !text-xs">
          Back to Campus
        </GlowButton>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-24 pb-32 md:px-8">
        <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-hud text-[10px] tracking-[0.25em] text-gold uppercase">
              Slide {activeSlide.id} of {total}
            </p>
            <h1
              className="mt-2 font-display text-lg tracking-wide text-white md:text-xl"
              aria-live="polite"
              aria-atomic="true"
            >
              {activeSlide.title}
            </h1>
          </div>
          <div className="flex gap-2">
            <GlowButton
              variant="ghost"
              onClick={goPrev}
              disabled={activeIndex === 0}
              className="!px-4 !py-2 !text-xs"
            >
              Previous
            </GlowButton>
            <GlowButton
              variant="ghost"
              onClick={goNext}
              disabled={activeIndex === total - 1}
              className="!px-4 !py-2 !text-xs"
            >
              Next
            </GlowButton>
          </div>
        </div>

        {/*
          The slide slides in from the right, which at 320px pushed its own box
          8px past the viewport mid-transition. The carousel gets its own
          clipping viewport so the travel is contained by the deck instead of by
          the document.
        */}
        <div className="overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSlide.id}
              initial={{ opacity: 0, x: reducedMotion ? 0 : 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: reducedMotion ? 0 : -24 }}
              transition={{
                duration: reducedMotion ? 0 : 0.35,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="overflow-hidden rounded-sm border border-white/10 shadow-[0_0_60px_rgba(0,180,255,0.08)]"
            >
              {activeSlide.visualStatus === "pending" ? (
                <PendingVisualCard slide={activeSlide} />
              ) : (
                <SlideImage
                  src={getDeckSlideSrc(activeSlide.filename)}
                  alt={activeSlide.title}
                  priority={activeIndex === 0}
                  className="h-auto w-full"
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-8 grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-10">
          {investorDeckSlides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => setActiveIndex(index)}
              className={`focus-ring overflow-hidden rounded-sm border transition-all ${
                index === activeIndex
                  ? "border-gold ring-1 ring-gold/50"
                  : "border-white/10 opacity-60 hover:opacity-100"
              }`}
              aria-label={
                slide.visualStatus === "pending"
                  ? `Go to slide ${slide.id}: ${slide.title} (visual in production)`
                  : `Go to slide ${slide.id}: ${slide.title}`
              }
              aria-current={index === activeIndex ? "true" : undefined}
            >
              {slide.visualStatus === "pending" ? (
                <PendingVisualCard slide={slide} compact />
              ) : (
                <SlideImage
                  src={getDeckSlideSrc(slide.filename)}
                  alt=""
                  lazy
                  className="h-auto w-full"
                />
              )}
            </button>
          ))}
        </div>
      </main>
    </CarbonBackground>
  );
}
