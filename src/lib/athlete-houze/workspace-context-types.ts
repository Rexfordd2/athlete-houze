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
  /**
   * Tool ids from the single registry this viewer may actually open, or null
   * when the projection could not be resolved at all.
   *
   * Null and empty are different answers. Empty means "authorization was
   * established and this viewer may open nothing"; null means "we could not
   * establish it", which happens when the gateway is unavailable or the
   * request is not signed in. Null falls back to the unprojected registry so a
   * transient gateway failure does not silently erase a signed-in athlete's
   * whole menu — the page guards, not the chrome, are what fail closed.
   */
  allowedToolIds: string[] | null;
  activeAthleteId: string | null;
  activeAthleteName: string | null;
  /** Stored primary sport. Null when the shell could not resolve an athlete. */
  primarySport: string | null;
  viewerRoleLabel: string | null;
  /** Populated only when the viewer is linked to more than one athlete. */
  athletes: WorkspaceAthleteOption[];
}
