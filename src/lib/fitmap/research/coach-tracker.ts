import { normalizeToken } from "../engine/factor";
import type { FitMapResearchStore } from "./store.types";
import type {
  FitMapKnownStaffRow,
  FitMapStaffChangeEventRecord,
  FitMapStaffChangeKind,
  FitMapVerificationQueueRecord,
} from "./types";

export const PROGRAM_INFO_CHANGED_ALERT = "Program information may have changed";

export interface IncomingStaffRow {
  personIdentity: string;
  role: string;
  positionGroup?: string | null;
  isActive: boolean;
  sourceId?: string | null;
  effectiveOn?: string | null;
}

export interface DetectedStaffChange {
  changeKind: FitMapStaffChangeKind;
  personIdentity: string;
  role: string;
  positionGroup?: string | null;
  sourceId?: string | null;
  effectiveOn?: string | null;
}

function staffKey(identity: string): string {
  return normalizeToken(identity);
}

function isCoordinatorRole(role: string): boolean {
  const token = normalizeToken(role);
  return token.includes("coordinator") || token === "oc" || token === "dc";
}

function isPositionCoachRole(role: string): boolean {
  const token = normalizeToken(role);
  return token.includes("coach") && !token.includes("head") && !isCoordinatorRole(role);
}

function classifyRoleChange(previousRole: string, nextRole: string): FitMapStaffChangeKind {
  if (isCoordinatorRole(previousRole) || isCoordinatorRole(nextRole)) {
    return "coordinator_changed";
  }
  if (isPositionCoachRole(previousRole) || isPositionCoachRole(nextRole)) {
    return "position_coach_changed";
  }
  return "role_changed";
}

export function detectStaffChanges(input: {
  known: FitMapKnownStaffRow[];
  incoming: IncomingStaffRow[];
  treatAsSnapshot?: boolean;
}): DetectedStaffChange[] {
  const knownByPerson = new Map<string, FitMapKnownStaffRow>();
  for (const row of input.known) {
    knownByPerson.set(staffKey(row.personIdentity), row);
  }
  const incomingByPerson = new Map<string, IncomingStaffRow>();
  for (const row of input.incoming) {
    incomingByPerson.set(staffKey(row.personIdentity), row);
  }

  const changes: DetectedStaffChange[] = [];
  for (const incoming of incomingByPerson.values()) {
    const known = knownByPerson.get(staffKey(incoming.personIdentity));
    if (!known) {
      if (incoming.isActive) {
        changes.push({
          changeKind: "hired",
          personIdentity: incoming.personIdentity,
          role: incoming.role,
          positionGroup: incoming.positionGroup,
          sourceId: incoming.sourceId,
          effectiveOn: incoming.effectiveOn,
        });
      }
      continue;
    }
    if (known.isActive && incoming.isActive === false) {
      changes.push({
        changeKind: "departed",
        personIdentity: incoming.personIdentity,
        role: incoming.role || known.role,
        positionGroup: incoming.positionGroup ?? known.positionGroup,
        sourceId: incoming.sourceId,
        effectiveOn: incoming.effectiveOn,
      });
      continue;
    }
    if (
      known.isActive &&
      incoming.isActive &&
      normalizeToken(known.role) !== normalizeToken(incoming.role)
    ) {
      changes.push({
        changeKind: classifyRoleChange(known.role, incoming.role),
        personIdentity: incoming.personIdentity,
        role: incoming.role,
        positionGroup: incoming.positionGroup ?? known.positionGroup,
        sourceId: incoming.sourceId,
        effectiveOn: incoming.effectiveOn,
      });
    }
  }

  if (input.treatAsSnapshot) {
    for (const known of input.known) {
      if (!known.isActive) continue;
      if (!incomingByPerson.has(staffKey(known.personIdentity))) {
        changes.push({
          changeKind: "departed",
          personIdentity: known.personIdentity,
          role: known.role,
          positionGroup: known.positionGroup,
          effectiveOn: known.endedOn ?? null,
        });
      }
    }
  }

  return changes;
}

export interface CoachTrackerView {
  currentStaff: FitMapKnownStaffRow[];
  historicalStaff: FitMapKnownStaffRow[];
  changeEvents: FitMapStaffChangeEventRecord[];
  alerts: string[];
  verificationQueue: FitMapVerificationQueueRecord[];
}

export async function buildCoachTracker(
  store: FitMapResearchStore,
  programProfileId: string,
): Promise<CoachTrackerView> {
  const [staff, changeEvents, queue] = await Promise.all([
    store.listKnownStaff(programProfileId),
    store.listStaffChanges(programProfileId),
    store.listQueue("open"),
  ]);
  const programQueue = queue.filter(
    (row) =>
      row.programProfileId === programProfileId &&
      (row.queueKind === "staff_change" || row.queueKind === "source_stale"),
  );
  const alerts = [
    ...new Set([
      ...changeEvents
        .filter((row) => row.reviewStatus === "pending")
        .map((row) => row.alertMessage || PROGRAM_INFO_CHANGED_ALERT),
      ...programQueue
        .filter((row) => row.queueKind === "staff_change")
        .map(() => PROGRAM_INFO_CHANGED_ALERT),
    ]),
  ];
  return {
    currentStaff: staff.filter((row) => row.isActive),
    historicalStaff: staff.filter((row) => !row.isActive),
    changeEvents,
    alerts,
    verificationQueue: programQueue,
  };
}
