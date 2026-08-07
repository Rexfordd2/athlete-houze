"use client";

import { motion } from "framer-motion";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { cn } from "@/lib/cn";
import { IconChevronRight } from "./icons";

interface FeatureCardProps {
  title: string;
  subtitle?: string;
  role?: string;
  accent?: string;
  href?: string;
  active?: boolean;
  compact?: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
}

export function FeatureCard({
  title,
  subtitle,
  role,
  accent = "#00b4ff",
  href,
  active = false,
  compact = false,
  onClick,
  children,
}: FeatureCardProps) {
  const inner = (
    <>
      {role ? (
        <p
          className="font-hud text-[10px] uppercase tracking-wider"
          style={{ color: accent }}
        >
          {role}
        </p>
      ) : null}
      <h3
        className={cn(
          "font-display text-white transition-colors group-hover:text-gold-light",
          compact ? "mt-1 text-sm" : "mt-2 text-lg",
        )}
      >
        {title}
      </h3>
      {subtitle ? (
        <p className={cn("text-muted", compact ? "mt-1 text-xs" : "mt-2 text-sm")}>
          {subtitle}
        </p>
      ) : null}
      {children}
      {href ? (
        <span className="mt-2 inline-flex items-center gap-1 font-hud text-[9px] uppercase tracking-wider text-electric opacity-80 transition group-hover:opacity-100">
          Open
          <IconChevronRight className="h-3 w-3" />
        </span>
      ) : null}
      {active ? (
        <motion.div
          layoutId="feature-active-ring"
          className="pointer-events-none absolute inset-0 rounded-lg ring-2 ring-electric/60"
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
        />
      ) : null}
    </>
  );

  const className = cn(
    "group relative overflow-hidden rounded-lg border bg-graphite/60 backdrop-blur-sm transition duration-300",
    "hover:-translate-y-1 hover:border-gold/30 hover:shadow-[0_8px_32px_rgba(0,180,255,0.12)]",
    "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
    active ? "border-electric/50 bg-graphite/80" : "border-white/10",
    compact ? "p-3" : "p-5",
  );

  if (href) {
    return (
      <motion.div whileHover={{ y: -4 }} transition={{ duration: 0.2 }}>
        <PrefetchSafeLink
          href={href}
          className={className}
          aria-label={`Open ${title}`}
        >
          {inner}
        </PrefetchSafeLink>
      </motion.div>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      className={cn(className, "w-full text-left")}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
    >
      {inner}
    </motion.button>
  );
}
