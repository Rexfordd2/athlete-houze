export * from "./types";
export { getDemoRouteMap, getAudiencePitch, resolveShareRoutePath, DEMO_ROUTE_MAP } from "./demo-route-map";
export { createDemoSession } from "./create-demo-session";
export { seedDemoWalkthrough } from "./seed-demo-walkthrough";
export {
  computeDemoReadinessScore,
  buildReadinessSummary,
} from "./compute-demo-readiness";
export { getDemoDashboard, getDemoReadinessSummary } from "./get-demo-dashboard";
export { runDemoReadinessChecks } from "./run-demo-readiness-checks";
export { resetDemoData } from "./reset-demo-data";
export { recordDemoFeedback } from "./record-demo-feedback";
export { sanitizeDemoFeedbackNote, containsUnsanitizedFeedbackPii } from "./sanitize-demo-feedback";
export { prepareDemo } from "./prepare-demo";
export { getDemoScript, validateDemoScriptsHaveNoGuarantees } from "./get-demo-script";
export {
  STATIC_WALKTHROUGH_ROUTES,
  WALKTHROUGH_AUDIENCES,
  SAFETY_REMINDERS,
  FEEDBACK_QUESTIONS,
  NEXT_STEP_CHECKLIST,
  COMMON_OBJECTIONS,
  CLOSING_QUESTIONS,
  getStaticWalkthroughRoutes,
  toWalkthroughSteps,
  getWalkthroughScript,
} from "./static-walkthrough-data";
export type { StaticWalkthroughRoute, WalkthroughFlow } from "./static-walkthrough-data";
