"use client";

import { useState, useTransition } from "react";
import { saveGraphMeasurementAction } from "@/app/actions/save-graph-measurement";
import {
  GRAPH_ORDINAL_LABELS,
  GRAPH_SELF_REPORTED_FIELDS,
  findGraphSelfReportedField,
} from "@/lib/athlete-graph/self-reported-fields";
import { requestGraphSave } from "@/lib/athlete-graph/save-request";

const GROUP_LABELS: Record<string, string> = {
  identity: "Identity extras",
  academics: "Academics",
  measurements: "Measurements and testing",
  film: "Film and awards",
  voice: "Strengths and goals",
};

/**
 * Self-reported profile fields save into the canonical graph as observations
 * with a date and a source, so they survive a device change and are labeled as
 * self-reported rather than verified.
 */
export function GraphMeasurementForm({ athleteId }: { athleteId: string }) {
  const [fieldId, setFieldId] = useState<string>(GRAPH_SELF_REPORTED_FIELDS[0].id);
  const [value, setValue] = useState("");
  const [observedOn, setObservedOn] = useState("");
  const [testingMethod, setTestingMethod] = useState("");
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
      const result = await requestGraphSave(() =>
        saveGraphMeasurementAction(fieldId, submitted, athleteId, {
          observedOn,
          testingMethod,
        }),
      );
      if (result.success) {
        setValue("");
        setTestingMethod("");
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
          Field
          <select
            id="graph-measurement-field"
            name="measurement"
            aria-label="Field"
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
                {GROUP_LABELS[item.group]} — {item.label}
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
              step="0.01"
              onChange={(event) => setValue(event.target.value)}
              placeholder={`${field.min}–${field.max} ${field.unit}`}
              className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            />
          ) : field.kind === "ordinal" ? (
            <select
              id="graph-measurement-value"
              name="value"
              aria-label="Value"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              <option value="">Choose…</option>
              {field.options.map((option) => (
                <option key={option} value={option}>
                  {GRAPH_ORDINAL_LABELS[option] ?? option}
                </option>
              ))}
            </select>
          ) : (
            <input
              id="graph-measurement-value"
              name="value"
              aria-label="Value"
              type={field.kind === "url" ? "url" : "text"}
              value={value}
              maxLength={field.maxLength}
              placeholder={field.placeholder}
              onChange={(event) => setValue(event.target.value)}
              className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            />
          )}
        </label>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex flex-1 flex-col gap-1 text-xs uppercase tracking-wider text-muted">
          Observation date
          <input
            type="date"
            value={observedOn}
            onChange={(event) => setObservedOn(event.target.value)}
            className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          />
        </label>
        <label className="flex flex-1 flex-col gap-1 text-xs uppercase tracking-wider text-muted">
          Testing method or source
          <input
            type="text"
            value={testingMethod}
            maxLength={80}
            placeholder="Laser, hand time, school transcript…"
            onChange={(event) => setTestingMethod(event.target.value)}
            className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm normal-case tracking-normal text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          />
        </label>
        <button
          type="submit"
          disabled={pending || !value}
          className="min-h-11 self-end rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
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
        Saved to your athlete record with the date you enter and marked
        self-reported. It is not presented as independently verified. Unknown
        stays unknown — leave a field blank rather than guessing.
      </p>
    </form>
  );
}
