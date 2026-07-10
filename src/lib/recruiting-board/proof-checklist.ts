import type { MissingProofItem } from "./types";

export type ProofChecklistPriority = "High" | "Medium" | "Low";

export interface ProofChecklistItem {
  id: string;
  whatIsMissing: string;
  whyItMatters: string;
  howToFix: string;
  priority: ProofChecklistPriority;
  sourceProofItem: string;
}

interface ProofTemplate {
  match: (proofItem: string) => boolean;
  whatIsMissing: string;
  whyItMatters: string;
  howToFix: string;
  defaultPriority: ProofChecklistPriority;
}

const PROOF_TEMPLATES: ProofTemplate[] = [
  {
    match: (item) => /film/i.test(item),
    whatIsMissing: "Public film link",
    whyItMatters: "Coaches need quick proof before they spend time.",
    howToFix:
      "Add a public Hudl, YouTube highlight, or team film link on your setup page.",
    defaultPriority: "High",
  },
  {
    match: (item) => /profile|resume/i.test(item),
    whatIsMissing: "Public athlete profile",
    whyItMatters: "A profile gives coaches quick context.",
    howToFix:
      "Add MaxPreps, SportsRecruits, NCSA, a personal recruiting page, or team bio link on your setup page.",
    defaultPriority: "Medium",
  },
  {
    match: (item) => /gpa|academic/i.test(item),
    whatIsMissing: "GPA (optional)",
    whyItMatters: "Academic fit can affect school options.",
    howToFix:
      "Add GPA on your setup page only if you are comfortable sharing it. We never ask for transcripts or school records.",
    defaultPriority: "Low",
  },
  {
    match: (item) => /position/i.test(item),
    whatIsMissing: "Primary position",
    whyItMatters: "Position helps route you to the right coaches.",
    howToFix: "Add your primary position on the setup page so targets match your role.",
    defaultPriority: "High",
  },
  {
    match: (item) => /grad/i.test(item),
    whatIsMissing: "Graduation year",
    whyItMatters: "Grad year helps schools filter level-appropriate recruits.",
    howToFix: "Add your graduation year on the setup page.",
    defaultPriority: "Medium",
  },
];

const PRIVATE_DATA_PATTERN =
  /transcript|parent|guardian|phone|address|private email|school record|social security|ssn/i;

const PRIORITY_SORT_ORDER: Record<ProofChecklistPriority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

export function mapProofPriority(priority: string): ProofChecklistPriority {
  const normalized = priority.trim().toLowerCase();
  if (normalized === "high") return "High";
  if (normalized === "low") return "Low";
  return "Medium";
}

function findProofTemplate(proofItem: string): ProofTemplate | undefined {
  return PROOF_TEMPLATES.find((template) => template.match(proofItem));
}

function friendlyFallbackTitle(proofItem: string): string {
  const trimmed = proofItem.trim();
  if (!trimmed) return "Recruiting info to add";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function genericWhyItMatters(): string {
  return "This helps coaches understand your fit faster.";
}

function genericHowToFix(): string {
  return "Update your public recruiting info on the setup page. Share only links you are comfortable making public.";
}

export function isUnsafeProofGuidance(text: string): boolean {
  return PRIVATE_DATA_PATTERN.test(text);
}

export function toProofChecklistItem(
  item: MissingProofItem,
  index: number,
): ProofChecklistItem | null {
  const proofItem = item.proofItem.trim();
  if (!proofItem) return null;

  const template = findProofTemplate(proofItem);
  const csvPriority = item.priority.trim() ? mapProofPriority(item.priority) : null;
  const priority = csvPriority ?? template?.defaultPriority ?? "Medium";

  const whyItMatters = template?.whyItMatters ?? genericWhyItMatters();
  const howToFix = template?.howToFix ?? genericHowToFix();

  if (isUnsafeProofGuidance(`${proofItem} ${item.notes}`)) {
    return null;
  }

  return {
    id: `${item.athleteId || "athlete"}-${proofItem}-${index}`,
    whatIsMissing: template?.whatIsMissing ?? friendlyFallbackTitle(proofItem),
    whyItMatters,
    howToFix,
    priority,
    sourceProofItem: proofItem,
  };
}

export function buildProofChecklist(items: MissingProofItem[]): ProofChecklistItem[] {
  const seen = new Set<string>();
  const checklist: ProofChecklistItem[] = [];

  for (const [index, item] of items.entries()) {
    const entry = toProofChecklistItem(item, index);
    if (!entry) continue;

    const dedupeKey = entry.sourceProofItem.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    checklist.push(entry);
  }

  checklist.sort((a, b) => {
    const priorityDelta = PRIORITY_SORT_ORDER[a.priority] - PRIORITY_SORT_ORDER[b.priority];
    if (priorityDelta !== 0) return priorityDelta;
    return a.whatIsMissing.localeCompare(b.whatIsMissing);
  });

  return checklist;
}
