"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AthleteDemoInputPanel,
  CopyableOutputCard,
  ReadinessLabelBadge,
} from "@/components/athlete-houze/value";
import { AnimatedFlowLine } from "@/components/athlete-houze/visual";
import { staggerContainer, staggerItem } from "@/components/athlete-houze/visual/motion-presets";
import { HUMAN_REVIEW_DRAFT_LABEL } from "@/lib/athlete-houze";
import {
  computeMomentumSnapshot,
  computeProofAssetGaps,
  createRecruiterTargetBoard,
  createSevenDayAutopilotPlan,
} from "@/lib/athlete-houze/value/compute-athlete-readiness";
import {
  coachOutreachDraftText,
  followUpChecklistText,
  targetBoardStarterText,
} from "@/lib/athlete-houze/value/copyable-outputs";
import {
  EMPTY_DEMO_ATHLETE_INPUT,
  SAMPLE_DEMO_ATHLETE_INPUT,
  getAthleteDisplayName,
} from "@/lib/athlete-houze/value/demo-athlete-input";
import {
  FOOTBALL_OPPORTUNITY_GRAPH_CTA,
  FOOTBALL_OPPORTUNITY_GRAPH_DISCLAIMER,
  FOOTBALL_OPPORTUNITY_INDIVIDUAL_OUTREACH,
  FOOTBALL_OPPORTUNITY_NO_GUARANTEES,
  OPPORTUNITY_LEVEL_FILTERS,
  RECRUITER_MAP_COPY,
  VERIFICATION_STATUS_LABELS,
  filterContactLakePreview,
  filterOpportunityPreview,
  type FootballOpportunityPreview,
  type OpportunityLevelFilter,
} from "@/lib/athlete-houze/football-opportunity-graph";
import { cn } from "@/lib/cn";

export function RecruiterMapValueExperience() {
  const [input, setInput] = useState(EMPTY_DEMO_ATHLETE_INPUT);
  const [levelFilter, setLevelFilter] = useState<OpportunityLevelFilter | "all">("all");
  const [selectedContactId, setSelectedContactId] = useState<string | null>("fog-ua");

  const opportunityPreview = useMemo(
    () => filterOpportunityPreview(levelFilter),
    [levelFilter],
  );

  const contactLakePreview = useMemo(
    () => filterContactLakePreview(levelFilter),
    [levelFilter],
  );

  const selectedContact = useMemo(
    () => opportunityPreview.find((row) => row.id === selectedContactId) ?? null,
    [opportunityPreview, selectedContactId],
  );

  const board = useMemo(() => createRecruiterTargetBoard(input), [input]);
  const momentum = useMemo(() => computeMomentumSnapshot(input), [input]);
  const gaps = useMemo(() => computeProofAssetGaps(input).filter((g) => !g.present), [input]);
  const plan = useMemo(() => createSevenDayAutopilotPlan(input), [input]);

  const displayName = getAthleteDisplayName(input);

  return (
    <div className="-mt-2 space-y-6">
      <AthleteDemoInputPanel value={input} onChange={setInput} compact />

      <div className="flex flex-wrap items-center gap-2">
        <ReadinessLabelBadge label="guided-demo" />
        <span className="font-hud text-[10px] uppercase tracking-wider text-muted">
          {FOOTBALL_OPPORTUNITY_GRAPH_DISCLAIMER}
        </span>
      </div>

      <section className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
        <ul className="space-y-1 text-xs text-amber-200/90">
          <li>{RECRUITER_MAP_COPY.contactLakeNote}</li>
          <li>{RECRUITER_MAP_COPY.athleteReadyNote}</li>
          <li>{RECRUITER_MAP_COPY.fallbackNote}</li>
          <li>{RECRUITER_MAP_COPY.draftNote}</li>
          <li>{FOOTBALL_OPPORTUNITY_INDIVIDUAL_OUTREACH}</li>
          <li>{FOOTBALL_OPPORTUNITY_NO_GUARANTEES}</li>
        </ul>
      </section>

      <section className="rounded-xl border border-gold/30 bg-gold/5 p-4">
        <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
          {FOOTBALL_OPPORTUNITY_GRAPH_CTA.title}
        </p>
        <h3 className="mt-1 font-display text-xl text-white">Football Opportunity Graph</h3>
        <p className="mt-2 text-sm text-muted">{FOOTBALL_OPPORTUNITY_GRAPH_CTA.subtitle}</p>
        <p className="mt-2 text-[10px] text-muted">{FOOTBALL_OPPORTUNITY_GRAPH_CTA.importNote}</p>
        <div className="mt-3 grid gap-2 text-[10px] text-muted sm:grid-cols-2">
          <p>Contact Lake: {FOOTBALL_OPPORTUNITY_GRAPH_CTA.contactLakePath}</p>
          <p>Athlete Ready: {FOOTBALL_OPPORTUNITY_GRAPH_CTA.athleteReadyPath}</p>
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
              {RECRUITER_MAP_COPY.contactLakeTitle}
            </p>
            <h3 className="mt-1 font-display text-xl text-white">Complete Contact Lake preview</h3>
            <p className="mt-1 text-xs text-muted">{RECRUITER_MAP_COPY.contactLakeSubtitle}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <FilterChip active={levelFilter === "all"} label="All levels" onClick={() => setLevelFilter("all")} />
          {OPPORTUNITY_LEVEL_FILTERS.map((filter) => (
            <FilterChip key={`lake-${filter.id}`} active={levelFilter === filter.id} label={filter.label} onClick={() => setLevelFilter(filter.id)} />
          ))}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {contactLakePreview.slice(0, 6).map((row) => (
            <div key={row.id} className="rounded-lg border border-white/10 bg-carbon/30 p-3">
              <p className="font-display text-sm text-white">{row.organizationName}</p>
              <VerificationStatusBadge status={row.verificationStatus} />
              <p className="mt-1 text-[10px] text-muted">{row.bestContactPathType.replace(/_/g, " ")}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
              {RECRUITER_MAP_COPY.athleteReadyTitle}
            </p>
            <h3 className="mt-1 font-display text-xl text-white">Athlete Ready Contacts preview</h3>
            <p className="mt-1 text-xs text-muted">{RECRUITER_MAP_COPY.athleteReadySubtitle}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <FilterChip
            active={levelFilter === "all"}
            label="All levels"
            onClick={() => setLevelFilter("all")}
          />
          {OPPORTUNITY_LEVEL_FILTERS.map((filter) => (
            <FilterChip
              key={filter.id}
              active={levelFilter === filter.id}
              label={filter.label}
              onClick={() => setLevelFilter(filter.id)}
            />
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <motion.div
            className="grid gap-3"
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
          >
            {opportunityPreview.map((row) => (
              <OpportunityCard
                key={row.id}
                row={row}
                selected={selectedContactId === row.id}
                onSelect={() => setSelectedContactId(row.id)}
              />
            ))}
          </motion.div>

          <ContactDetailPanel
            contact={selectedContact}
            input={input}
            displayName={displayName}
          />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-graphite/40 p-4">
          <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
            Target level suggestion
          </p>
          <p className="mt-2 font-display text-2xl text-white">{board.suggestedLevel}</p>
          <p className="mt-1 text-xs text-muted">
            Based on your inputs — not a guarantee of fit or offer.
          </p>
          <div className="mt-4 flex items-center gap-2">
            <span className="font-hud text-[10px] uppercase text-electric">Momentum</span>
            <span className="font-display text-lg text-white">{momentum.overall}</span>
          </div>
        </div>

        <RecruitingStages stages={board.stages} />
      </div>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
              Football recruiting target board
            </p>
            <h3 className="mt-1 font-display text-xl text-white">Fictional sample schools</h3>
          </div>
          <button
            type="button"
            onClick={() => setInput({ ...SAMPLE_DEMO_ATHLETE_INPUT })}
            className="min-h-[44px] rounded-lg border border-gold/30 bg-gold/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-gold"
          >
            Use sample football athlete
          </button>
        </div>

        <motion.div
          className="mt-4 grid gap-4 lg:grid-cols-2"
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
        >
          {board.tiers.map((tier) => (
            <motion.div
              key={tier.tier}
              variants={staggerItem}
              className="rounded-xl border border-white/10 bg-graphite/50 p-4"
            >
              <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
                {tier.tier}
              </p>
              <ul className="mt-3 space-y-3">
                {tier.schools.map((school) => (
                  <li
                    key={school.name}
                    className="rounded-lg border border-white/10 bg-carbon/40 p-3"
                  >
                    <p className="font-display text-sm text-white">{school.name}</p>
                    <p className="text-[10px] text-muted">{school.division}</p>
                    <p className="mt-1 text-xs text-muted">{school.note}</p>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {gaps.length > 0 ? (
        <section className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <p className="font-hud text-[10px] uppercase tracking-wider text-amber-200">
            Missing recruiting proof
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {gaps.slice(0, 6).map((g) => (
              <li
                key={g.id}
                className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted"
              >
                {g.label}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section id="outreach" className="grid gap-4 lg:grid-cols-2">
        <CopyableOutputCard
          label="Coach email draft"
          content={coachOutreachDraftText(input)}
          disclaimer={`Draft-only outreach · ${HUMAN_REVIEW_DRAFT_LABEL}`}
        />
        <CopyableOutputCard
          label="Follow-up checklist"
          content={followUpChecklistText(input)}
          disclaimer="No email is sent · Human-reviewed outreach only"
        />
        <CopyableOutputCard
          label="Target board starter"
          content={targetBoardStarterText(input)}
          disclaimer="Fictional sample schools — replace with your research"
        />
      </section>

      <section className="rounded-xl border border-electric/20 bg-electric/5 p-4">
        <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
          This week for {displayName}
        </p>
        <p className="mt-2 text-sm text-muted">
          Day 4: {plan[3]?.action} Day 5: {plan[4]?.action}
        </p>
        <p className="mt-2 text-[10px] text-amber-200/80">
          Human-reviewed outreach only. No recruiting or offer promises.
        </p>
      </section>
    </div>
  );
}

function OpportunityCard({
  row,
  selected,
  onSelect,
}: {
  row: FootballOpportunityPreview;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <motion.button
      type="button"
      variants={staggerItem}
      onClick={onSelect}
      className={cn(
        "w-full rounded-lg border p-3 text-left transition",
        selected
          ? "border-gold/50 bg-gold/10"
          : "border-white/10 bg-carbon/40 hover:border-white/20",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-display text-sm text-white">{row.organizationName}</p>
        <div className="flex flex-wrap gap-1">
          <VerificationStatusBadge status={row.verificationStatus} />
          <span className="rounded-full border border-electric/30 px-2 py-0.5 font-hud text-[9px] uppercase text-electric">
            {row.confidenceLabel} · {row.confidence}
          </span>
        </div>
      </div>
      <p className="mt-1 text-[10px] text-muted">
        {RECRUITER_MAP_COPY.bestPathLabel}: {row.bestContactPathType.replace(/_/g, " ")}
      </p>
      <p className="mt-1 text-[10px] text-muted">{row.contactType}</p>
      <p className="mt-1 text-xs text-muted">{row.notes}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 font-hud text-[9px] uppercase",
            row.contactAllowed
              ? "border-emerald/30 text-emerald"
              : "border-amber-500/30 text-amber-200",
          )}
        >
          {row.contactAllowed ? "Contact allowed" : "Reference only"}
        </span>
        <span className="rounded-full border border-white/10 px-2 py-0.5 font-hud text-[9px] uppercase text-muted">
          {row.footballType}
        </span>
      </div>
      <p className="mt-2 text-[10px] text-amber-200/70">
        {row.lastVerifiedLabel}
        {row.lastVerifiedAt ? ` · ${row.lastVerifiedAt}` : ""}
      </p>
    </motion.button>
  );
}

function ContactDetailPanel({
  contact,
  input,
  displayName,
}: {
  contact: FootballOpportunityPreview | null;
  input: typeof EMPTY_DEMO_ATHLETE_INPUT;
  displayName: string;
}) {
  if (!contact) {
    return (
      <div className="flex min-h-[200px] items-center justify-center rounded-xl border border-dashed border-white/10 bg-graphite/30 p-4">
        <p className="text-sm text-muted">Select a contact to inspect source details and draft outreach.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-gold/30 bg-graphite/50 p-4">
      <p className="font-hud text-[10px] uppercase tracking-wider text-gold">Selected contact</p>
      <h4 className="mt-2 font-display text-lg text-white">{contact.organizationName}</h4>
      <dl className="mt-4 space-y-2 text-sm">
        <div>
          <dt className="font-hud text-[9px] uppercase text-muted">Opportunity level</dt>
          <dd className="text-white">{contact.opportunityLevel.replace(/_/g, " ")}</dd>
        </div>
        <div>
          <dt className="font-hud text-[9px] uppercase text-muted">{RECRUITER_MAP_COPY.verificationLabel}</dt>
          <dd className="mt-1">
            <VerificationStatusBadge status={contact.verificationStatus} />
          </dd>
        </div>
        <div>
          <dt className="font-hud text-[9px] uppercase text-muted">{RECRUITER_MAP_COPY.bestPathLabel}</dt>
          <dd className="text-white">{contact.bestContactPathType.replace(/_/g, " ")}</dd>
        </div>
        <div>
          <dt className="font-hud text-[9px] uppercase text-muted">Contact type</dt>
          <dd className="text-muted">{contact.contactType}</dd>
        </div>
        <div>
          <dt className="font-hud text-[9px] uppercase text-muted">Confidence</dt>
          <dd className="text-white">
            {contact.confidenceLabel} ({contact.confidence}/100)
          </dd>
        </div>
        <div>
          <dt className="font-hud text-[9px] uppercase text-muted">Contact allowed</dt>
          <dd className={contact.contactAllowed ? "text-emerald" : "text-amber-200"}>
            {contact.contactAllowed ? "Yes — verify source before outreach" : "No — reference only"}
          </dd>
        </div>
        <div>
          <dt className="font-hud text-[9px] uppercase text-muted">Last verified</dt>
          <dd className="text-muted">
            {contact.lastVerifiedLabel}
            {contact.lastVerifiedAt ? ` (${contact.lastVerifiedAt})` : ""}
          </dd>
        </div>
        {contact.warnings ? (
          <div>
            <dt className="font-hud text-[9px] uppercase text-muted">Warnings</dt>
            <dd className="text-amber-200/90">{contact.warnings}</dd>
          </div>
        ) : null}
      </dl>
      <a
        href={contact.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-block text-[10px] text-gold underline-offset-2 hover:underline"
      >
        Open source · verify before use
      </a>
      <p className="mt-3 text-[10px] text-muted">{contact.notes}</p>

      {contact.contactAllowed ? (
        <div className="mt-4 border-t border-white/10 pt-4">
          <CopyableOutputCard
            label={`Draft outreach for ${displayName}`}
            content={coachOutreachDraftText(input)}
            disclaimer={`Draft-only · ${HUMAN_REVIEW_DRAFT_LABEL} · Copy only — no auto-send`}
            className="!border-white/10 !bg-carbon/40"
          />
        </div>
      ) : (
        <p className="mt-4 text-xs text-amber-200/80">
          This row is reference-only. Use the public source link to find the correct contact pathway.
        </p>
      )}
    </div>
  );
}

function VerificationStatusBadge({
  status,
}: {
  status: FootballOpportunityPreview["verificationStatus"];
}) {
  const meta = VERIFICATION_STATUS_LABELS[status];
  const toneClass =
    meta.tone === "emerald"
      ? "border-emerald/30 text-emerald"
      : meta.tone === "electric"
        ? "border-electric/30 text-electric"
        : meta.tone === "rose"
          ? "border-rose-500/30 text-rose-300"
          : "border-amber-500/30 text-amber-200";
  return (
    <span
      className={cn(
        "rounded-full border px-2 py-0.5 font-hud text-[9px] uppercase",
        toneClass,
      )}
    >
      {meta.label}
    </span>
  );
}

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "min-h-[36px] rounded-full border px-3 py-1.5 font-hud text-[10px] uppercase tracking-wider",
        active ? "border-gold/40 bg-gold/15 text-gold" : "border-white/10 text-muted hover:border-white/20",
      )}
    >
      {label}
    </button>
  );
}

function RecruitingStages({
  stages,
}: {
  stages: { id: string; label: string; status: "done" | "active" | "pending" }[];
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-graphite/40 p-4">
      <p className="font-hud text-[10px] uppercase tracking-wider text-gold">
        Recruiting stages
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-1">
        {stages.map((stage, i) => (
          <div key={stage.id} className="flex items-center">
            <div
              className={cn(
                "rounded-lg border px-3 py-2 text-center",
                stage.status === "done" && "border-emerald/40 bg-emerald/10",
                stage.status === "active" && "border-electric/40 bg-electric/10",
                stage.status === "pending" && "border-white/10 bg-carbon/60",
              )}
            >
              <p className="font-hud text-[9px] uppercase tracking-wider text-electric">
                {stage.label}
              </p>
            </div>
            {i < stages.length - 1 ? <AnimatedFlowLine className="w-4" /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
