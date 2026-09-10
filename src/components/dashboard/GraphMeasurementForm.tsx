"use client";

import { useState, useTransition } from "react";
import { saveGraphMeasurementAction } from "@/app/actions/save-graph-measurement";
import {
  GPA_BAND_LABELS,
  GRAPH_SELF_REPORTED_FIELDS,
  findGraphSelfReportedField,
} from "@/lib/athlete-graph/self-reported-fields";

/**
 * Self-reported profile fields save into the canonical graph as observations
 * with a date and a source, so they survive a device change and are labeled as
 * self-reported rather than verified.
 */
export function GraphMeasurementForm({ athleteId }: { athleteId: string }) {
  const [fieldId, setFieldId] = useState<string>(GRAPH_SELF_REPORTED_FIELDS[0].id);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<
    { kind: "ok" | "error"; text: string } | null
  >(null);
  const [pending, startTransition] = useTransition();

  const field = findGraphSelfReportedField(fieldId)!;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const submitted = value;
    startTransition(async () => {
      const result = await saveGraphMeasurementAction(
        fieldId,
        submitted,
        athleteId,
      );
      if (result.success) {
        setValue("");
        setMessage({
          kind: "ok",
          text: `Saved. ${field.label} is now on the Evidence tab as self-reported.`,
        });
      } else {
        setMessage({ kind: "error", text: result.error });
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-sm border border-white/10 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label
          htmlFor="graph-measurement-field"
          className="flex flex-col gap-1 text-xs uppercase tracking-wider text-muted"
        >
          Measurement
          <select
            id="graph-measurement-field"
            name="measurement"
            aria-label="Measurement"
            value={fieldId}
            onChange={(event) => {
              setFieldId(event.target.value);
              setValue("");
              setMessage(null);
            }}
            className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            {GRAPH_SELF_REPORTED_FIELDS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label
          htmlFor="graph-measurement-value"
          className="flex flex-1 flex-col gap-1 text-xs uppercase tracking-wider text-muted"
        >
          Value
          {field.kind === "number" ? (
            <input
              id="graph-measurement-value"
              name="value"
              aria-label="Value"
              type="number"
              inputMode="decimal"
              value={value}
              min={field.min}
              max={field.max}
              step="0.1"
              onChange={(event) => setValue(event.target.value)}
              placeholder={`${field.min}–${field.max} ${field.unit}`}
              className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            />
          ) : (
            <select
              id="graph-measurement-value"
              name="value"
              aria-label="Value"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              <option value="">Choose a band</option>
              {field.options.map((option) => (
                <option key={option} value={option}>
                  {GPA_BAND_LABELS[option] ?? option}
                </option>
              ))}
            </select>
          )}
        </label>

        <button
          type="submit"
          disabled={pending || !value}
          className="min-h-11 rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>

      {message ? (
        <p
          role="status"
          aria-live="polite"
          className={message.kind === "ok" ? "text-sm text-emerald-300" : "text-sm text-red-300"}
        >
          {message.text}
        </p>
      ) : null}

      <p className="text-xs text-muted">
        Saved to your athlete record with today&apos;s date and marked
        self-reported. It is not presented as coach-verified.
      </p>
    </form>
  );
}
