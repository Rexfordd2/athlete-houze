"use client";

import { useEffect, useState } from "react";
import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import {
  FOUNDING_PILOT_CTA_LABEL,
  FOUNDING_PILOT_EXTERNAL_NOTICE,
  FOUNDING_PILOT_HERO_HEADLINE,
  FOUNDING_PILOT_HERO_SUPPORT,
  FOUNDING_PILOT_PUBLIC_LABEL,
  FOUNDING_PILOT_SECONDARY_CTA_HREF,
  FOUNDING_PILOT_SECONDARY_CTA_LABEL,
  PILOT_AGE_BAND_OPTIONS,
  PILOT_AUDIENCE,
  PILOT_CAPABILITY_MATRIX,
  PILOT_DELIVERABLES,
  PILOT_DOES_NOT,
  PILOT_FAQ,
  PILOT_JOURNEY_STEPS,
  PILOT_PRICING_COPY,
  PILOT_PRIVACY_NOTICES,
  UNCONNECTED_PRODUCTS,
  resolvePilotAgeBand,
  trackFoundingPilotEvent,
  tryBuildFoundingPilotMailtoHref,
  type PilotAgeBand,
} from "@/lib/founding-athlete";

function statusTone(status: string): string {
  switch (status) {
    case "Available now":
      return "border-emerald-500/40 text-emerald-200";
    case "Session-only":
      return "border-sky-500/40 text-sky-200";
    case "Human guided":
      return "border-gold/40 text-gold";
    case "Preview":
      return "border-amber-500/40 text-amber-200";
    case "Not connected":
      return "border-white/25 text-white/70";
    case "Planned":
      return "border-fuchsia-500/40 text-fuchsia-200";
    case "Disabled":
      return "border-orange-500/40 text-orange-200";
    default:
      return "border-white/20 text-white/80";
  }
}

export function FoundingAthletePilotPage() {
  const [ageBand, setAgeBand] = useState<PilotAgeBand | null>(null);
  const contact = tryBuildFoundingPilotMailtoHref();
  const decision = ageBand ? resolvePilotAgeBand(ageBand) : null;

  useEffect(() => {
    trackFoundingPilotEvent("founding_pilot_page_viewed");
  }, []);

  function handleExperienceOpen() {
    trackFoundingPilotEvent("founding_pilot_experience_opened");
  }

  function handleContactSelected() {
    trackFoundingPilotEvent("founding_pilot_contact_selected");
  }

  const contactLabel =
    decision?.ctaMode === "guardian_must_initiate"
      ? "Parent/guardian: Discuss the Founding Athlete Pilot"
      : decision?.ctaMode === "adult_may_self_initiate"
        ? FOUNDING_PILOT_CTA_LABEL
        : decision?.ctaMode === "general_parent_contact"
          ? "Parent: ask a general question"
          : FOUNDING_PILOT_CTA_LABEL;

  return (
    <ProductChrome>
      <div className="mx-auto max-w-6xl space-y-10 overflow-x-hidden px-4 py-24 sm:px-6">
        <header className="space-y-4">
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Athlete Houze · {FOUNDING_PILOT_PUBLIC_LABEL}
          </p>
          <h1 className="max-w-4xl font-display text-3xl text-white md:text-5xl">
            {FOUNDING_PILOT_HERO_HEADLINE}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted md:text-base">
            {FOUNDING_PILOT_HERO_SUPPORT}
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href={FOUNDING_PILOT_SECONDARY_CTA_HREF}
              onClick={handleExperienceOpen}
              className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              {FOUNDING_PILOT_SECONDARY_CTA_LABEL}
            </a>
            <a
              href="#pilot-eligibility"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Review eligibility
            </a>
          </div>
        </header>

        <GlassPanel className="space-y-3 p-5" id="pilot-eligibility">
          <h2 className="font-display text-2xl text-white">Who it is for</h2>
          <p className="text-sm text-muted">
            Participation is by fit conversation. Athlete Houze does not promise
            that every family who reaches out will be accepted into the pilot.
          </p>
          <ul className="list-disc space-y-2 pl-5 text-sm text-white/90">
            {PILOT_AUDIENCE.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </GlassPanel>

        <GlassPanel className="space-y-4 p-5">
          <h2 className="font-display text-2xl text-white">
            Choose the conversation path
          </h2>
          <p className="text-sm text-muted">
            Select an age band only. Athlete Houze does not ask for a name, date
            of birth, school, position, graduation year, address, phone number,
            or other athlete details on this page.
          </p>
          <div className="flex flex-wrap gap-3" role="group" aria-label="Age band">
            {PILOT_AGE_BAND_OPTIONS.map((option) => {
              const selected = ageBand === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setAgeBand(option.value)}
                  className={cn(
                    "min-h-11 rounded-sm border px-4 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                    selected
                      ? "border-gold/50 bg-gold/10 text-gold"
                      : "border-white/20 text-white hover:border-gold/40",
                  )}
                >
                  <span className="block font-hud text-xs uppercase tracking-wider">
                    {option.label}
                  </span>
                  <span className="mt-1 block text-xs text-muted">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
          {decision ? (
            <div className="space-y-2 border-t border-white/10 pt-4">
              <p className="font-display text-lg text-white">{decision.headline}</p>
              <p className="text-sm text-muted">{decision.explanation}</p>
              {decision.collectsInformation === false ? (
                <p className="text-xs text-white/80">
                  No athlete information is collected from this selection.
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted">
              Select an age band to see who should initiate the conversation.
            </p>
          )}
        </GlassPanel>

        <GlassPanel className="space-y-4 p-5">
          <h2 className="font-display text-2xl text-white">What happens</h2>
          <p className="text-sm text-muted">
            One connected guided session using tools that already exist — without
            duplicating the full product experience on this page.
          </p>
          <ol className="space-y-3">
            {PILOT_JOURNEY_STEPS.map((step) => (
              <li
                key={step.step}
                className="flex flex-wrap items-start gap-3 border-t border-white/10 pt-3 first:border-t-0 first:pt-0"
              >
                <span className="font-hud text-xs text-gold">
                  {String(step.step).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg text-white">{step.title}</h3>
                    <span
                      className={cn(
                        "rounded-sm border px-2 py-1 font-hud text-[10px] uppercase tracking-wider",
                        statusTone(step.status),
                      )}
                    >
                      {step.status}
                    </span>
                  </div>
                  <p className="text-sm text-muted">{step.summary}</p>
                </div>
              </li>
            ))}
          </ol>
        </GlassPanel>

        <GlassPanel className="space-y-3 p-5">
          <h2 className="font-display text-2xl text-white">
            What the family receives
          </h2>
          <p className="text-sm text-muted">
            Current session deliverables and manual guidance — not a published
            profile or automated recruiting campaign.
          </p>
          <ul className="list-disc space-y-2 pl-5 text-sm text-white/90">
            {PILOT_DELIVERABLES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <div className="space-y-2 border-t border-white/10 pt-4">
            {PILOT_PRICING_COPY.map((line) => (
              <p key={line} className="text-sm text-white/90">
                {line}
              </p>
            ))}
          </div>
        </GlassPanel>

        <GlassPanel className="space-y-3 border border-orange-500/30 bg-orange-500/5 p-5">
          <h2 className="font-display text-2xl text-white">
            What Athlete Houze does not do
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {PILOT_DOES_NOT.map((item) => (
              <li
                key={item}
                className="rounded-sm border border-orange-500/30 bg-black/20 px-3 py-2 text-sm text-orange-100"
              >
                {item}
              </li>
            ))}
          </ul>
        </GlassPanel>

        <GlassPanel className="space-y-3 p-5">
          <h2 className="font-display text-2xl text-white">Privacy boundary</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm text-white/90">
            {PILOT_PRIVACY_NOTICES.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
          <p className="text-sm text-muted">
            There is no athlete application form on this page. Athlete details are
            never placed in URLs, browser storage, or the contact email template.
          </p>
        </GlassPanel>

        <GlassPanel className="space-y-4 p-5">
          <h2 className="font-display text-2xl text-white">
            What is currently available
          </h2>
          <div className="space-y-3">
            {PILOT_CAPABILITY_MATRIX.map((row) => (
              <div
                key={row.capability}
                className="flex flex-wrap items-start gap-3 border-t border-white/10 pt-3 first:border-t-0 first:pt-0"
              >
                <span
                  className={cn(
                    "rounded-sm border px-2 py-1 font-hud text-[10px] uppercase tracking-wider",
                    statusTone(row.status),
                  )}
                >
                  {row.status}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-white">{row.capability}</p>
                  <p className="text-sm text-muted">{row.note}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted">
            Not connected in this release: {UNCONNECTED_PRODUCTS.join(", ")}.
          </p>
        </GlassPanel>

        <GlassPanel className="space-y-4 p-5">
          <h2 className="font-display text-2xl text-white">Parent FAQ</h2>
          <div className="space-y-4">
            {PILOT_FAQ.map((item) => (
              <section key={item.question} className="border-t border-white/10 pt-4 first:border-t-0 first:pt-0">
                <h3 className="font-display text-lg text-white">{item.question}</h3>
                <p className="mt-1 text-sm text-muted">{item.answer}</p>
              </section>
            ))}
          </div>
        </GlassPanel>

        <GlassPanel className="space-y-4 border border-gold/25 bg-gold/5 p-5">
          <h2 className="font-display text-2xl text-white">Next step</h2>
          <p className="text-sm text-white/90">
            The legitimate next step is a human fit conversation about the
            Founding Athlete Pilot — or trying the free Opportunity Scan first
            without creating an account.
          </p>
          {!ageBand ? (
            <p className="text-sm text-muted">
              Select an age band above before starting the pilot conversation so
              the correct initiator guidance is clear.
            </p>
          ) : null}
          {decision && !decision.pilotAvailable ? (
            <p className="text-sm text-orange-100">
              The Founding Athlete Pilot itself is unavailable for under-13
              athletes. Only a general parent-facing contact path is offered.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            {"error" in contact ? (
              <p
                role="alert"
                className="rounded-sm border border-orange-500/40 bg-orange-500/10 px-4 py-3 text-sm text-orange-100"
                data-founding-pilot-contact-error="true"
              >
                {contact.error}
              </p>
            ) : ageBand && decision ? (
              <a
                href={contact.href}
                onClick={handleContactSelected}
                className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 text-sm text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                data-founding-pilot-contact="true"
              >
                {contactLabel}
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex min-h-11 cursor-not-allowed items-center rounded-sm border border-gold/20 bg-gold/5 px-4 py-2 text-sm text-gold/50"
                data-founding-pilot-contact-pending="true"
              >
                {FOUNDING_PILOT_CTA_LABEL}
              </button>
            )}
            <a
              href={FOUNDING_PILOT_SECONDARY_CTA_HREF}
              onClick={handleExperienceOpen}
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              {FOUNDING_PILOT_SECONDARY_CTA_LABEL}
            </a>
          </div>
          {"href" in contact ? (
            <p className="text-xs text-muted">{FOUNDING_PILOT_EXTERNAL_NOTICE}</p>
          ) : null}
          <p className="text-xs text-muted">
            No checkout, uploads, save, publish, or coach/recruiter/sponsor sharing
            controls are offered on this page.
          </p>
        </GlassPanel>
      </div>
    </ProductChrome>
  );
}
