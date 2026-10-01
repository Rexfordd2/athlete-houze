import { CarbonBackground } from "@/components/ui/CarbonBackground";
import { SectionShell } from "@/components/ui/SectionShell";
import { AthleteJourneyMap } from "./AthleteJourneyMap";
import { AthleteTypeExplorer } from "./AthleteTypeExplorer";
import { CurrentVsFutureState } from "./CurrentVsFutureState";
import { EcosystemEndGoal } from "./EcosystemEndGoal";
import { EcosystemHero } from "./EcosystemHero";
import { EcosystemMap } from "./EcosystemMap";
import { StakeholderMap } from "./StakeholderMap";
import { UseCaseMatrix } from "./UseCaseMatrix";

export function EcosystemDemoPageContent() {
  return (
    <CarbonBackground className="min-h-screen">
      <SectionShell label="Ecosystem Vision · Sprint 11.1">
        <div className="mx-auto max-w-7xl space-y-24">
          <EcosystemHero />

          <section id="ecosystem-map">
            <SectionShell label="Ecosystem Map">
              <EcosystemMap />
            </SectionShell>
          </section>

          <section id="athlete-types">
            <SectionShell label="Athlete Types">
              <AthleteTypeExplorer />
            </SectionShell>
          </section>

          <section id="use-case-matrix">
            <SectionShell label="Use Case Matrix">
              <UseCaseMatrix />
            </SectionShell>
          </section>

          <section id="journey">
            <SectionShell label="Athlete Journey">
              <AthleteJourneyMap />
            </SectionShell>
          </section>

          <section id="stakeholders">
            <SectionShell label="Stakeholder Map">
              <StakeholderMap />
            </SectionShell>
          </section>

          <section id="now-vs-future">
            <SectionShell label="Now vs Future-State">
              <CurrentVsFutureState />
            </SectionShell>
          </section>

          <section id="end-goal">
            <EcosystemEndGoal />
          </section>
        </div>
      </SectionShell>
    </CarbonBackground>
  );
}
