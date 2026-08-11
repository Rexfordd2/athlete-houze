"use client";

import type {
  DemoAthleteInput,
  FilmStatus,
  ParentCoachSupport,
  RecruitingActivity,
  SocialContentConsistency,
  TargetLevel,
  TrainingConsistency,
} from "@/lib/athlete-houze/value/demo-athlete-input";
import {
  EMPTY_DEMO_ATHLETE_INPUT,
  SAMPLE_DEMO_ATHLETE_INPUT,
} from "@/lib/athlete-houze/value/demo-athlete-input";
import { ReadinessLabelBadge } from "./ReadinessLabelBadge";
import { cn } from "@/lib/cn";

interface AthleteDemoInputPanelProps {
  value: DemoAthleteInput;
  onChange: (value: DemoAthleteInput) => void;
  compact?: boolean;
  className?: string;
}

const selectClass =
  "w-full rounded-lg border border-white/10 bg-carbon/80 px-3 py-2 text-sm text-white focus:border-electric/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/40";
const inputClass =
  "w-full rounded-lg border border-white/10 bg-carbon/80 px-3 py-2 text-sm text-white placeholder:text-muted focus:border-electric/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/40";

export function AthleteDemoInputPanel({
  value,
  onChange,
  compact = false,
  className,
}: AthleteDemoInputPanelProps) {
  const update = <K extends keyof DemoAthleteInput>(key: K, val: DemoAthleteInput[K]) => {
    onChange({ ...value, [key]: val });
  };

  return (
    <section
      className={cn(
        "rounded-2xl border border-white/10 bg-graphite/60 p-4 md:p-5",
        className,
      )}
      aria-label="Athlete demo input"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
            Athlete details
          </p>
          <h2 className="mt-1 font-display text-lg text-white">
            {compact ? "Quick inputs" : "Put in a few details"}
          </h2>
          <p className="mt-1 text-xs text-muted">
            Local demo only — no email, phone, or database storage.
          </p>
        </div>
        <ReadinessLabelBadge label="usable-now" />
      </div>

      <div
        className={cn(
          "mt-4 grid gap-3",
          compact ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2",
        )}
      >
        <Field label="Name (optional)">
          <input
            type="text"
            className={inputClass}
            placeholder="Demo Athlete"
            value={value.athleteName ?? ""}
            onChange={(e) => update("athleteName", e.target.value)}
            autoComplete="off"
          />
        </Field>

        <Field label="Sport">
          <select
            className={selectClass}
            value={value.sport}
            onChange={(e) => update("sport", e.target.value)}
          >
            <option value="football">Football</option>
            <option value="basketball">Basketball</option>
            <option value="soccer">Soccer</option>
            <option value="other">Other</option>
          </select>
        </Field>

        <Field label="Position" required>
          <input
            type="text"
            className={inputClass}
            placeholder="Wide Receiver"
            value={value.position}
            onChange={(e) => update("position", e.target.value)}
          />
        </Field>

        <Field label="Grad year" required>
          <input
            type="number"
            className={inputClass}
            min={2024}
            max={2032}
            value={value.graduationYear}
            onChange={(e) => update("graduationYear", Number(e.target.value))}
          />
        </Field>

        {!compact ? (
          <>
            <Field label="Height (optional)">
              <input
                type="text"
                className={inputClass}
                placeholder={`5'11"`}
                value={value.height ?? ""}
                onChange={(e) => update("height", e.target.value)}
              />
            </Field>

            <Field label="Weight (optional)">
              <input
                type="text"
                className={inputClass}
                placeholder="175"
                value={value.weight ?? ""}
                onChange={(e) => update("weight", e.target.value)}
              />
            </Field>

            <Field label="GPA (optional)">
              <input
                type="number"
                className={inputClass}
                min={0}
                max={4}
                step={0.1}
                placeholder="3.4"
                value={value.gpa ?? ""}
                onChange={(e) =>
                  update("gpa", e.target.value ? Number(e.target.value) : undefined)
                }
              />
            </Field>
          </>
        ) : null}

        <Field label="Primary goal" required className={compact ? "sm:col-span-2" : "sm:col-span-2"}>
          <input
            type="text"
            className={inputClass}
            placeholder="Build recruiting proof and start outreach"
            value={value.primaryGoal}
            onChange={(e) => update("primaryGoal", e.target.value)}
          />
        </Field>

        <Field label="Film status">
          <select
            className={selectClass}
            value={value.currentFilmStatus}
            onChange={(e) => update("currentFilmStatus", e.target.value as FilmStatus)}
          >
            <option value="no-film">No film</option>
            <option value="raw-clips">Raw clips</option>
            <option value="highlight-ready">Highlight ready</option>
            <option value="full-game-ready">Full game ready</option>
          </select>
        </Field>

        <Field label="Training consistency">
          <select
            className={selectClass}
            value={value.trainingConsistency}
            onChange={(e) =>
              update("trainingConsistency", e.target.value as TrainingConsistency)
            }
          >
            <option value="low">Low</option>
            <option value="building">Building</option>
            <option value="consistent">Consistent</option>
          </select>
        </Field>

        {!compact ? (
          <>
            <Field label="Content consistency">
              <select
                className={selectClass}
                value={value.socialContentConsistency}
                onChange={(e) =>
                  update("socialContentConsistency", e.target.value as SocialContentConsistency)
                }
              >
                <option value="none">None</option>
                <option value="inconsistent">Inconsistent</option>
                <option value="weekly">Weekly</option>
                <option value="strong">Strong</option>
              </select>
            </Field>

            <Field label="Recruiting activity">
              <select
                className={selectClass}
                value={value.recruitingActivity}
                onChange={(e) =>
                  update("recruitingActivity", e.target.value as RecruitingActivity)
                }
              >
                <option value="none">None</option>
                <option value="made-list">Made list</option>
                <option value="emailed-coaches">Emailed coaches</option>
                <option value="getting-replies">Getting replies</option>
              </select>
            </Field>

            <Field label="Parent/coach support">
              <select
                className={selectClass}
                value={value.parentCoachSupport}
                onChange={(e) =>
                  update("parentCoachSupport", e.target.value as ParentCoachSupport)
                }
              >
                <option value="unknown">Unknown</option>
                <option value="parent-only">Parent only</option>
                <option value="coach-only">Coach only</option>
                <option value="both">Both</option>
              </select>
            </Field>

            <Field label="Region / state (optional)">
              <input
                type="text"
                className={inputClass}
                placeholder="TX"
                value={value.region ?? ""}
                onChange={(e) => update("region", e.target.value)}
              />
            </Field>
          </>
        ) : null}

        <Field label="Target level">
          <select
            className={selectClass}
            value={value.targetLevel}
            onChange={(e) => update("targetLevel", e.target.value as TargetLevel)}
          >
            <option value="FBS">FBS</option>
            <option value="FCS">FCS</option>
            <option value="DII">DII</option>
            <option value="DIII">DIII</option>
            <option value="NAIA">NAIA</option>
            <option value="JUCO">JUCO</option>
            <option value="Unsure">Unsure</option>
          </select>
        </Field>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onChange({ ...SAMPLE_DEMO_ATHLETE_INPUT })}
          className="min-h-[44px] rounded-lg border border-gold/30 bg-gold/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-gold transition hover:bg-gold/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Use sample athlete
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...EMPTY_DEMO_ATHLETE_INPUT })}
          className="min-h-[44px] rounded-lg border border-white/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-muted transition hover:border-white/20 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          Clear demo inputs
        </button>
      </div>
    </section>
  );
}

function Field({
  label,
  children,
  required,
  className,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="font-hud text-[9px] uppercase tracking-wider text-muted">
        {label}
        {required ? " *" : ""}
      </span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
