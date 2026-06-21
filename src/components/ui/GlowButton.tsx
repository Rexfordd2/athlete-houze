"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/cn";

interface GlowButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  variant?: "gold" | "ghost" | "accent";
  accentColor?: string;
  className?: string;
  type?: "button" | "submit";
  disabled?: boolean;
}

export function GlowButton({
  children,
  onClick,
  href,
  variant = "gold",
  accentColor,
  className,
  type = "button",
  disabled,
}: GlowButtonProps) {
  const base =
    "relative inline-flex min-h-11 items-center justify-center px-6 py-3 text-sm font-semibold tracking-wider uppercase transition-all duration-300";

  const variants = {
    gold: "gold-gradient-fill text-carbon hover:shadow-[0_0_30px_rgba(201,169,98,0.4)]",
    ghost:
      "glass-hud text-foreground hover:border-white/25 hover:bg-white/[0.08]",
    accent: "glass-hud text-foreground border-white/15",
  };

  const style =
    variant === "accent" && accentColor
      ? {
          boxShadow: `0 0 20px ${accentColor}33`,
          borderColor: `${accentColor}66`,
        }
      : undefined;

  const content = (
    <motion.span
      whileHover={{ scale: disabled ? 1 : 1.02 }}
      whileTap={{ scale: disabled ? 1 : 0.98 }}
      className={cn(base, variants[variant], disabled && "opacity-50 cursor-not-allowed", className)}
      style={style}
    >
      {children}
    </motion.span>
  );

  if (href) {
    return (
      <a href={href} className="inline-block">
        {content}
      </a>
    );
  }

  return (
    <button type={type} onClick={onClick} disabled={disabled} className="inline-block">
      {content}
    </button>
  );
}
