import "server-only";

export {
  AuthenticationRequiredError,
  AuthRuntimeError,
  authenticatedCanaryPayload,
  getAuthenticatedIdentity,
  getOptionalAuthenticatedIdentity,
  requireAuthenticatedIdentity,
  resolveAuthenticatedIdentity,
  unauthorizedJsonResponse,
  type AuthenticatedIdentity,
  type IdentityResolution,
  type OptionalAuthenticatedIdentity,
  type UnauthenticatedIdentity,
} from "./identity";

export {
  AccountDisabledError,
  InternalUserProvisioningError,
  OwnershipAuthorizationError,
  assertNotDemoAthleteOwnership,
  getCurrentInternalUser,
  getOrCreateAuthenticatedUser,
  placeholderEmailForSubject,
  requireCurrentInternalUser,
} from "./internal-user";

export {
  canReadAthleteResource,
  canWriteAthleteResource,
  getAthleteRelationship,
  requireAthleteOwnerOrGuardian,
  requireAthleteReadAccess,
  requireAthleteWriteAccess,
  requireAuthenticatedOperator,
  requireSupportRole,
  type AthleteAccessContext,
  type RelationshipAccessReuse,
} from "./athlete-authorization";

export {
  CLAIM_TTL_MS,
  ClaimValidationError,
  claimAnonymousAthleteBoard,
  createAnonymousAthleteClaim,
  requireOwnedSessionAccess,
  resolveOwnedAthleteAccessForSession,
  resolveOwnedAthleteIdForSession,
} from "./anonymous-claims";

export {
  RECRUITING_BOARD_CLAIM_HEADER,
  readRecruitingBoardClaimHeader,
} from "./claim-header";

export { resolveAuthenticatedBoardOwner } from "./resolve-authenticated-board-owner";

export {
  findAuthenticatedOwnerUserId,
  findLatestSessionIdForAuthenticatedOwner,
  findLatestSessionIdForAthlete,
  resolveSignedInUserId,
} from "./authenticated-session-owner";

export { authorizeRecruitingBoardSession } from "./authorize-board-session";

export {
  createDrizzleOwnershipStore,
  getOwnershipStore,
  useOwnershipStoreForTests,
} from "./ownership-store";

export {
  createMemoryOwnershipStore,
  generateClaimToken,
  hashClaimToken,
  redactOwnershipAuditMetadata,
} from "./ownership-memory-store";

export {
  GUARDIAN_FORBIDDEN_WRITE_RESOURCES,
  RELATIONSHIP_PERMISSION_CEILINGS,
  SUPPORT_FORBIDDEN_READ_RESOURCES,
  defaultScopeForRelationship,
  intersectScopes,
} from "./permission-scopes";

export {
  persistCanonicalAthleteSetup,
  createOwnedAthleteProfile,
  isSetupAuthError,
  type CreateOwnedAthleteProfileInput,
  type CreateOwnedAthleteProfileResult,
} from "./create-owned-athlete";

export {
  resolveActiveAthleteContext,
  toPublicAthleteContext,
  AthleteGatewayError,
  type ActiveAthleteContext,
  type AthleteContextStatus,
} from "./active-athlete-context";

export {
  DEFAULT_POST_AUTH_PATH,
  buildAuthEntryHref,
  readRedirectSearchParam,
  resolvePostAuthRedirect,
  sanitizeReturnPath,
} from "./safe-redirect";
