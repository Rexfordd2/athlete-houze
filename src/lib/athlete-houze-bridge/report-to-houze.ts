/**
 * In-repo Vanta → Athlete Houze bridge helper.
 * Prefer copying `integrations/vanta-reporter/report-to-houze.ts` into the
 * external Vanta service. This module exists so Houze docs and tests share one
 * server-only import path. Never import from client components.
 */

export {
  loadReporterConfigFromEnv,
  reportVantaEventToAthleteHouze,
  sendAppReport,
  type DeliveryResult,
  type ReporterConfig,
  type VantaReportInput,
} from "../../../integrations/vanta-reporter/report-to-houze";
