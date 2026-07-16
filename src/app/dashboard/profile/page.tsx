import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { getProfileData } from "@/lib/athlete-graph/queries";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const access = await requirePageAthleteAccess({ resource: "progressive_profile" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/setup");
  }

  const data = await withDbTimeout(
    getProfileData(db, access.athleteId),
    6_000,
    "profile data",
  ).catch(() => null);

  if (!data) {
    return (
      <div className="space-y-4 overflow-x-hidden" role="status">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Profile
        </p>
        <h2 className="font-display text-3xl text-white">Profile unavailable</h2>
        <p className="max-w-xl text-sm text-muted">
          Athlete profile data could not load right now. Your Recruiting Board and
          Journey stay available while we reconnect.
        </p>
        <Link
          href="/dashboard"
          className="inline-flex text-sm text-electric underline-offset-4 hover:underline"
        >
          Back to Overview
        </Link>
      </div>
    );
  }

  const {
    athlete,
    profile,
    brand,
    social,
    targets,
    opportunities,
    campaigns,
    deliverables,
    gamespeedScores,
  } = data;

  return (
    <div className="space-y-8">
      <div>
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          NIL Roster Foundation
        </p>
        <h2 className="mt-1 font-display text-3xl text-white">
          {athlete?.displayName}
        </h2>
        <p className="mt-1 text-sm text-muted">
          Class of {athlete?.gradYear} · {profile?.archetype}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel accentColor="#c9a962">
          <p className="font-hud text-xs uppercase tracking-wider text-gold">Brand Lane</p>
          <p className="mt-2 text-lg text-white">{profile?.brandLane}</p>
          {brand ? (
            <>
              <p className="mt-4 font-hud text-xs uppercase text-muted">Headline</p>
              <p className="text-sm text-white/90">{brand.headline}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">{brand.narrative}</p>
            </>
          ) : null}
        </GlassPanel>

        <GlassPanel accentColor="#00b4ff">
          <p className="font-hud text-xs uppercase tracking-wider text-electric">Social Snapshot</p>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <p className="text-2xl font-hud text-white">{social?.followers ?? 0}</p>
              <p className="text-xs text-muted">Followers</p>
            </div>
            <div>
              <p className="text-2xl font-hud text-white">
                {social?.engagementRate?.toFixed(1) ?? "0"}%
              </p>
              <p className="text-xs text-muted">Engagement</p>
            </div>
          </div>
        </GlassPanel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Sponsor Fit Categories
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {opportunities.map((o) => (
              <div
                key={o.categoryName}
                className="rounded-sm border border-white/10 p-4"
              >
                <div className="flex items-center justify-between">
                  <p className="font-medium text-white">{o.categoryName}</p>
                  <p className="font-hud text-gold">{Math.round(o.readinessScore)}</p>
                </div>
                <p className="mt-1 text-xs text-muted">{o.unlockCondition}</p>
                <p className="mt-1 text-xs uppercase text-electric">{o.status}</p>
              </div>
            ))}
          </div>
        </GlassPanel>

        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Recruiting Targets
          </p>
          <ul className="mt-4 space-y-3">
            {targets.map((t) => (
              <li
                key={t.schoolName}
                className="flex items-center justify-between border-b border-white/5 pb-2"
              >
                <div>
                  <p className="text-white">{t.schoolName}</p>
                  <p className="text-xs text-muted">
                    {t.priority} · {t.status}
                  </p>
                </div>
                <p className="font-hud text-gold">{Math.round(t.fitScore)}</p>
              </li>
            ))}
          </ul>
        </GlassPanel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">Campaigns</p>
          {campaigns.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No active campaigns.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {campaigns.map((c) => (
                <li key={c.id} className="text-sm text-white/90">
                  {c.title} — <span className="text-muted">{c.status}</span>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>

        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">Deliverables</p>
          {deliverables.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No deliverables yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {deliverables.map((d) => (
                <li key={d.id} className="text-sm text-white/90">
                  {d.title} — <span className="text-muted">{d.status}</span>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
      </div>

      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          GameSpeed Trend
        </p>
        <ul className="mt-3 space-y-2">
          {gamespeedScores.map((s) => (
            <li key={s.id} className="flex justify-between text-sm">
              <span className="text-muted">
                {new Date(s.recordedAt).toLocaleDateString()}
              </span>
              <span className="font-hud text-white">
                Overall {s.overallScore} · Sep {s.separationScore}
              </span>
            </li>
          ))}
        </ul>
      </GlassPanel>
    </div>
  );
}
