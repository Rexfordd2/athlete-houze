export const GRAPH_SAVE_UNREACHABLE_MESSAGE =
  "Could not reach Athlete Houze, so nothing was saved. Check your connection and try again.";

type SaveFailure = { success: false; error: string };

/**
 * A server action that cannot be reached rejects instead of returning a result.
 * Inside a transition that rejection would replace the page with the error
 * boundary and discard what the athlete typed, so it becomes a retryable error.
 */
export async function requestGraphSave<T extends { success: boolean }>(
  save: () => Promise<T>,
): Promise<T | SaveFailure> {
  try {
    return await save();
  } catch {
    return { success: false, error: GRAPH_SAVE_UNREACHABLE_MESSAGE };
  }
}
