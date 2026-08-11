"use client";

import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/cn";
import type { DemoRole } from "./visual-data";
import { DEMO_ROLES } from "./visual-data";

interface RoleSwitcherProps {
  activeRole: DemoRole;
  onChange: (role: DemoRole) => void;
  className?: string;
}

export function RoleSwitcher({ activeRole, onChange, className }: RoleSwitcherProps) {
  const active = DEMO_ROLES.find((r) => r.id === activeRole);

  return (
    <div className={className} role="tablist" aria-label="Demo role selector">
      <div className="flex flex-wrap gap-2">
        {DEMO_ROLES.map((role) => (
          <button
            key={role.id}
            type="button"
            role="tab"
            aria-selected={activeRole === role.id}
            aria-label={`View as ${role.label}`}
            onClick={() => onChange(role.id)}
            className={cn(
              "relative min-h-[44px] rounded-full px-4 py-2.5 font-hud text-xs uppercase tracking-wider transition focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
              activeRole === role.id
                ? "text-carbon"
                : "border border-white/10 text-muted hover:border-white/20 hover:text-white",
            )}
          >
            {activeRole === role.id ? (
              <motion.span
                layoutId="role-pill"
                className="absolute inset-0 rounded-full"
                style={{ background: role.accent }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            ) : null}
            <span className="relative z-10">{role.shortLabel}</span>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        {active ? (
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="mt-4 rounded-lg border border-white/10 bg-carbon/40 px-4 py-3"
            role="tabpanel"
            aria-label={`${active.label} view`}
          >
            <h3 className="font-display text-xl text-white">{active.headline}</h3>
            <p className="mt-1 text-sm text-muted">{active.benefit}</p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
