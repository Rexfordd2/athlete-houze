import "server-only";

export * from "./types";
export * from "./age-gate";
export {
  recordConsentEvent,
  createDataSubjectRequest,
  scrubPrivacyNotes,
  listConsentRecordsForTests,
  listDataSubjectRequestsForTests,
  resetPrivacyStoreForTests,
} from "./store";
