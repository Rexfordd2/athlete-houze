import "server-only";

export * from "./types";
export * from "./age-gate";
export * from "./legal-documents";
export {
  recordConsentEvent,
  createDataSubjectRequest,
  scrubPrivacyNotes,
  findLatestConsentForSession,
  listConsentRecordsForTests,
  listDataSubjectRequestsForTests,
  resetPrivacyStoreForTests,
} from "./store";
