export const FAMILY_NOTE_VISIBILITY = [
  "shared",
  "athlete_private",
  "guardian_private",
] as const;

export type FamilyNoteVisibility = (typeof FAMILY_NOTE_VISIBILITY)[number];

export const FAMILY_QUESTION_GROUPS = [
  "head_coach",
  "position_coach",
  "current_athletes",
  "academic_support",
  "financial_aid",
] as const;

export type FamilyQuestionGroup = (typeof FAMILY_QUESTION_GROUPS)[number];

export const FAMILY_QUESTION_TEMPLATES: Record<FamilyQuestionGroup, string[]> = {
  head_coach: [
    "How do you describe the program’s culture to families?",
    "What has changed on staff in the last two seasons?",
    "What should we verify on an official visit that is not on the website?",
  ],
  position_coach: [
    "How is my position used in this scheme?",
    "What film or measurables do you still need from me?",
    "Who else is in this recruiting class at my position?",
  ],
  current_athletes: [
    "What surprised you after you arrived?",
    "How do athletes get academic help during the season?",
    "What should a visiting family ask that you wish you had asked?",
  ],
  academic_support: [
    "Which majors are realistic with this sport calendar?",
    "What tutoring or study-hall expectations apply to first-year athletes?",
    "Who is the official academic contact for this team?",
  ],
  financial_aid: [
    "What official cost pages should our family read first?",
    "Which aid forms are required, and when?",
    "What is still unknown until an offer or aid letter exists?",
  ],
};

export const DEFAULT_VISIT_CHECKLIST = [
  { id: "official_page", label: "Open the official athletics page", done: false },
  { id: "staff_directory", label: "Review the current staff directory", done: false },
  { id: "campus_walk", label: "Plan a campus walk for lifestyle dealbreakers", done: false },
  { id: "academic_meeting", label: "Schedule academic-support questions", done: false },
  { id: "aid_worksheet", label: "Prepare a family cost worksheet", done: false },
  { id: "travel_plan", label: "Estimate travel time and lodging", done: false },
] as const;

export interface FamilyVisitItem {
  id: string;
  label: string;
  done: boolean;
}

export interface FamilyJournalEntry {
  id: string;
  at: string;
  body: string;
  visibility: FamilyNoteVisibility;
}

export interface FamilyDecisionWorkspace {
  sessionId: string;
  targetId: string;
  athletePriorities: string;
  parentPriorities: string;
  sharedNotes: string;
  athletePrivateNotes: string;
  guardianPrivateNotes: string;
  visitChecklist: FamilyVisitItem[];
  questions: Record<FamilyQuestionGroup, string>;
  unresolvedConcerns: string;
  journal: FamilyJournalEntry[];
  summaryCreatedAt: string | null;
  updatedAt: string;
}

export type FamilyActor = "athlete" | "guardian" | "admin";

export function emptyFamilyWorkspace(
  sessionId: string,
  targetId: string,
  now = new Date(),
): FamilyDecisionWorkspace {
  return {
    sessionId,
    targetId,
    athletePriorities: "",
    parentPriorities: "",
    sharedNotes: "",
    athletePrivateNotes: "",
    guardianPrivateNotes: "",
    visitChecklist: DEFAULT_VISIT_CHECKLIST.map((item) => ({ ...item })),
    questions: {
      head_coach: "",
      position_coach: "",
      current_athletes: "",
      academic_support: "",
      financial_aid: "",
    },
    unresolvedConcerns: "",
    journal: [],
    summaryCreatedAt: null,
    updatedAt: now.toISOString(),
  };
}

export function redactFamilyWorkspaceForActor(
  workspace: FamilyDecisionWorkspace,
  actor: FamilyActor,
): FamilyDecisionWorkspace {
  return {
    ...workspace,
    athletePrivateNotes:
      actor === "athlete" || actor === "admin" ? workspace.athletePrivateNotes : "",
    guardianPrivateNotes:
      actor === "guardian" || actor === "admin" ? workspace.guardianPrivateNotes : "",
    journal: workspace.journal.filter((entry) => {
      if (entry.visibility === "shared") return true;
      if (entry.visibility === "athlete_private") {
        return actor === "athlete" || actor === "admin";
      }
      return actor === "guardian" || actor === "admin";
    }),
  };
}

export function applyFamilyWorkspacePatch(
  current: FamilyDecisionWorkspace,
  patch: Partial<FamilyDecisionWorkspace>,
  actor: FamilyActor,
  now = new Date(),
): FamilyDecisionWorkspace {
  const next = { ...current, updatedAt: now.toISOString() };
  if (patch.athletePriorities !== undefined && actor !== "guardian") {
    next.athletePriorities = patch.athletePriorities;
  }
  if (patch.parentPriorities !== undefined && actor !== "athlete") {
    next.parentPriorities = patch.parentPriorities;
  }
  if (actor === "athlete") {
    next.parentPriorities = current.parentPriorities;
  }
  if (actor === "guardian") {
    next.athletePriorities = current.athletePriorities;
  }
  if (patch.sharedNotes !== undefined) next.sharedNotes = patch.sharedNotes;
  if (patch.unresolvedConcerns !== undefined) {
    next.unresolvedConcerns = patch.unresolvedConcerns;
  }
  if (patch.visitChecklist !== undefined) next.visitChecklist = patch.visitChecklist;
  if (patch.questions !== undefined) {
    next.questions = { ...current.questions, ...patch.questions };
  }
  if (patch.journal !== undefined) next.journal = patch.journal;
  if (patch.summaryCreatedAt !== undefined) next.summaryCreatedAt = patch.summaryCreatedAt;

  if (actor === "athlete" || actor === "admin") {
    if (patch.athletePrivateNotes !== undefined) {
      next.athletePrivateNotes = patch.athletePrivateNotes;
    }
  }
  if (actor === "guardian" || actor === "admin") {
    if (patch.guardianPrivateNotes !== undefined) {
      next.guardianPrivateNotes = patch.guardianPrivateNotes;
    }
  }
  if (actor === "athlete") next.guardianPrivateNotes = current.guardianPrivateNotes;
  if (actor === "guardian") next.athletePrivateNotes = current.athletePrivateNotes;
  return next;
}

export function visitChecklistComplete(workspace: FamilyDecisionWorkspace): boolean {
  return workspace.visitChecklist.length > 0 && workspace.visitChecklist.every((item) => item.done);
}

export function buildFamilySummaryText(input: {
  organizationName: string;
  workspace: FamilyDecisionWorkspace;
  actor: FamilyActor;
}): string {
  const visible = redactFamilyWorkspaceForActor(input.workspace, input.actor);
  const lines = [
    `Family summary — ${input.organizationName}`,
    "Planning aid only. This does not predict offers, scholarships, or admissions.",
    "",
    `Athlete priorities: ${visible.athletePriorities || "Not recorded"}`,
    `Parent / guardian priorities: ${visible.parentPriorities || "Not recorded"}`,
    `Shared notes: ${visible.sharedNotes || "None"}`,
    `Unresolved concerns: ${visible.unresolvedConcerns || "None"}`,
    `Visit checklist: ${visible.visitChecklist.filter((item) => item.done).length}/${visible.visitChecklist.length} complete`,
    "",
    "Questions still to ask:",
    ...FAMILY_QUESTION_GROUPS.map(
      (group) => `- ${group.replaceAll("_", " ")}: ${visible.questions[group] || FAMILY_QUESTION_TEMPLATES[group][0]}`,
    ),
  ];
  return lines.join("\n");
}
