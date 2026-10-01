import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { SurfaceTabLinks } from "@/components/ui/SurfaceTabLinks";
import { AssessmentReportPanel } from "./AssessmentReportPanel";
import { MomentumProofCards } from "./MomentumProofCards";
import { PassportBuilderPanel } from "./PassportBuilderPanel";
import { PassportPreview } from "./PassportPreview";
import { PassportReadinessScore } from "./PassportReadinessScore";
import { PassportReviewControls } from "./PassportReviewControls";
import { PassportShareLinksPanel } from "./PassportShareLinksPanel";
import { PassportSharingActions } from "./PassportSharingActions";
import type { AthletePassportBundle } from "@/lib/passport/types";
import { MESSAGE_STUDIO_PATH } from "@/lib/recruiting-board/message-studio/studio-href";
import {
  PASSPORT_TABS,
  passportTabHref,
  type PassportTabId,
} from "@/lib/passport/passport-tabs";

const STATUS_COPY: Record<string, string> = {
  draft: "Draft — private to your workspace",
  pending_review: "Waiting on reviewer approval",
  published: "Published — shareable by link",
  archived: "Archived",
};

export function PassportWorkspace({
  athleteId,
  displayName,
  activeTab,
  bundle,
  canManage,
  canReview,
}: {
  athleteId: string;
  displayName: string;
  activeTab: PassportTabId;
  bundle: AthletePassportBundle;
  canManage: boolean;
  canReview: boolean;
}) {
  const { passport, proofCards, shareLinks, assessmentReport, readiness, storedReadinessScore, publicationEligibility } =
    bundle;
  const activeShareLinks = shareLinks.filter(
    (link) => link.status === "active",
  ).length;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Athlete Passport
        </p>
        <h1 className="font-display text-3xl text-white">{displayName}</h1>
        <p className="text-sm text-muted">
          {passport
            ? (STATUS_COPY[passport.status] ?? passport.status)
            : "No passport draft yet. Your saved records stay where they are until you create one."}
        </p>
        <Link
          href={MESSAGE_STUDIO_PATH}
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open Message Studio
        </Link>
      </header>

      <SurfaceTabLinks
        label="Passport views"
        tabs={PASSPORT_TABS.map((tab) =>
          tab.id === "sharing"
            ? { ...tab, badge: activeShareLinks || null }
            : { ...tab },
        )}
        activeId={activeTab}
        hrefFor={(id) => passportTabHref(id as PassportTabId)}
      />

      {activeTab === "preview" && !passport ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <GlassPanel accentColor="#c9a962">
              <h2 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
                Create your passport draft
              </h2>
              <p className="mt-2 text-sm text-white/85">
                The draft is built from records you have already saved. It stays
                private until you publish it, and it needs reviewer approval
                before any share link can exist.
              </p>
              {readiness && readiness.missingItems.length > 0 ? (
                <>
                  <p className="mt-4 font-hud text-xs uppercase tracking-[0.18em] text-muted">
                    Only these are still needed
                  </p>
                  <ul className="mt-2 space-y-1 text-sm text-white/80">
                    {readiness.missingItems.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </GlassPanel>
            <PassportBuilderPanel
              athleteId={athleteId}
              passportId={null}
              status={null}
              approvalStatus={null}
              canManage={canManage}
              scoreStale={false}
            />
          </div>
          <PassportReadinessScore
            readiness={readiness}
            readinessScore={readiness?.overallScore ?? null}
            storedReadinessScore={null}
            eligibility={publicationEligibility}
          />
        </div>
      ) : null}

      {activeTab === "preview" && passport ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            {/*
              Edit and Sharing are their own tabs, but someone reading the
              preview should not have to go back to the tab row to act on what
              they just read. These sit directly above the portfolio.
            */}
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={passportTabHref("edit")}
                prefetch={false}
                className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 text-sm text-white transition hover:border-gold/40 hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                Edit this passport
              </Link>
              <Link
                href={passportTabHref("sharing")}
                prefetch={false}
                className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 text-sm text-white transition hover:border-electric/40 hover:text-electric focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                {activeShareLinks > 0
                  ? `Sharing (${activeShareLinks} active link${activeShareLinks === 1 ? "" : "s"})`
                  : "Sharing and approval"}
              </Link>
            </div>
            <PassportPreview passport={passport} />
            <MomentumProofCards
              proofCards={proofCards}
              athleteId={athleteId}
              passportId={passport.id}
              metadata={passport.metadata}
            />
          </div>
          <div className="space-y-6">
            <PassportReadinessScore
              readiness={readiness}
              readinessScore={readiness?.overallScore ?? passport.readinessScore}
              storedReadinessScore={storedReadinessScore}
              eligibility={publicationEligibility}
            />
            {/*
              Keep Create/Refresh on the default preview route for authorized
              athletes. Prior runs often leave a draft, and burying Refresh only
              under Edit made the retained draft flow look missing.
            */}
            <PassportBuilderPanel
              athleteId={athleteId}
              passportId={passport.id}
              status={passport.status}
              approvalStatus={passport.approvalStatus}
              canManage={canManage}
              scoreStale={Boolean(publicationEligibility?.scoreStale)}
            />
            <AssessmentReportPanel report={assessmentReport} />
          </div>
        </div>
      ) : null}

      {activeTab === "edit" ? (
        <div className="space-y-6">
          <PassportBuilderPanel
            athleteId={athleteId}
            passportId={passport?.id ?? null}
            status={passport?.status ?? null}
            approvalStatus={passport?.approvalStatus ?? null}
            canManage={canManage}
            scoreStale={Boolean(publicationEligibility?.scoreStale)}
          />
          <GlassPanel>
            <h2 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
              Where the facts live
            </h2>
            <p className="mt-2 text-sm text-muted">
              The passport is generated from your saved records, so facts are
              edited in the place they are stored — not retyped here. Each link
              below says what a regenerated passport actually picks up.
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              <li>
                <Link
                  href="/dashboard/athlete-graph?tab=profile"
                  prefetch={false}
                  className="text-electric hover:underline"
                >
                  Athlete Graph → Profile
                </Link>{" "}
                <span className="text-muted">
                  — name, position, class year, state, level and sport. Stated
                  strengths and development goals saved on Evidence also count
                  toward completeness. These appear on a regenerated passport.
                </span>
              </li>
              <li>
                <Link
                  href="/dashboard/athlete-graph?tab=evidence"
                  prefetch={false}
                  className="text-electric hover:underline"
                >
                  Athlete Graph → Evidence
                </Link>{" "}
                <span className="text-muted">
                  — dated measurements such as height, weight and GPA band, with
                  their source. These are kept as your evidence record and are
                  not copied onto the passport.
                </span>
              </li>
              <li>
                <Link
                  href="/dashboard/recruiting-board"
                  prefetch={false}
                  className="text-electric hover:underline"
                >
                  Recruiting Board
                </Link>{" "}
                <span className="text-muted">
                  — target schools, which feed the recruiting fit section. A
                  target college is never shown as your current school.
                </span>
              </li>
            </ul>
          </GlassPanel>
          {readiness && readiness.missingItems.length > 0 ? (
            <GlassPanel>
              <h2 className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
                Still missing
              </h2>
              <ul className="mt-3 space-y-1 text-sm text-white/80">
                {readiness.missingItems.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </GlassPanel>
          ) : null}
        </div>
      ) : null}

      {activeTab === "sharing" ? (
        <div className="space-y-6">
          <PassportReviewControls passport={passport} />
          {passport ? (
            <PassportSharingActions
              passportId={passport.id}
              status={passport.status}
              approvalStatus={passport.approvalStatus}
              humanReviewRequired={passport.humanReviewRequired}
              expectedUpdatedAt={passport.updatedAt.toISOString()}
              eligibility={publicationEligibility}
              canManage={canManage}
              canReview={canReview}
              shareScopeStale={Boolean(publicationEligibility?.shareScopeStale)}
              shareReviewRequired={Boolean(
                publicationEligibility?.shareReviewRequired,
              )}
            />
          ) : null}
          <PassportShareLinksPanel shareLinks={shareLinks} />
        </div>
      ) : null}
    </div>
  );
}
