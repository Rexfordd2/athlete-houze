export type AppEnvironment =
  | "local"
  | "test"
  | "preview"
  | "preview_readonly"
  | "demo_readonly"
  | "demo_writable"
  | "production";

export interface SafeRuntimeConfig {
  appEnv: AppEnvironment;
  nodeEnv: string;
  demoMode: boolean;
  demoMutationsEnabled: boolean;
  demoResetEnabled: boolean;
  dbConfigured: boolean;
  openaiConfigured: boolean;
  siteUrlConfigured: boolean;
  siteUrlLabel: string | null;
  vercelUrlConfigured: boolean;
  vercelUrlLabel: string | null;
}

export interface DeploymentReadiness {
  environmentMode: AppEnvironment;
  dbConfigured: boolean;
  demoMode: boolean;
  demoMutationsEnabled: boolean;
  demoResetEnabled: boolean;
  siteUrlConfigured: boolean;
  externalQaConfigured: boolean;
  safeDemoMode: boolean;
  safePublicHealthEnabled: boolean;
  warnings: string[];
  blockers: string[];
  nextActions: string[];
}

export interface DeploymentSmokeCheck {
  key: string;
  label: string;
  status: "pass" | "fail" | "skip" | "warn";
  detail?: string;
  durationMs?: number;
}

export interface DeploymentSmokeResult {
  checks: DeploymentSmokeCheck[];
  passed: number;
  failed: number;
  warnings: number;
  skipped: number;
  blockers: string[];
  warningsList: string[];
}

export interface PublicHealthPayload {
  ok: boolean;
  appEnv: AppEnvironment;
  demoMode: boolean;
  dbConfigured: boolean;
  dbReachable: boolean;
  buildInfo: {
    nodeEnv: string;
    vercelEnv: string | null;
  } | null;
  timestamp: string;
  warningsCount: number;
  blockersCount: number;
}

export interface RedactedRuntimeConfig extends SafeRuntimeConfig {
  validatedAt: string;
}
