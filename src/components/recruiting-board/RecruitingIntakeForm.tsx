"use client";

import { useState } from "react";
import { HydrationSafeInput, HydrationSafeTextarea } from "@/components/ui/HydrationSafeField";
import { NextBestActionBar } from "@/components/recruiting-board/NextBestActionBar";
import { GlowButton } from "@/components/ui/GlowButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  appendNotePhrase,
  DESIRED_LEVEL_PRESETS,
  FOOTBALL_TYPE_PRESETS,
  formatRadiusSummary,
  isDesiredLevelPresetActive,
  isSearchRadiusPresetActive,
  NOTES_HELPER_CHIPS,
  SEARCH_RADIUS_PRESETS,
  toggleDesiredLevelPreset,
  urgencyPresetLabel,
  URGENCY_PRESETS,
} from "@/lib/recruiting-board/intake-presets";
import {
  buildRecruitingBoardPayload,
  CURRENT_LEVEL_OPTIONS,
  DESIRED_LEVEL_OPTIONS,
  getWizardStepFieldErrors,
  labelForOption,
  labelsForValues,
  RECRUITING_INTAKE_DEFAULTS,
  type RecruitingIntakeWizardState,
  US_STATE_OPTIONS,
  validateFullIntake,
  validateWizardStep,
  WIZARD_STEP_TITLES,
  WIZARD_TOTAL_STEPS,
} from "@/lib/recruiting-board/intake-wizard";
import { ageBandHelperLabel, deriveAgeBand } from "@/lib/progressive-profile/age-band";
import {
  DEFAULT_PROGRESSIVE_INTAKE_EXTRAS,
  FILM_STATUS_OPTIONS,
  GPA_BAND_OPTIONS,
  persistGpaBandValue,
  PRIMARY_GOAL_OPTIONS,
  resolveGpaReviewDisplay,
  toProgressiveExtrasPayload,
  type ProgressiveIntakeExtrasForm,
} from "@/lib/progressive-profile/intake-extras";
import { saveIntakeExtrasForSession } from "@/lib/progressive-profile/profile-store-client";
import type { ClientRecruitingPackage } from "@/lib/recruiting-board/types";
import { writeStoredRecruitingSessionId } from "@/lib/recruiting-board/session-resume-client";
import { cn } from "@/lib/cn";

const POSITION_SUGGESTIONS = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "K", "P"];

const inputClassName =
  "w-full min-h-11 rounded-sm border border-white/10 bg-black/30 px-3 py-2 text-base text-white";

function PrivacyReassuranceBox() {
  return (
    <div className="rounded-sm border border-emerald-500/25 bg-emerald-500/5 p-4 text-sm text-emerald-100/90">
      <p>
        We only ask for public recruiting info here. Do not add phone numbers, home
        addresses, parent info, or private details.
      </p>
      <p className="mt-2 text-xs text-emerald-100/70">
        Data use summary:{" "}
        <a href="/privacy" className="underline hover:text-white">
          Privacy
        </a>
        {" · "}
        <a href="/terms" className="underline hover:text-white">
          Terms
        </a>
        {" · "}
        <a href="/privacy/request" className="underline hover:text-white">
          Deletion / export request
        </a>
      </p>
    </div>
  );
}

function WizardProgress({ step }: { step: number }) {
  const percent = (step / WIZARD_TOTAL_STEPS) * 100;

  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex items-center justify-between gap-2 text-sm">
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          Step {step} of {WIZARD_TOTAL_STEPS}
        </p>
        <p className="hidden text-muted sm:block">{WIZARD_STEP_TITLES[step - 1]}</p>
      </div>
      <p className="text-sm text-muted sm:hidden">{WIZARD_STEP_TITLES[step - 1]}</p>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuenow={step}
        aria-valuemin={1}
        aria-valuemax={WIZARD_TOTAL_STEPS}
        aria-label={`Step ${step} of ${WIZARD_TOTAL_STEPS}`}
      >
        <div
          className="h-full rounded-full bg-gold transition-all duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function FieldHelper({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted">{children}</p>;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-red-300">{message}</p>;
}

function toggleInList(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

const presetChipClassName = (active: boolean) =>
  cn(
    "min-h-11 rounded-sm border px-3 py-2 text-left text-sm text-white transition",
    active
      ? "border-gold/40 bg-gold/10 text-gold"
      : "border-white/10 bg-black/20 hover:border-white/20 hover:bg-white/5",
  );

function PresetChip({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(presetChipClassName(active), className)}
    >
      {children}
    </button>
  );
}

interface RecruitingIntakeFormProps {
  onBuilt: (sessionId: string) => void;
  /** Optional CTA label override (public lead magnet). */
  submitLabel?: string;
  submittingLabel?: string;
  onIntakeStarted?: () => void;
  /** Optional hook when the build request fails (public board honest fallback). */
  onBuildError?: (message: string) => void;
  /**
   * Replaces the durable-build request with a caller-supplied submit. The public
   * board uses this for the session-only deterministic preview, which must not
   * create a session, claim token, or any stored profile.
   */
  onSubmitOverride?: (
    payload: ReturnType<typeof buildRecruitingBoardPayload>,
  ) => Promise<void>;
}

export function RecruitingIntakeForm({
  onBuilt,
  submitLabel = "Build my recruiting board",
  submittingLabel = "Building your board...",
  onIntakeStarted,
  onBuildError,
  onSubmitOverride,
}: RecruitingIntakeFormProps) {
  const [step, setStep] = useState(1);
  const [values, setValues] = useState<RecruitingIntakeWizardState>(
    RECRUITING_INTAKE_DEFAULTS,
  );
  const [extras, setExtras] = useState<ProgressiveIntakeExtrasForm>(
    DEFAULT_PROGRESSIVE_INTAKE_EXTRAS,
  );
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof RecruitingIntakeWizardState, string>>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [intakeStarted, setIntakeStarted] = useState(false);

  function markIntakeStarted() {
    if (intakeStarted) return;
    setIntakeStarted(true);
    onIntakeStarted?.();
  }

  function updateField<K extends keyof RecruitingIntakeWizardState>(
    key: K,
    value: RecruitingIntakeWizardState[K],
  ) {
    markIntakeStarted();
    setValues((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function updateExtra<K extends keyof ProgressiveIntakeExtrasForm>(
    key: K,
    value: ProgressiveIntakeExtrasForm[K],
  ) {
    markIntakeStarted();
    setExtras((prev) => ({ ...prev, [key]: value }));
  }

  const derivedBand = deriveAgeBand(values.currentLevel, values.gradYear);

  function runStepValidation(targetStep: number): boolean {
    const errors = getWizardStepFieldErrors(targetStep, values);
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function handleNext() {
    if (!runStepValidation(step)) {
      setSubmitError("Please fix the highlighted field before continuing.");
      return;
    }
    setStep((s) => Math.min(s + 1, WIZARD_TOTAL_STEPS));
    setSubmitError(null);
  }

  function handleBack() {
    setStep((s) => Math.max(s - 1, 1));
    setFieldErrors({});
    setSubmitError(null);
  }

  async function handleSubmit() {
    const full = validateFullIntake(values);
    if (!full.success) {
      const errors: Partial<Record<keyof RecruitingIntakeWizardState, string>> = {};
      for (const issue of full.error.issues) {
        const field = issue.path[0];
        if (typeof field === "string" && !errors[field as keyof RecruitingIntakeWizardState]) {
          errors[field as keyof RecruitingIntakeWizardState] = issue.message;
        }
      }
      setFieldErrors(errors);
      setSubmitError("Please fix the highlighted fields before building your board.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const payload = buildRecruitingBoardPayload(values);

    if (onSubmitOverride) {
      try {
        await onSubmitOverride(payload);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Could not build your preview.";
        setSubmitError(message);
        onBuildError?.(message);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      const res = await fetch("/api/recruiting-board/build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const raw = await res.text();
      let json: (ClientRecruitingPackage & { error?: string }) | null = null;
      try {
        json = raw ? (JSON.parse(raw) as ClientRecruitingPackage & { error?: string }) : null;
      } catch {
        throw new Error(
          res.ok
            ? "Could not start build."
            : "Build service is temporarily unavailable. Try again in a moment — we never invent schools.",
        );
      }
      if (!res.ok) {
        throw new Error(json?.error ?? "Could not start build.");
      }
      if (!json?.sessionId) {
        throw new Error("Could not start build.");
      }
      const claimToken =
        json &&
        typeof json === "object" &&
        "claimToken" in json &&
        typeof (json as { claimToken?: unknown }).claimToken === "string"
          ? (json as { claimToken: string }).claimToken
          : null;
      if (claimToken) {
        const { writeClaimTokenForSession } = await import(
          "@/lib/auth/claim-token-client"
        );
        writeClaimTokenForSession(json.sessionId, claimToken);
      }
      saveIntakeExtrasForSession(
        json.sessionId,
        toProgressiveExtrasPayload(extras, values, new Date().toISOString()),
      );
      if (json.authenticatedOwner) {
        writeStoredRecruitingSessionId(json.sessionId);
      }
      onBuilt(json.sessionId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not start build.";
      setSubmitError(message);
      onBuildError?.(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PrivacyReassuranceBox />
      <WizardProgress step={step} />

      <GlassPanel className="space-y-5">
        {step > 1 && (
          <button
            type="button"
            onClick={handleBack}
            disabled={submitting}
            className="min-h-11 text-sm text-muted hover:text-white disabled:opacity-50 sm:hidden"
          >
            ← Back
          </button>
        )}
        <div>
          <h2 className="font-display text-xl text-white md:text-2xl">
            {WIZARD_STEP_TITLES[step - 1]}
          </h2>
          {step === 1 && (
            <p className="mt-1 text-sm text-muted">
              About 3–5 minutes. Optional film, GPA, and goals can be skipped. We will ask for deeper profile details only when they improve
              your next step.
            </p>
          )}
          {step === 2 && (
            <p className="mt-1 text-sm text-muted">
              Tell us where you are willing to play. Pick at least one level and one state.
            </p>
          )}
          {step === 3 && (
            <p className="mt-1 text-sm text-muted">
              Coaches look at public film and profiles first. All fields here are optional.
            </p>
          )}
          {step === 4 && (
            <p className="mt-1 text-sm text-muted">
              Help us understand your timeline and playing style.
            </p>
          )}
          {step === 5 && (
            <p className="mt-1 text-sm text-muted">
              Double-check your answers, then we will build your school target list.
            </p>
          )}
        </div>

        {step === 1 && (
          <div className="grid gap-5 sm:grid-cols-2">
            <fieldset className="space-y-2 sm:col-span-2">
              <legend className="text-sm text-white">I am the…</legend>
              <FieldHelper>
                Parents/guardians can fill athlete facts. We still won’t ask for private
                phone numbers here.
              </FieldHelper>
              <div className="flex flex-wrap gap-2">
                <PresetChip
                  active={extras.actorRole === "athlete"}
                  onClick={() => updateExtra("actorRole", "athlete")}
                >
                  Athlete
                </PresetChip>
                <PresetChip
                  active={extras.actorRole === "parent"}
                  onClick={() => updateExtra("actorRole", "parent")}
                >
                  Parent / guardian
                </PresetChip>
              </div>
            </fieldset>

            <div className="space-y-2 sm:col-span-2">
              <span className="text-sm text-white">Sport</span>
              <FieldHelper>Football recruiting is supported today.</FieldHelper>
              <div className="flex flex-wrap gap-2">
                {FOOTBALL_TYPE_PRESETS.map((preset) => (
                  <PresetChip
                    key={preset.value}
                    active={values.footballType === preset.value}
                    onClick={() =>
                      updateField(
                        "footballType",
                        preset.value as RecruitingIntakeWizardState["footballType"],
                      )
                    }
                    className="min-w-[5.5rem] text-center"
                  >
                    {preset.label}
                  </PresetChip>
                ))}
              </div>
              <FieldError message={fieldErrors.footballType} />
            </div>

            <label className="block space-y-1.5">
              <span className="text-sm text-white">Position</span>
              <HydrationSafeInput
                value={values.position}
                onValue={(next) => updateField("position", next)}
                list="position-suggestions"
                className={inputClassName}
                placeholder="WR"
                autoComplete="off"
              />
              <datalist id="position-suggestions">
                {POSITION_SUGGESTIONS.map((pos) => (
                  <option key={pos} value={pos} />
                ))}
              </datalist>
              <FieldHelper>Your main spot on the field — use a short code like WR or QB.</FieldHelper>
              <FieldError message={fieldErrors.position} />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm text-white">Graduation year</span>
              <HydrationSafeInput
                value={values.gradYear}
                onValue={(next) => updateField("gradYear", next)}
                inputMode="numeric"
                maxLength={4}
                className={inputClassName}
                placeholder="2027"
              />
              <FieldHelper>The year you finish high school or your current program.</FieldHelper>
              {ageBandHelperLabel(derivedBand) ? (
                <FieldHelper>{ageBandHelperLabel(derivedBand)}</FieldHelper>
              ) : null}
              <FieldError message={fieldErrors.gradYear} />
            </label>

            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-sm text-white">Current level</span>
              <select
                value={values.currentLevel}
                onChange={(e) => updateField("currentLevel", e.target.value)}
                className={inputClassName}
              >
                {CURRENT_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <FieldHelper>Where you play right now.</FieldHelper>
              <FieldError message={fieldErrors.currentLevel} />
            </label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <fieldset className="space-y-3">
              <legend className="text-sm text-white">Desired level</legend>
              <FieldHelper>Tap a quick pick, or fine-tune below.</FieldHelper>
              <div className="flex flex-wrap gap-2">
                {DESIRED_LEVEL_PRESETS.map((preset) => (
                  <PresetChip
                    key={preset.id}
                    active={isDesiredLevelPresetActive(values.desiredLevels, preset.values)}
                    onClick={() =>
                      updateField(
                        "desiredLevels",
                        toggleDesiredLevelPreset(values.desiredLevels, preset.values),
                      )
                    }
                  >
                    {preset.label}
                  </PresetChip>
                ))}
                <PresetChip
                  active={extras.exploringUnsure}
                  onClick={() => {
                    const next = !extras.exploringUnsure;
                    updateExtra("exploringUnsure", next);
                    if (next && values.desiredLevels.length === 0) {
                      updateField(
                        "desiredLevels",
                        DESIRED_LEVEL_OPTIONS.map((option) => option.value),
                      );
                    }
                  }}
                >
                  Unsure / still exploring
                </PresetChip>
              </div>
              <FieldHelper>
                Unsure is valid. We’ll keep options broad and explain fit with more unknowns.
              </FieldHelper>
              <p className="text-xs text-muted">Fine-tune specific levels (optional)</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {DESIRED_LEVEL_OPTIONS.map((opt) => {
                  const selected = values.desiredLevels.includes(opt.value);

                  return (
                    <label
                      key={opt.value}
                      className={cn(
                        "flex min-h-11 cursor-pointer select-none touch-manipulation rounded-sm border px-3 py-2.5 text-sm text-white transition",
                        selected
                          ? "border-gold/40 bg-gold/10"
                          : "border-white/10 bg-black/20 hover:border-white/20",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() =>
                          updateField(
                            "desiredLevels",
                            toggleInList(values.desiredLevels, opt.value),
                          )
                        }
                        className="peer sr-only"
                      />
                      <span className="pointer-events-none flex w-full items-center justify-between gap-3">
                        {opt.label}
                        {selected ? (
                          <span aria-hidden className="text-gold">
                            ✓
                          </span>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
              </div>
              <FieldError message={fieldErrors.desiredLevels} />
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="text-sm text-white">Preferred states or regions</legend>
              <FieldHelper>Choose states where you would play. Select all that apply.</FieldHelper>
              <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto rounded-sm border border-white/10 p-2.5 sm:grid-cols-3 sm:p-3 md:grid-cols-5 lg:grid-cols-6">
                {US_STATE_OPTIONS.map((state) => {
                  const selected = values.statesRegions.includes(state);

                  return (
                    <label
                      key={state}
                      className={cn(
                        "relative flex min-h-11 cursor-pointer select-none touch-manipulation items-center justify-center rounded-sm border px-2 py-2.5 text-sm text-white transition",
                        selected
                          ? "border-gold/40 bg-gold/10"
                          : "border-white/10 bg-black/20 hover:border-white/20",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() =>
                          updateField(
                            "statesRegions",
                            toggleInList(values.statesRegions, state),
                          )
                        }
                        className="peer sr-only"
                      />
                      <span className="pointer-events-none">{state}</span>
                    </label>
                  );
                })}
              </div>
              <FieldError message={fieldErrors.statesRegions} />
            </fieldset>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-sm text-white">Country preference</span>
                <select
                  value={values.countryPreference}
                  onChange={(e) =>
                    updateField(
                      "countryPreference",
                      e.target.value as RecruitingIntakeWizardState["countryPreference"],
                    )
                  }
                  className={inputClassName}
                >
                  <option value="US">United States</option>
                  <option value="INT">Outside the United States</option>
                </select>
                <FieldHelper>Where most of your target schools should be.</FieldHelper>
                <FieldError message={fieldErrors.countryPreference} />
              </label>

              <div className="space-y-2">
                <span className="text-sm text-white">How far from home?</span>
                <FieldHelper>Optional. Pick a distance or enter your own number.</FieldHelper>
                <div className="flex flex-wrap gap-2">
                  {SEARCH_RADIUS_PRESETS.map((preset) => (
                    <PresetChip
                      key={preset.label}
                      active={isSearchRadiusPresetActive(values.radiusMiles, preset.value)}
                      onClick={() => updateField("radiusMiles", preset.value)}
                      className="min-w-[5.5rem] text-center"
                    >
                      {preset.label}
                    </PresetChip>
                  ))}
                </div>
                <input
                  type="number"
                  min={0}
                  max={3000}
                  value={values.radiusMiles}
                  onChange={(e) => updateField("radiusMiles", e.target.value)}
                  className={inputClassName}
                  placeholder="Custom miles"
                />
                <FieldError message={fieldErrors.radiusMiles} />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-5 sm:grid-cols-2">
            <fieldset className="space-y-2 sm:col-span-2">
              <legend className="text-sm text-white">Film status</legend>
              <FieldHelper>
                Honest status helps the next action — “none yet” is OK. Links stay optional.
              </FieldHelper>
              <div className="flex flex-wrap gap-2">
                {FILM_STATUS_OPTIONS.map((option) => (
                  <PresetChip
                    key={option.value}
                    active={extras.filmStatus === option.value}
                    onClick={() => updateExtra("filmStatus", option.value)}
                  >
                    {option.label}
                  </PresetChip>
                ))}
              </div>
            </fieldset>

            {extras.filmStatus !== "no-film" ? (
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-sm text-white">Public film link (optional)</span>
                <HydrationSafeInput
                  type="url"
                  value={values.filmLinkOptional ?? ""}
                  onValue={(next) => updateField("filmLinkOptional", next)}
                  className={inputClassName}
                  placeholder="https://www.hudl.com/..."
                />
                <FieldHelper>
                  Public highlight page only — no private folders with personal info.
                </FieldHelper>
                <FieldError message={fieldErrors.filmLinkOptional} />
              </label>
            ) : null}

            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-sm text-white">Public profile or resume link</span>
              <HydrationSafeInput
                type="url"
                value={values.profileLinkOptional ?? ""}
                onValue={(next) => updateField("profileLinkOptional", next)}
                className={inputClassName}
                placeholder="https://www.maxpreps.com/..."
              />
              <FieldHelper>MaxPreps, a team page, or a public recruiting profile.</FieldHelper>
              <FieldError message={fieldErrors.profileLinkOptional} />
            </label>

            <fieldset className="space-y-2 sm:col-span-2">
              <legend className="text-sm text-white">GPA range (optional)</legend>
              <FieldHelper>Skip if you don’t want to share yet. Exact home address is never required.</FieldHelper>
              <div className="flex flex-wrap gap-2">
                {GPA_BAND_OPTIONS.map((option) => (
                  <PresetChip
                    key={option.value}
                    active={!extras.gpaSeasonSkipped && extras.gpaBand === option.value}
                    onClick={() => {
                      updateExtra("gpaSeasonSkipped", false);
                      updateExtra("gpaBand", option.value);
                      updateField("academicGpaOptional", persistGpaBandValue(option.value));
                    }}
                  >
                    {option.label}
                  </PresetChip>
                ))}
                <PresetChip
                  active={extras.gpaSeasonSkipped}
                    onClick={() => {
                      updateExtra("gpaSeasonSkipped", true);
                      updateExtra("gpaBand", null);
                      updateField("academicGpaOptional", "");
                    }}
                >
                  Skip for now
                </PresetChip>
              </div>
              <FieldError message={fieldErrors.academicGpaOptional} />
            </fieldset>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <fieldset className="space-y-2">
              <legend className="text-sm text-white">Primary goal this season</legend>
              <FieldHelper>One focus for weekly next steps.</FieldHelper>
              <div className="flex flex-wrap gap-2">
                {PRIMARY_GOAL_OPTIONS.map((goal) => (
                  <PresetChip
                    key={goal}
                    active={extras.primaryGoal === goal}
                    onClick={() => updateExtra("primaryGoal", goal)}
                  >
                    {goal}
                  </PresetChip>
                ))}
              </div>
              <HydrationSafeInput
                value={
                  PRIMARY_GOAL_OPTIONS.includes(
                    extras.primaryGoal as (typeof PRIMARY_GOAL_OPTIONS)[number],
                  )
                    ? ""
                    : extras.primaryGoal
                }
                onValue={(next) => updateExtra("primaryGoal", next)}
                className={inputClassName}
                placeholder="Or write one short goal"
                maxLength={120}
              />
            </fieldset>
            <div className="space-y-2">
              <span className="text-sm text-white">How soon do you need help?</span>
              <FieldHelper>Pick the timeline that fits you best.</FieldHelper>
              <div className="grid gap-2 sm:grid-cols-3">
                {URGENCY_PRESETS.map((preset) => (
                  <PresetChip
                    key={preset.value}
                    active={values.urgency === preset.value}
                    onClick={() =>
                      updateField(
                        "urgency",
                        preset.value as RecruitingIntakeWizardState["urgency"],
                      )
                    }
                    className="flex flex-col items-start gap-0.5"
                  >
                    <span className="font-medium">{preset.label}</span>
                    <span className="text-xs text-muted">{preset.helper}</span>
                  </PresetChip>
                ))}
              </div>
              <FieldError message={fieldErrors.urgency} />
            </div>

            <div className="space-y-2">
              <span className="text-sm text-white">Notes and playing style (optional)</span>
              <FieldHelper>Tap a style that fits you, then add your own words below.</FieldHelper>
              <div className="flex flex-wrap gap-2">
                {NOTES_HELPER_CHIPS.map((chip) => (
                  <PresetChip
                    key={chip}
                    active={(values.notes ?? "").toLowerCase().includes(chip.toLowerCase())}
                    onClick={() =>
                      updateField("notes", appendNotePhrase(values.notes ?? "", chip))
                    }
                    className="text-xs"
                  >
                    {chip}
                  </PresetChip>
                ))}
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="sr-only">Notes and playing style</span>
              <HydrationSafeTextarea
                value={values.notes ?? ""}
                onValue={(next) => updateField("notes", next)}
                rows={4}
                className={cn(inputClassName, "min-h-[7rem] resize-y")}
                placeholder="Example: 4.5 forty, team captain, open to walk-on paths."
              />
              <FieldHelper>
                Share stats or style coaches should know. Do not include phone numbers or
                addresses.
              </FieldHelper>
              <FieldError message={fieldErrors.notes} />
            </label>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4 text-sm">
            <SummarySection title="You as an athlete">
              <SummaryRow
                label="Completed by"
                value={extras.actorRole === "parent" ? "Parent / guardian" : "Athlete"}
              />
              <SummaryRow
                label="Sport"
                value={
                  FOOTBALL_TYPE_PRESETS.find((preset) => preset.value === values.footballType)
                    ?.label ?? values.footballType
                }
              />
              <SummaryRow label="Position" value={values.position || "—"} />
              <SummaryRow label="Graduation year" value={values.gradYear || "—"} />
              <SummaryRow
                label="Current level"
                value={labelForOption(CURRENT_LEVEL_OPTIONS, values.currentLevel)}
              />
            </SummarySection>

            <SummarySection title="Where you want to play">
              <SummaryRow
                label="Desired levels"
                value={
                  values.desiredLevels.length > 0
                    ? labelsForValues(DESIRED_LEVEL_OPTIONS, values.desiredLevels).join(", ")
                    : "—"
                }
              />
              <SummaryRow
                label="States"
                value={
                  values.statesRegions.length > 0
                    ? values.statesRegions.join(", ")
                    : "—"
                }
              />
              <SummaryRow
                label="Country"
                value={values.countryPreference === "US" ? "United States" : "International"}
              />
              <SummaryRow
                label="Search radius"
                value={formatRadiusSummary(values.radiusMiles)}
              />
            </SummarySection>

            <SummarySection title="Your proof">
              <SummaryRow
                label="Film status"
                value={
                  FILM_STATUS_OPTIONS.find((option) => option.value === extras.filmStatus)
                    ?.label ?? "Not added"
                }
              />
              <SummaryRow
                label="Film link"
                value={(values.filmLinkOptional ?? "").trim() || "Not added"}
              />
              <SummaryRow
                label="Profile link"
                value={(values.profileLinkOptional ?? "").trim() || "Not added"}
              />
              <SummaryRow
                label="GPA"
                value={resolveGpaReviewDisplay({
                  academicGpaOptional: values.academicGpaOptional,
                  gpaBand: extras.gpaBand,
                  gpaSeasonSkipped: extras.gpaSeasonSkipped,
                })}
              />
            </SummarySection>

            <SummarySection title="Fit preferences">
              <SummaryRow
                label="Primary goal"
                value={extras.primaryGoal.trim() || "Not added"}
              />
              <SummaryRow
                label="Timeline"
                value={urgencyPresetLabel(values.urgency)}
              />
              <SummaryRow
                label="Notes"
                value={(values.notes ?? "").trim() || "None"}
              />
            </SummarySection>

            {!validateWizardStep(1, values) ||
            !validateWizardStep(2, values) ||
            !validateWizardStep(3, values) ||
            !validateWizardStep(4, values) ? (
              <p className="text-xs text-amber-200">
                Something still needs a fix. Use Back to update earlier steps.
              </p>
            ) : null}
          </div>
        )}
      </GlassPanel>

      {submitError && (
        <p role="alert" className="text-sm text-red-300">
          {submitError}
        </p>
      )}

      <div className="hidden flex-col-reverse gap-3 sm:flex sm:flex-row sm:items-center sm:justify-between">
        {step > 1 ? (
          <button
            type="button"
            onClick={handleBack}
            disabled={submitting}
            className="min-h-11 rounded-sm border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/5 disabled:opacity-50"
          >
            Back
          </button>
        ) : (
          <span />
        )}

        {step < WIZARD_TOTAL_STEPS ? (
          <GlowButton type="button" onClick={handleNext} className="w-full sm:ml-auto sm:w-auto">
            Continue
          </GlowButton>
        ) : (
          <GlowButton
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className="w-full sm:ml-auto sm:w-auto"
          >
            {submitting ? submittingLabel : submitLabel}
          </GlowButton>
        )}
      </div>

      <NextBestActionBar
        actionLabel={step < WIZARD_TOTAL_STEPS ? "Continue" : "Build board"}
        onAction={() => {
          if (step < WIZARD_TOTAL_STEPS) {
            handleNext();
            return;
          }
          void handleSubmit();
        }}
        disabled={submitting}
        hidden={false}
      />
    </div>
  );
}

function SummarySection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-sm border border-white/10 bg-black/20 p-4">
      <h3 className="font-hud text-xs uppercase tracking-wider text-gold">{title}</h3>
      <dl className="mt-3 space-y-2">{children}</dl>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[9rem_1fr]">
      <dt className="text-muted">{label}</dt>
      <dd className="break-words text-white">{value}</dd>
    </div>
  );
}
