import type { AppReportRow } from "@/db/schema";
import type { AppReportEventType } from "./contract";

export type MomentumDimension =
  | "performance"
  | "consistency"
  | "opportunity"
  | "profile_brand"
  | "data_sufficiency";

export type DimensionScore =
  | {
      status: "scored";
      score: number;
      weight: number;
      contribution: number;
      reasonCodes: string[];
      evidenceEventIds: string[];
      drivers: Array<{ label: string; delta: number }>;
    }
  | {
      status: "insufficient_data";
      score: null;
      weight: number;
      contribution: null;
      reasonCodes: string[];
      evidenceEventIds: string[];
      drivers: [];
      missing: string[];
    };

export type SpineMomentumResult = {
  overall: {
    status: "scored" | "insufficient_data";
    score: number | null;
    explanation: string;
  };
  dimensions: Record<MomentumDimension, DimensionScore>;
  evidenceVersion: string;
  config: { weights: Record<MomentumDimension, number>; freshnessDays: number };
};

export const DEFAULT_MOMENTUM_WEIGHTS: Record<MomentumDimension, number> = {
  performance: 0.3,
  consistency: 0.2,
  opportunity: 0.25,
  profile_brand: 0.15,
  data_sufficiency: 0.1,
};

const VANTA_PERF: AppReportEventType[] = [
  "performance.assessment.completed",
  "performance.metric.recorded",
  "performance.personal_best",
  "performance.form_flagged",
  "performance.training_session.completed",
];

const NIL_OPP: AppReportEventType[] = [
  "recruiting.achievement.added",
  "recruiting.interest.updated",
  "nil.opportunity.updated",
  "nil.readiness.updated",
];

const NIL_PROFILE: AppReportEventType[] = [
  "athlete.profile.updated",
  "portfolio.asset.added",
  "brand.metric.updated",
];

function daysSince(date: Date, now: Date): number {
  return (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24);
}

function freshnessFactor(days: number, freshnessDays: number): number {
  if (days <= freshnessDays / 3) return 1;
  if (days <= freshnessDays) return 0.75;
  if (days <= freshnessDays * 2) return 0.4;
  return 0.15;
}

function clampScore(n: number): number {
  return Math.min(100, Math.max(0, Math.round(n)));
}

function qualityBoost(report: AppReportRow): number {
  const conf = report.confidence as { dataQuality?: string; score?: number };
  if (typeof conf.score === "number") return conf.score * 10;
  switch (conf.dataQuality) {
    case "high":
      return 8;
    case "medium":
      return 4;
    case "low":
      return 1;
    default:
      return 2;
  }
}

function metricNumber(report: AppReportRow, key: string): number | null {
  const payload = report.payload as {
    metrics?: Record<string, number | string | boolean>;
    measurements?: Array<{ name: string; normalizedValue?: number; value?: number }>;
  };
  const m = payload.metrics?.[key];
  if (typeof m === "number" && Number.isFinite(m)) return m;
  const measurement = payload.measurements?.find(
    (x) => x.name.toLowerCase() === key.toLowerCase(),
  );
  if (measurement?.normalizedValue != null) return measurement.normalizedValue;
  if (measurement?.value != null) return measurement.value;
  return null;
}

/**
 * Deterministic Momentum Score from spine reports.
 * Missing data → insufficient_data (never coerced to zero).
 */
export function computeSpineMomentum(
  reports: AppReportRow[],
  opts?: {
    now?: Date;
    weights?: Partial<Record<MomentumDimension, number>>;
    freshnessDays?: number;
  },
): SpineMomentumResult {
  const now = opts?.now ?? new Date();
  const freshnessDays = opts?.freshnessDays ?? 28;
  const weights = { ...DEFAULT_MOMENTUM_WEIGHTS, ...opts?.weights };
  const evidenceVersion = evidenceVersionFromReports(reports);

  const recent = reports.filter((r) => daysSince(r.occurredAt, now) <= freshnessDays * 2);
  const vanta = recent.filter((r) => r.sourceApp === "vanta");
  const nil = recent.filter((r) => r.sourceApp === "nil_roster");
  const perfReports = vanta.filter((r) =>
    (VANTA_PERF as readonly string[]).includes(r.eventType),
  );
  const sessionReports = vanta.filter(
    (r) => r.eventType === "performance.training_session.completed",
  );
  const oppReports = nil.filter((r) =>
    (NIL_OPP as readonly string[]).includes(r.eventType),
  );
  const profileReports = nil.filter((r) =>
    (NIL_PROFILE as readonly string[]).includes(r.eventType),
  );

  const dimensions = {} as Record<MomentumDimension, DimensionScore>;

  // Performance
  if (perfReports.length === 0) {
    dimensions.performance = {
      status: "insufficient_data",
      score: null,
      weight: weights.performance,
      contribution: null,
      reasonCodes: ["MISSING_VANTA_PERFORMANCE"],
      evidenceEventIds: [],
      drivers: [],
      missing: ["Vanta performance assessment or metric"],
    };
  } else {
    let raw = 40 + perfReports.length * 8;
    const drivers: Array<{ label: string; delta: number }> = [];
    for (const r of perfReports) {
      const overall = metricNumber(r, "overallScore") ?? metricNumber(r, "score");
      const fresh = freshnessFactor(daysSince(r.occurredAt, now), freshnessDays);
      if (overall != null) {
        const delta = overall * 0.35 * fresh;
        raw += delta;
        drivers.push({
          label: `${r.eventType} (+${Math.round(delta)})`,
          delta: Math.round(delta),
        });
      } else {
        const delta = (6 + qualityBoost(r)) * fresh;
        raw += delta;
        drivers.push({ label: r.eventType, delta: Math.round(delta) });
      }
      if (r.eventType === "performance.form_flagged") {
        raw -= 8;
        drivers.push({ label: "form flag", delta: -8 });
      }
      if (r.eventType === "performance.personal_best") {
        raw += 10;
        drivers.push({ label: "personal best", delta: 10 });
      }
    }
    const score = clampScore(raw);
    dimensions.performance = {
      status: "scored",
      score,
      weight: weights.performance,
      contribution: Math.round(score * weights.performance),
      reasonCodes: ["VANTA_EVIDENCE_PRESENT"],
      evidenceEventIds: perfReports.map((r) => r.eventId),
      drivers: drivers.slice(0, 6),
    };
  }

  // Consistency
  if (sessionReports.length < 2) {
    dimensions.consistency = {
      status: "insufficient_data",
      score: null,
      weight: weights.consistency,
      contribution: null,
      reasonCodes: ["NEED_TWO_TRAINING_SESSIONS"],
      evidenceEventIds: sessionReports.map((r) => r.eventId),
      drivers: [],
      missing: ["At least 2 Vanta training_session.completed events"],
    };
  } else {
    const spanDays = Math.max(
      1,
      daysSince(
        sessionReports[sessionReports.length - 1]!.occurredAt,
        sessionReports[0]!.occurredAt,
      ),
    );
    const cadence = sessionReports.length / (spanDays / 7);
    const score = clampScore(30 + cadence * 25 + sessionReports.length * 5);
    dimensions.consistency = {
      status: "scored",
      score,
      weight: weights.consistency,
      contribution: Math.round(score * weights.consistency),
      reasonCodes: ["TRAINING_CADENCE_OK"],
      evidenceEventIds: sessionReports.map((r) => r.eventId),
      drivers: [
        { label: `${sessionReports.length} sessions`, delta: sessionReports.length * 5 },
        { label: `~${cadence.toFixed(1)}/week`, delta: Math.round(cadence * 25) },
      ],
    };
  }

  // Opportunity / recruiting
  if (oppReports.length === 0) {
    dimensions.opportunity = {
      status: "insufficient_data",
      score: null,
      weight: weights.opportunity,
      contribution: null,
      reasonCodes: ["MISSING_NIL_OPPORTUNITY"],
      evidenceEventIds: [],
      drivers: [],
      missing: ["NIL Roster recruiting/NIL opportunity events"],
    };
  } else {
    let raw = 35 + oppReports.length * 10;
    const drivers: Array<{ label: string; delta: number }> = [];
    for (const r of oppReports) {
      const readiness =
        metricNumber(r, "readinessScore") ?? metricNumber(r, "interestLevel");
      const fresh = freshnessFactor(daysSince(r.occurredAt, now), freshnessDays);
      if (readiness != null) {
        const delta = readiness * 0.4 * fresh;
        raw += delta;
        drivers.push({ label: r.eventType, delta: Math.round(delta) });
      } else {
        const delta = 8 * fresh;
        raw += delta;
        drivers.push({ label: r.eventType, delta: Math.round(delta) });
      }
    }
    const score = clampScore(raw);
    dimensions.opportunity = {
      status: "scored",
      score,
      weight: weights.opportunity,
      contribution: Math.round(score * weights.opportunity),
      reasonCodes: ["NIL_OPPORTUNITY_EVIDENCE"],
      evidenceEventIds: oppReports.map((r) => r.eventId),
      drivers: drivers.slice(0, 6),
    };
  }

  // Profile / brand
  if (profileReports.length === 0) {
    dimensions.profile_brand = {
      status: "insufficient_data",
      score: null,
      weight: weights.profile_brand,
      contribution: null,
      reasonCodes: ["MISSING_NIL_PROFILE"],
      evidenceEventIds: [],
      drivers: [],
      missing: ["NIL Roster profile/portfolio/brand events"],
    };
  } else {
    let raw = 40 + profileReports.length * 12;
    for (const r of profileReports) {
      const followers = metricNumber(r, "followers");
      if (followers != null) raw += Math.min(20, followers / 500);
    }
    const score = clampScore(raw);
    dimensions.profile_brand = {
      status: "scored",
      score,
      weight: weights.profile_brand,
      contribution: Math.round(score * weights.profile_brand),
      reasonCodes: ["NIL_PROFILE_EVIDENCE"],
      evidenceEventIds: profileReports.map((r) => r.eventId),
      drivers: profileReports.slice(0, 4).map((r) => ({
        label: r.eventType,
        delta: 12,
      })),
    };
  }

  // Data sufficiency — scored from coverage, not invented performance.
  const sourcesPresent = new Set(recent.map((r) => r.sourceApp));
  const coverage =
    (sourcesPresent.has("vanta") ? 50 : 0) +
    (sourcesPresent.has("nil_roster") ? 50 : 0);
  if (recent.length === 0) {
    dimensions.data_sufficiency = {
      status: "insufficient_data",
      score: null,
      weight: weights.data_sufficiency,
      contribution: null,
      reasonCodes: ["NO_REPORTS"],
      evidenceEventIds: [],
      drivers: [],
      missing: ["Any linked Vanta or NIL Roster report"],
    };
  } else {
    const score = clampScore(
      coverage + Math.min(20, recent.length * 3) - (sourcesPresent.size < 2 ? 15 : 0),
    );
    dimensions.data_sufficiency = {
      status: "scored",
      score,
      weight: weights.data_sufficiency,
      contribution: Math.round(score * weights.data_sufficiency),
      reasonCodes:
        sourcesPresent.size >= 2
          ? ["BOTH_SOURCES_PRESENT"]
          : ["SINGLE_SOURCE_ONLY"],
      evidenceEventIds: recent.slice(0, 10).map((r) => r.eventId),
      drivers: [
        {
          label: `sources: ${[...sourcesPresent].join("+") || "none"}`,
          delta: coverage,
        },
      ],
    };
  }

  const scoredDims = (
    Object.entries(dimensions) as Array<[MomentumDimension, DimensionScore]>
  ).filter(([, d]) => d.status === "scored");

  // Require at least performance OR opportunity plus data_sufficiency to publish overall.
  const hasCore =
    dimensions.performance.status === "scored" ||
    dimensions.opportunity.status === "scored";

  if (!hasCore || scoredDims.length < 2) {
    return {
      overall: {
        status: "insufficient_data",
        score: null,
        explanation:
          "Not enough verified evidence to publish a Momentum Score. Missing dimensions are listed separately — they are not scored as zero.",
      },
      dimensions,
      evidenceVersion,
      config: { weights, freshnessDays },
    };
  }

  let weightSum = 0;
  let weighted = 0;
  for (const [, d] of scoredDims) {
    if (d.status !== "scored") continue;
    weightSum += d.weight;
    weighted += d.score * d.weight;
  }
  const overallScore = weightSum > 0 ? clampScore(weighted / weightSum) : null;

  return {
    overall: {
      status: overallScore == null ? "insufficient_data" : "scored",
      score: overallScore,
      explanation:
        "Weighted average of dimensions with sufficient evidence only. Insufficient dimensions are excluded, not zero-filled.",
    },
    dimensions,
    evidenceVersion,
    config: { weights, freshnessDays },
  };
}

export function evidenceVersionFromReports(reports: AppReportRow[]): string {
  if (reports.length === 0) return "empty";
  const parts = [...reports]
    .map((r) => `${r.eventId}:${r.reportedAt.toISOString()}`)
    .sort();
  // Short stable fingerprint
  let hash = 0;
  const joined = parts.join("|");
  for (let i = 0; i < joined.length; i++) {
    hash = (hash * 31 + joined.charCodeAt(i)) >>> 0;
  }
  return `ev_${reports.length}_${hash.toString(16)}`;
}
