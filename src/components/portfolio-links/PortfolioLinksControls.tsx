"use client";

import { useActionState, useTransition } from "react";
import {
  importPortfolioLabelAction,
  markPortfolioLinkBrokenAction,
  removePortfolioLinkAction,
  revokePortfolioConsentAction,
  savePortfolioUrlAction,
} from "@/app/actions/portfolio-link-actions";
import type { PortfolioProjection } from "@/lib/portfolio-links";

const inputClass =
  "w-full rounded-sm border border-white/15 bg-black/40 px-3 py-2 text-sm text-white";
const buttonClass =
  "inline-flex min-h-11 items-center rounded-sm border border-white/20 px-3 py-2 text-sm text-white";

export function PortfolioLinksControls({
  projection,
}: {
  projection: PortfolioProjection;
}) {
  const [saveState, saveAction, savePending] = useActionState(
    savePortfolioUrlAction,
    null,
  );
  const [importState, importAction, importPending] = useActionState(
    importPortfolioLabelAction,
    null,
  );
  const [pending, startTransition] = useTransition();
  const hudl = projection.records.find((record) => record.provider === "hudl");

  return (
    <div className="space-y-3">
      {saveState && !saveState.ok ? (
        <p className="text-sm text-amber-200" role="status">
          {saveState.detail}
        </p>
      ) : null}
      {importState && !importState.ok ? (
        <p className="text-sm text-amber-200" role="status">
          {importState.detail}
        </p>
      ) : null}

      {projection.canImport && hudl && !hudl.importStatement ? (
        <form action={importAction} className="space-y-2">
          <input type="hidden" name="recordId" value={hudl.id} />
          <label className="block text-sm text-white" htmlFor={`label-${hudl.id}`}>
            Label for your Hudl link
          </label>
          <input
            id={`label-${hudl.id}`}
            name="statement"
            className={inputClass}
            placeholder="Junior highlight reel"
          />
          <button
            type="submit"
            disabled={importPending}
            className="inline-flex min-h-11 items-center rounded-sm border border-electric/50 bg-electric/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-electric"
          >
            Save label
          </button>
        </form>
      ) : null}

      {projection.canSave ? (
        <form action={saveAction} className="space-y-2">
          <label className="block text-sm text-white" htmlFor="portfolio-home-url">
            Paste a Hudl film link or SportsRecruits profile link
          </label>
          <input
            id="portfolio-home-url"
            name="url"
            className={inputClass}
            placeholder="https://"
          />
          <button type="submit" disabled={savePending} className={buttonClass}>
            Save link
          </button>
        </form>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {hudl && projection.canRemove ? (
          <button
            type="button"
            disabled={pending}
            className={buttonClass}
            onClick={() => {
              startTransition(() => {
                void markPortfolioLinkBrokenAction(hudl.id);
              });
            }}
          >
            Mark Hudl link broken
          </button>
        ) : null}
        {hudl && projection.canRemove ? (
          <button
            type="button"
            disabled={pending}
            className={buttonClass}
            onClick={() => {
              startTransition(() => {
                void removePortfolioLinkAction(hudl.id);
              });
            }}
          >
            Remove Hudl link
          </button>
        ) : null}
        {projection.canRemove ? (
          <button
            type="button"
            disabled={pending}
            className={buttonClass}
            onClick={() => {
              startTransition(() => {
                void revokePortfolioConsentAction();
              });
            }}
          >
            Withdraw consent
          </button>
        ) : null}
      </div>
    </div>
  );
}
