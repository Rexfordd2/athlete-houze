"use client";

import { motion } from "framer-motion";
import { BuildingIcon } from "@/components/icons/EcosystemIcons";
import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { SectionShell } from "@/components/ui/SectionShell";
import { buildings, type Building } from "@/lib/buildings";
import { staggerContainer, staggerItem } from "@/lib/motion";

const solutionCards = [
  {
    title: "GameSpeed",
    description: "Train reaction and vision. Track real results.",
    buildingId: "gamespeed-arena",
  },
  {
    title: "Vanta",
    description: "Study movement and performance. Show what you can do.",
    buildingId: "vanta-lab",
  },
  {
    title: "NILRoster",
    description: "Build your profile, proof, and recruiting-readiness documentation in one place.",
    buildingId: "nilroster-tower",
  },
  {
    title: "NIL Base",
    description: "NIL tools for schools, teams, and organizations.",
    buildingId: "nil-base-ops",
  },
  {
    title: "Recovery + Education",
    description: "Rex Recovery and Secrets to Athleticism Academy — train, heal, and learn.",
    buildingId: "rex-recovery",
  },
] as const;

const growthEngineSteps = [
  "Athletes and families join through Founding Athlete Membership",
  "GameSpeed and Vanta create proof of performance",
  "NILRoster profiles document proof and readiness",
  "Athletes build sponsor-readiness signals through proof",
  "Sponsors and brands run campaigns",
  "Schools and organizations use NIL Base",
];

interface EcosystemNarrativeProps {
  onSelect: (building: Building) => void;
}

function findBuilding(id: string) {
  return buildings.find((b) => b.id === id)!;
}

export function EcosystemNarrative({ onSelect }: EcosystemNarrativeProps) {
  return (
    <CarbonBackground className="border-y border-white/5">
      <SectionShell id="ecosystem" label="The Platform">
        <div className="mx-auto max-w-7xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-12 max-w-3xl"
          >
            <span className="inline-block rounded-sm border border-[#4D6BFF]/30 bg-[#4D6BFF]/10 px-3 py-1 font-hud text-[10px] tracking-[0.25em] text-[#6B8AFF] uppercase">
              One Connected Platform
            </span>
            <h2 className="mt-4 font-display text-3xl leading-tight tracking-wide text-white md:text-4xl">
              Everything Athletes Need. One Place.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted md:text-lg">
              Athlete Houze connects training, proof, and opportunity-readiness —
              from first workout to documented momentum. One growth engine. Multiple
              stakeholders. Shared progress.
            </p>
          </motion.div>

          <motion.div
            variants={staggerContainer}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-40px" }}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
          >
            {solutionCards.map((card) => {
              const building = findBuilding(card.buildingId);
              return (
                <motion.button
                  key={card.title}
                  type="button"
                  variants={staggerItem}
                  onClick={() => onSelect(building)}
                  className="group focus-ring glass-hud hud-bracket w-full p-5 text-left transition-all duration-300 hover:border-[#4D6BFF]/40 hover:shadow-[0_8px_32px_rgba(77,107,255,0.12)]"
                >
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#4D6BFF]/30 bg-[#4D6BFF]/10">
                    <BuildingIcon
                      id={building.iconId}
                      color="#6B8AFF"
                      className="h-5 w-5"
                    />
                  </div>
                  <h3 className="font-display text-sm tracking-wide text-white md:text-base">
                    {card.title}
                  </h3>
                  <p className="mt-2 font-hud text-xs leading-relaxed text-muted">
                    {card.description}
                  </p>
                  <span className="mt-4 inline-block font-hud text-[10px] tracking-[0.2em] text-[#6B8AFF] uppercase opacity-0 transition-opacity group-hover:opacity-100">
                    Explore Area →
                  </span>
                </motion.button>
              );
            })}
          </motion.div>

          <GlassPanel className="mt-12 border-[#4D6BFF]/20 !p-6 md:!p-8">
            <p className="font-hud text-[10px] tracking-[0.25em] text-gold uppercase">
              The Athlete Houze Growth Engine
            </p>
            <p className="mt-2 max-w-2xl text-sm text-muted">
              Each step feeds the next. Each athlete makes the network stronger.
              Trust, data, and income grow together over time.
            </p>
            <ol className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {growthEngineSteps.map((step, i) => (
                <li
                  key={step}
                  className="flex items-start gap-3 border-l-2 border-[#4D6BFF]/40 pl-4"
                >
                  <span className="font-display text-lg text-[#6B8AFF]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="font-hud text-xs leading-relaxed text-white/85">
                    {step}
                  </span>
                </li>
              ))}
            </ol>
          </GlassPanel>
        </div>
      </SectionShell>
    </CarbonBackground>
  );
}
