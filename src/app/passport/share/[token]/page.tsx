import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db, withDbTimeout } from "@/db/client";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { getPassportByShareToken } from "@/lib/passport";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Athlete Passport — Shared View",
};

export const dynamic = "force-dynamic";

interface SharePageProps {
  params: Promise<{ token: string }>;
}

export default async function PassportSharePage({ params }: SharePageProps) {
  const { token } = await params;
  const result = await withDbTimeout(
    getPassportByShareToken(db, token, { incrementAccess: true }),
    6_000,
    "passport share lookup",
  ).catch(() => ({ found: false as const, passport: null }));

  if (!result.found || !result.passport) {
    notFound();
  }

  const passport = result.passport;

  return (
    <div className="min-h-screen bg-carbon">
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Athlete Passport — {result.audience} view
        </p>
        <h1 className="mt-2 font-display text-4xl text-white">{passport.displayName}</h1>
        {passport.headline ? (
          <p className="mt-2 text-lg text-electric">{passport.headline}</p>
        ) : null}

        <div className="mt-6 grid gap-4 text-sm text-muted">
          {passport.graduationYear ? <p>Class of {passport.graduationYear}</p> : null}
          {passport.primaryPosition ? <p>Position: {passport.primaryPosition}</p> : null}
          {/* Labeled, so a bare school name cannot read as a target college. */}
          {passport.schoolName ? <p>Current school: {passport.schoolName}</p> : null}
          {passport.brandLane ? <p>Brand: {passport.brandLane}</p> : null}
        </div>

        <GlassPanel className="mt-8">
          <p className="font-hud text-xs uppercase text-muted">Readiness Score</p>
          <p className="mt-1 font-display text-3xl text-white">{passport.readinessScore}</p>
          <p className="mt-1 text-xs text-muted">
            Profile completeness indicator — not a guarantee of offers or NIL deals.
          </p>
        </GlassPanel>

        {passport.bio ? (
          <GlassPanel className="mt-4">
            <p className="font-hud text-xs uppercase text-gold">Bio</p>
            <p className="mt-2 text-white/90">{passport.bio}</p>
          </GlassPanel>
        ) : null}

        {passport.athleteStory ? (
          <GlassPanel className="mt-4">
            <p className="font-hud text-xs uppercase text-gold">Athlete Story</p>
            <p className="mt-2 text-white/85">{passport.athleteStory}</p>
          </GlassPanel>
        ) : null}

        {passport.strengths.length > 0 ? (
          <GlassPanel className="mt-4">
            <p className="font-hud text-xs uppercase text-gold">Strengths</p>
            <ul className="mt-2 list-inside list-disc text-white/85">
              {passport.strengths.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </GlassPanel>
        ) : null}

        {passport.proofCards.length > 0 ? (
          <GlassPanel className="mt-4">
            <p className="font-hud text-xs uppercase text-gold">Momentum Proof</p>
            <ul className="mt-4 space-y-3">
              {passport.proofCards.map((card) => (
                <li key={card.id} className="border-b border-white/5 pb-3">
                  <p className="font-medium text-white">{card.title}</p>
                  <p className="text-sm text-muted">{card.summary}</p>
                  {card.metricLabel && card.metricValue ? (
                    <p className="mt-1 text-sm text-white/80">
                      {card.metricLabel}: {card.metricValue}
                    </p>
                  ) : null}
                  {card.evidenceUrl ? (
                    <a
                      href={card.evidenceUrl}
                      className="mt-1 inline-flex min-h-11 items-center text-xs text-electric underline"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Open film or source
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </GlassPanel>
        ) : null}

        {passport.publicEvidence.length > 0 ? (
          <GlassPanel className="mt-4">
            <p className="font-hud text-xs uppercase text-gold">Approved evidence</p>
            <ul className="mt-4 space-y-3">
              {passport.publicEvidence.map((item) => (
                <li key={item.id} className="border-b border-white/5 pb-3">
                  <p className="font-medium text-white">
                    {item.label}: {item.value}
                    {item.unit ? ` ${item.unit}` : ""}
                  </p>
                  <p className="text-xs text-muted">
                    {item.verificationLabel}
                    {item.observedOn ? ` · ${item.observedOn}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </GlassPanel>
        ) : null}
      </main>
    </div>
  );
}
