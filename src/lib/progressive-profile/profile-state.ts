import {
  REPROMPT_DAYS,
  requestIdentity,
  templateForTrigger,
} from "./catalog";
import { whoCanSeeCopy } from "./visibility-copy";
import type {
  DismissalPolicy,
  ProgressiveProfileExtras,
  ProgressiveProfileState,
  StoredEnrichmentRequest,
  TriggerKey,
} from "./types";

export function createEmptyProfileState(profileKey: string, now: Date): ProgressiveProfileState {
  return {
    version: 1,
    profileKey,
    extras: {},
    requests: {},
    updatedAt: now.toISOString(),
  };
}

export function mergeExtras(
  state: ProgressiveProfileState,
  patch: ProgressiveProfileExtras,
  now: Date,
): ProgressiveProfileState {
  const touch =
    patch.lastProgressiveTouchAt !== undefined
      ? patch.lastProgressiveTouchAt
      : now.toISOString();
  return {
    ...state,
    extras: {
      ...state.extras,
      ...patch,
      draftAnswers: {
        ...(state.extras.draftAnswers ?? {}),
        ...(patch.draftAnswers ?? {}),
      },
      lastProgressiveTouchAt: touch,
    },
    updatedAt: now.toISOString(),
  };
}

export function saveDraftAnswer(
  state: ProgressiveProfileState,
  attributeKey: string,
  value: string | number | boolean | null,
  now: Date,
): ProgressiveProfileState {
  return mergeExtras(
    state,
    {
      draftAnswers: {
        ...(state.extras.draftAnswers ?? {}),
        [attributeKey]: value,
      },
    },
    now,
  );
}

function addDays(now: Date, days: number): string {
  return new Date(now.getTime() + days * 86400000).toISOString();
}

export function buildRequestFromTrigger(
  trigger: TriggerKey,
  now: Date,
  options?: {
    schoolId?: string | null;
    priorityOverride?: StoredEnrichmentRequest["priority"];
    requirementOverride?: StoredEnrichmentRequest["requirement"];
  },
): StoredEnrichmentRequest {
  const template = templateForTrigger(trigger);
  const id = requestIdentity(
    template.module,
    template.attributeKey,
    trigger,
    options?.schoolId,
  );
  const iso = now.toISOString();
  return {
    id,
    module: template.module,
    attributeKey: template.attributeKey,
    triggerKey: trigger,
    domain: template.domain,
    visibility: template.visibility,
    reason: template.why,
    why: template.why,
    improves: template.improves,
    whoCanSee: whoCanSeeCopy(template.visibility),
    estimatedMinutes: template.estimatedMinutes,
    requirement: options?.requirementOverride ?? template.requirement,
    dismissal: template.dismissal,
    reprompt: template.reprompt,
    priority: options?.priorityOverride ?? template.priority,
    status: "requested",
    createdAt: iso,
    updatedAt: iso,
    dueAt: null,
    dismissedAt: null,
    completedAt: null,
    skipUntil: null,
    schoolId: options?.schoolId ?? null,
  };
}

/** Idempotent enqueue — refresh metadata if already open. */
export function enqueueRequest(
  state: ProgressiveProfileState,
  request: StoredEnrichmentRequest,
  now: Date,
): ProgressiveProfileState {
  const existing = state.requests[request.id];
  if (
    existing &&
    (existing.status === "requested" || existing.status === "reminded")
  ) {
    // Idempotent no-op — do not bump updatedAt (avoids client persist loops).
    return state;
  }

  if (
    existing &&
    (existing.status === "completed" ||
      existing.status === "cancelled" ||
      existing.status === "skipped")
  ) {
    return state;
  }

  if (existing && existing.status === "dismissed") {
    const stillSuppressed = isRequestSuppressed(existing, now);
    if (stillSuppressed) {
      return state;
    }
    return {
      ...state,
      requests: {
        ...state.requests,
        [request.id]: {
          ...existing,
          ...request,
          id: existing.id,
          createdAt: existing.createdAt,
          status: "reminded",
          dueAt: null,
          updatedAt: now.toISOString(),
        },
      },
      updatedAt: now.toISOString(),
    };
  }

  return {
    ...state,
    requests: {
      ...state.requests,
      [request.id]: request,
    },
    updatedAt: now.toISOString(),
  };
}

export function isRequestSuppressed(
  request: StoredEnrichmentRequest,
  now: Date,
): boolean {
  if (request.status === "completed" || request.status === "cancelled") {
    return true;
  }
  if (request.status === "skipped") {
    if (request.skipUntil) {
      return Date.parse(request.skipUntil) > now.getTime();
    }
    return true;
  }
  if (request.status === "dismissed") {
    if (request.reprompt === "before_share" || request.reprompt === "on_barrier_open") {
      return false;
    }
    if (request.reprompt === "on_trigger") {
      return true;
    }
    if (request.dueAt && Date.parse(request.dueAt) > now.getTime()) {
      return true;
    }
    if (request.skipUntil && Date.parse(request.skipUntil) > now.getTime()) {
      return true;
    }
  }
  return false;
}

export function reviveDismissedIfDue(
  request: StoredEnrichmentRequest,
  now: Date,
): StoredEnrichmentRequest {
  if (request.status !== "dismissed") return request;
  if (request.reprompt === "on_trigger" || request.reprompt === "before_share") {
    return request;
  }
  if (request.dueAt && Date.parse(request.dueAt) <= now.getTime()) {
    return {
      ...request,
      status: "reminded",
      updatedAt: now.toISOString(),
      dueAt: null,
    };
  }
  return request;
}

export function dismissRequest(
  state: ProgressiveProfileState,
  requestId: string,
  now: Date,
  policy?: DismissalPolicy,
): ProgressiveProfileState {
  const existing = state.requests[requestId];
  if (!existing) return state;

  const dismissal = policy ?? existing.dismissal;
  let status: StoredEnrichmentRequest["status"] = "dismissed";
  let dueAt: string | null = null;
  let skipUntil: string | null = null;

  if (dismissal === "never_ask_attribute") {
    status = "cancelled";
  } else if (dismissal === "season_skip") {
    status = "skipped";
    const endOfSeason = new Date(Date.UTC(now.getUTCFullYear() + 1, 5, 30));
    skipUntil = endOfSeason.toISOString();
  } else if (dismissal === "soft_dismiss") {
    const days =
      existing.reprompt in REPROMPT_DAYS
        ? REPROMPT_DAYS[existing.reprompt as keyof typeof REPROMPT_DAYS]
        : 7;
    dueAt = addDays(now, days);
  }

  const nextExtras = { ...state.extras };
  if (existing.attributeKey === "gpa_band" && dismissal === "season_skip") {
    nextExtras.gpaSeasonSkipped = true;
  }

  return {
    ...state,
    extras: {
      ...nextExtras,
      lastProgressiveTouchAt: now.toISOString(),
    },
    requests: {
      ...state.requests,
      [requestId]: {
        ...existing,
        status,
        dismissal,
        dismissedAt: now.toISOString(),
        dueAt,
        skipUntil,
        updatedAt: now.toISOString(),
      },
    },
    updatedAt: now.toISOString(),
  };
}

export function completeRequest(
  state: ProgressiveProfileState,
  requestId: string,
  extrasPatch: ProgressiveProfileExtras,
  now: Date,
): ProgressiveProfileState {
  const existing = state.requests[requestId];
  if (!existing) {
    return mergeExtras(state, extrasPatch, now);
  }

  const withExtras = mergeExtras(state, extrasPatch, now);
  return {
    ...withExtras,
    requests: {
      ...withExtras.requests,
      [requestId]: {
        ...existing,
        status: "completed",
        completedAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    },
    updatedAt: now.toISOString(),
  };
}

export function acknowledgeGuardianPath(
  state: ProgressiveProfileState,
  now: Date,
): ProgressiveProfileState {
  return mergeExtras(state, { guardianPathAcknowledged: true }, now);
}

export function parseProfileState(raw: unknown): ProgressiveProfileState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<ProgressiveProfileState>;
  if (obj.version !== 1 || typeof obj.profileKey !== "string") return null;
  if (!obj.extras || typeof obj.extras !== "object") return null;
  if (!obj.requests || typeof obj.requests !== "object") return null;
  return {
    version: 1,
    profileKey: obj.profileKey,
    extras: obj.extras,
    requests: obj.requests as ProgressiveProfileState["requests"],
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : new Date().toISOString(),
  };
}
