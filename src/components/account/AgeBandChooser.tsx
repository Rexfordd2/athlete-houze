"use client";

import { useState } from "react";
import {
  AGE_BAND_OPTIONS,
  isAccountAgeBand,
  resolveAgeBandEntry,
  type AccountAgeBand,
  type AgeBandEntryDecision,
} from "@/lib/guardian-account/client";

type AgeBandChooserProps = {
  onResolved?: (decision: AgeBandEntryDecision) => void;
};

/**
 * Minimal age-band decision before saved-account onboarding.
 * Does not collect DOB or other personal information. Does not put the band
 * in the URL.
 */
export function AgeBandChooser({ onResolved }: AgeBandChooserProps) {
  const [selected, setSelected] = useState<AccountAgeBand | null>(null);
  const [decision, setDecision] = useState<AgeBandEntryDecision | null>(null);

  function handleSelect(value: string) {
    if (!isAccountAgeBand(value)) return;
    const next = resolveAgeBandEntry(value);
    setSelected(value);
    setDecision(next);
    onResolved?.(next);
  }

  return (
    <section className="space-y-4" aria-labelledby="age-band-heading">
      <div>
        <h2 id="age-band-heading" className="font-display text-xl text-white">
          Age band
        </h2>
        <p className="mt-1 text-sm text-muted">
          Choose one option to see the correct account path. We do not collect a
          date of birth or other personal information here.
        </p>
      </div>

      <fieldset className="space-y-3">
        <legend className="sr-only">Select age band</legend>
        {AGE_BAND_OPTIONS.map((option) => {
          const inputId = `age-band-${option.value}`;
          return (
            <label
              key={option.value}
              htmlFor={inputId}
              className="flex cursor-pointer items-start gap-3 rounded-sm border border-white/10 bg-white/[0.03] p-3 transition hover:border-white/25"
            >
              <input
                id={inputId}
                type="radio"
                name="age-band"
                value={option.value}
                checked={selected === option.value}
                onChange={(event) => handleSelect(event.target.value)}
                className="mt-1"
              />
              <span>
                <span className="block font-hud text-xs uppercase tracking-wider text-gold">
                  {option.label}
                </span>
                <span className="mt-1 block text-sm text-muted">
                  {option.description}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      {decision ? (
        <div
          className="rounded-sm border border-white/10 bg-graphite/60 p-4"
          role="status"
          data-age-band={decision.ageBand}
          data-collects-identifying={
            decision.collectsIdentifyingInformation ? "true" : "false"
          }
        >
          <p className="font-display text-lg text-white">{decision.headline}</p>
          <p className="mt-2 text-sm text-muted">{decision.explanation}</p>
          <p className="mt-3 text-sm text-electric">{decision.recovery}</p>
          {decision.ageBand === "under_13" ? (
            <p className="mt-3">
              <a
                href="/recruiting-board"
                className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-4 hover:underline"
              >
                Open the session-only public Recruiting Board
              </a>
            </p>
          ) : null}
          {decision.ageBand === "ages_13_17" ? (
            <p className="mt-3 text-xs text-muted">
              Email control is not legal-guardian verification. A parent or
              guardian must start the family account when that flow is enabled.
            </p>
          ) : null}
          {decision.ageBand === "ages_18_plus" ? (
            <p className="mt-3 text-xs text-muted">
              Saved private profiles stay disabled until legal configuration and
              migration gates pass.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
