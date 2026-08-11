"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { getSystemModuleById, SYSTEM_NARRATIVE } from "@/lib/athlete-houze/system-stack";
import { DEMO_HUB_ROUTES } from "@/lib/athlete-houze";
import { DemoJourneyLoop } from "./DemoJourneyLoop";
import { ExpandableDetailPanel, LearnMoreButton } from "./ExpandableDetailPanel";
import { FeatureCard } from "./FeatureCard";
import { JourneyTimeline } from "./JourneyTimeline";
import { RoleSwitcher } from "./RoleSwitcher";
import { SystemStackNodes } from "./SystemStackNodes";
import { DEMO_ROLES, type DemoRole } from "./visual-data";
import { staggerContainer, staggerItem } from "./motion-presets";

interface DemoExperienceProps {
  /** Hero is rendered by DemoHubPage above the fold */
  hideHero?: boolean;
}

export function DemoExperience({ hideHero = false }: DemoExperienceProps) {
  const [activeRole, setActiveRole] = useState<DemoRole>("athlete");
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  const role = DEMO_ROLES.find((r) => r.id === activeRole)!;
  const worksNow = DEMO_HUB_ROUTES.filter((r) => r.category === "works-now");

  return (
    <div className="space-y-10">
      {!hideHero ? (
        <section className="relative -mt-1">
          <div className="rounded-2xl border border-white/10 bg-graphite/30 p-4 md:p-5">
            <h1 className="font-display text-xl text-white md:text-2xl">Growth Experience</h1>
            <p className="mt-1 font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
              Live product simulation
            </p>
            <DemoHeroBody activeRole={activeRole} onRoleChange={setActiveRole} role={role} />
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-white/10 bg-graphite/30 p-4 md:p-5">
          <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">Your vantage</p>
          <h2 className="mt-1 font-display text-xl text-white">Choose who you are in the loop</h2>
          <DemoHeroBody activeRole={activeRole} onRoleChange={setActiveRole} role={role} />
        </section>
      )}

      <section>
        <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">Connected surfaces</p>
        <h2 className="mt-2 font-display text-xl text-white">Five workflow surfaces, one spine</h2>
        <div className="mt-6">
          <SystemStackNodes highlightIds={role.highlightModules} />
        </div>
      </section>

      <section>
        <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">Sample journey</p>
        <h2 className="mt-2 font-display text-xl text-white">Jaylen Carter · WR · &apos;27</h2>
        <p className="mt-1 text-sm text-muted">One athlete context — train to visibility.</p>
        <div className="mt-6">
          <JourneyTimeline />
        </div>
      </section>

      <section
        id="see-it-working"
        className="scroll-mt-20 rounded-2xl border border-gold/20 bg-graphite/80 p-6 md:p-8"
      >
        <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
          Open the surfaces
        </p>
        <h2 className="mt-2 font-display text-xl text-white">{SYSTEM_NARRATIVE.headline}</h2>
        <p className="mt-1 text-sm text-muted">{SYSTEM_NARRATIVE.trustLine}</p>

        <motion.div
          className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
        >
          {worksNow.slice(0, 6).map((route) => (
            <motion.div key={`${route.title}-${route.href}`} variants={staggerItem}>
              <FeatureCard
                title={route.title}
                subtitle={route.description.split("—")[0]?.trim()}
                href={route.href}
                compact
              />
            </motion.div>
          ))}
        </motion.div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
        <LearnMoreButton onClick={() => setShowHowItWorks(true)} label="How it works" />
        <Link
          href="/ecosystem-demo"
          className="rounded-lg border border-electric/30 bg-electric/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-electric transition hover:bg-electric/20 focus-ring"
        >
          Full ecosystem vision →
        </Link>
      </section>

      <ExpandableDetailPanel
        open={showHowItWorks}
        onClose={() => setShowHowItWorks(false)}
        title="How it works"
      >
        <div className="space-y-4">
          <p>{SYSTEM_NARRATIVE.spineLine}</p>
          <p>{SYSTEM_NARRATIVE.mvpLine}</p>
          <p className="text-xs text-muted">
            This walkthrough runs on public-safe demo data — no credentials or private athlete
            information required.
          </p>
          <div>
            <p className="mb-2 font-hud text-xs uppercase tracking-wider text-gold">Works now</p>
            <ul className="space-y-2">
              {worksNow.map((r) => (
                <li key={`${r.title}-${r.href}`}>
                  <Link href={r.href} className="text-electric hover:underline">
                    {r.title}
                  </Link>
                  <span className="text-muted"> — {r.description}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </ExpandableDetailPanel>
    </div>
  );
}

function DemoHeroBody({
  activeRole,
  onRoleChange,
  role,
}: {
  activeRole: DemoRole;
  onRoleChange: (role: DemoRole) => void;
  role: (typeof DEMO_ROLES)[number];
}) {
  return (
    <>
      <div className="mt-4 w-full">
        <DemoJourneyLoop />
      </div>

      <div className="mt-4">
        <RoleSwitcher activeRole={activeRole} onChange={onRoleChange} />
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeRole}
          initial={{ opacity: 1, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {role.highlightModules.map((modId) => {
            const mod = getSystemModuleById(modId);
            if (!mod) return null;
            return (
              <FeatureCard
                key={modId}
                title={mod.name}
                subtitle={mod.role}
                role={mod.role}
                accent={role.accent}
                href={mod.href}
                active
              />
            );
          })}
        </motion.div>
      </AnimatePresence>

      <div className="mt-4 flex flex-wrap gap-3">
        <a
          href="#see-it-working"
          className="rounded-lg bg-gradient-to-r from-gold to-gold-dark px-4 py-2.5 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_20px_rgba(201,169,98,0.35)] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open surfaces ↓
        </a>
        <Link
          href="/dashboard/passport"
          className="rounded-lg border border-white/10 px-4 py-2.5 font-hud text-xs uppercase tracking-wider text-muted transition hover:border-electric/40 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
        >
          View passport
        </Link>
      </div>
    </>
  );
}

export { DemoJourneyLoop } from "./DemoJourneyLoop";
