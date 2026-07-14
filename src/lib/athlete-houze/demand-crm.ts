import type { CrmMetric, CrmSegment } from "./types";
import { NOT_YET_PROVEN_LABEL } from "./safety";

export const CRM_SEGMENTS: CrmSegment[] = [
  { id: "athletes", label: "Athletes", description: "Founding athletes and pilot participants" },
  { id: "parents", label: "Parents / guardians", description: "Family decision-makers" },
  { id: "hs-coaches", label: "High school coaches", description: "School coaching staff" },
  { id: "club-operators", label: "Club / team operators", description: "Travel and club program leaders" },
  { id: "trainers", label: "Athletic trainers", description: "AT staff at schools and clubs" },
  { id: "pt", label: "Physical therapists", description: "Sports medicine and PT partners" },
  { id: "recovery", label: "Recovery / wellness providers", description: "Massage, recovery, wellness" },
  { id: "nutrition", label: "Nutritionists", description: "Sports nutrition consultants" },
  { id: "sponsors", label: "Sponsors", description: "Brands evaluating athlete partnerships" },
  { id: "endorsers", label: "Endorsers", description: "Public figures and endorsers" },
  { id: "donors", label: "Donors", description: "Alumni and community donors" },
  { id: "schools", label: "Schools", description: "Athletic departments and AD offices" },
  { id: "orgs", label: "Sports organizations", description: "Leagues, federations, event operators" },
  { id: "nil-operators", label: "NIL operators", description: "Collectives and NIL management" },
];

export const CRM_METRICS: CrmMetric[] = [
  { id: "waitlist", label: "Waitlist signups", value: NOT_YET_PROVEN_LABEL, status: "not-yet-proven" },
  { id: "partners", label: "Partner interest logged", value: NOT_YET_PROVEN_LABEL, status: "not-yet-proven" },
  { id: "lois", label: "Letters of intent", value: NOT_YET_PROVEN_LABEL, status: "not-yet-proven" },
  { id: "pilots", label: "Pilot requests", value: NOT_YET_PROVEN_LABEL, status: "not-yet-proven" },
  { id: "interviews", label: "Discovery interviews", value: NOT_YET_PROVEN_LABEL, status: "not-yet-proven" },
  { id: "conversions", label: "Paid profile conversions", value: NOT_YET_PROVEN_LABEL, status: "not-yet-proven" },
  { id: "scans", label: "Event QR scans", value: NOT_YET_PROVEN_LABEL, status: "not-yet-proven" },
];

export const WAITLIST_EVENT_WORKFLOW = {
  title: "Waitlist QR / event workflow (concept)",
  steps: [
    "Athlete or parent scans event QR with published privacy notice",
    "Opt-in captured on contact sheet with stakeholder category",
    "Operator logs interest tags — no scraped data",
    "Proof metrics update only when manually evidenced",
  ],
  note: "Concept mock only — no live capture backend in this MVP shell.",
};
