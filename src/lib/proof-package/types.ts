export type ProofSafetyStatus = "pass" | "fail" | "warn";

export interface PublicProofSafetyCheckResult {
  status: ProofSafetyStatus;
  blockers: string[];
  warnings: string[];
  checkedAt: string;
}

export interface ExternalRouteCheckResult {
  path: string;
  status: number | null;
  passed: boolean;
  blockers: string[];
  warnings: string[];
}

export interface ExternalDemoQaSummary {
  siteUrl: string;
  routes: ExternalRouteCheckResult[];
  blockers: string[];
  warnings: string[];
  passed: boolean;
  checkedAt: string;
}
