/**
 * Production flag for authenticated athlete workflow.
 * Stay false until live QA with isolated accounts passes.
 */
export function authenticatedWorkflowReadyFromEnvironment(
  raw = process.env.AUTHENTICATED_WORKFLOW_READY,
): boolean {
  return raw?.trim().toLowerCase() === "true";
}
