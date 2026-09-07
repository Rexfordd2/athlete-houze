/**
 * Shape of the authorized shell projection.
 *
 * Kept apart from `workspace-context.ts` because that module is `server-only`
 * and these types are consumed by client components in the chrome. Only ids
 * and display strings appear here: relationship rows, permission bundles, and
 * athlete records never cross into the client.
 */

export interface WorkspaceAthleteOption {
  athleteId: string;
  displayName: string;
  relationshipLabel: string;
  isActive: boolean;
}

export interface WorkspaceContext {
  /** Tool ids from the single registry this viewer may actually open. */
  allowedToolIds: string[];
  activeAthleteId: string | null;
  activeAthleteName: string | null;
  viewerRoleLabel: string | null;
  /** Populated only when the viewer is linked to more than one athlete. */
  athletes: WorkspaceAthleteOption[];
}
