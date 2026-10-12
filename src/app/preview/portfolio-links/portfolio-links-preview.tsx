"use client";

import { useMemo, useState } from "react";
import { PortfolioLinksPanel } from "@/components/portfolio-links/PortfolioLinksPanel";
import {
  importPortfolioFact,
  markPortfolioLinkBroken,
  projectPortfolioLinks,
  removePortfolioLink,
  revokePortfolioConsent,
  savePortfolioLink,
  syntheticAveryActor,
  syntheticOtherFamilyActor,
  syntheticPortfolioState,
  SYNTHETIC_AVERY,
  SYNTHETIC_PORTFOLIO_NOW,
  type PortfolioActor,
  type PortfolioLinkState,
} from "@/lib/portfolio-links";

type Notice = { tone: "ok" | "error"; text: string };

export function PortfolioLinksPreview() {
  const [state, setState] = useState<PortfolioLinkState>(() =>
    syntheticPortfolioState(),
  );
  const [viewer, setViewer] = useState<"avery" | "other">("avery");
  const [statement, setStatement] = useState("");
  const [url, setUrl] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const actor: PortfolioActor =
    viewer === "avery" ? syntheticAveryActor() : syntheticOtherFamilyActor();
  const projected = useMemo(
    () => projectPortfolioLinks(state, actor, SYNTHETIC_PORTFOLIO_NOW),
    [state, actor],
  );

  function apply(
    result: { ok: boolean; state: PortfolioLinkState; detail?: string; reason?: string },
    success: string,
  ) {
    if (!result.ok) {
      setNotice({
        tone: "error",
        text: result.detail ?? result.reason ?? "That could not be saved.",
      });
      return;
    }
    setState(result.state);
    setNotice({ tone: "ok", text: success });
  }

  if (!projected.ok) {
    return (
      <main id="main" className="mx-auto max-w-3xl space-y-4 px-4 py-8">
        <h1 className="font-display text-2xl text-white">Film and profile links</h1>
        <p className="text-sm text-white/80" data-portfolio-isolated="true">
          You cannot see another family&apos;s links.
        </p>
        <button
          type="button"
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white"
          onClick={() => setViewer("avery")}
        >
          Return to Synthetic Avery
        </button>
      </main>
    );
  }

  const projection = projected.projection;
  const hudl = projection.records.find((record) => record.provider === "hudl");

  return (
    <main id="main" className="mx-auto max-w-3xl space-y-4 px-4 py-8">
      <header className="space-y-2">
        <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-muted">
          Synthetic preview
        </p>
        <h1 className="font-display text-2xl text-white">
          {SYNTHETIC_AVERY.displayName}
        </h1>
        <p className="text-sm text-white/70">
          One Hudl film link and one SportsRecruits profile. Nothing here is
          fetched from those sites.
        </p>
      </header>

      <PortfolioLinksPanel
        projection={projection}
        athleteLabel={SYNTHETIC_AVERY.displayName}
      >
        {notice ? (
          <p
            role="status"
            data-portfolio-notice={notice.tone}
            className={
              notice.tone === "error" ? "text-sm text-amber-200" : "text-sm text-emerald-200"
            }
          >
            {notice.text}
          </p>
        ) : null}

        {projection.canImport && hudl && !hudl.importStatement ? (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              const result = importPortfolioFact(state, {
                actor,
                recordId: hudl.id,
                statement,
                now: SYNTHETIC_PORTFOLIO_NOW,
              });
              apply(
                result.ok
                  ? { ...result, detail: "" }
                  : { ...result, detail: result.detail },
                "Label saved as athlete-authorized imported evidence.",
              );
              if (result.ok) setStatement("");
            }}
          >
            <label className="block text-sm text-white" htmlFor="portfolio-label">
              Label for your Hudl link
            </label>
            <input
              id="portfolio-label"
              value={statement}
              onChange={(event) => setStatement(event.target.value)}
              className="w-full rounded-sm border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              placeholder="Junior highlight reel"
            />
            <button
              type="submit"
              className="inline-flex min-h-11 items-center rounded-sm border border-electric/50 bg-electric/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-electric"
            >
              Save label
            </button>
          </form>
        ) : null}

        {projection.canSave ? (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              const result = savePortfolioLink(state, {
                actor,
                rawUrl: url,
                now: SYNTHETIC_PORTFOLIO_NOW,
              });
              apply(
                result.ok ? { ...result, detail: "" } : result,
                "Link saved as an external link only.",
              );
              if (result.ok) setUrl("");
            }}
          >
            <label className="block text-sm text-white" htmlFor="portfolio-url">
              Paste another link
            </label>
            <input
              id="portfolio-url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              className="w-full rounded-sm border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              placeholder="https://"
            />
            <button
              type="submit"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white"
            >
              Save link
            </button>
          </form>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {hudl && projection.canRemove ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-3 py-2 text-sm text-white"
              onClick={() => {
                const result = markPortfolioLinkBroken(state, {
                  actor,
                  recordId: hudl.id,
                  now: SYNTHETIC_PORTFOLIO_NOW,
                });
                apply(result.ok ? { ...result, detail: "" } : result, "Link marked broken.");
              }}
            >
              Mark Hudl link broken
            </button>
          ) : null}
          {hudl && projection.canRemove ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-3 py-2 text-sm text-white"
              onClick={() => {
                const result = removePortfolioLink(state, {
                  actor,
                  recordId: hudl.id,
                  now: SYNTHETIC_PORTFOLIO_NOW,
                });
                apply(result.ok ? { ...result, detail: "" } : result, "Hudl link removed.");
              }}
            >
              Remove Hudl link
            </button>
          ) : null}
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-3 py-2 text-sm text-white"
            onClick={() => {
              const result = revokePortfolioConsent(
                state,
                actor,
                SYNTHETIC_PORTFOLIO_NOW,
              );
              apply(
                result.ok ? { ...result, detail: "" } : result,
                "Consent withdrawn.",
              );
            }}
          >
            Withdraw consent
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-3 py-2 text-sm text-white"
            onClick={() => {
              setViewer("other");
              setNotice(null);
            }}
          >
            View as another family
          </button>
        </div>
      </PortfolioLinksPanel>
    </main>
  );
}
