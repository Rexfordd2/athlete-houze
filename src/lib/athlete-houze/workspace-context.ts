import "server-only";

import { headers } from "next/headers";
import type { AthleteRelationshipType } from "@/db/schema";
import { getOwnershipStore } from "@/lib/auth";
import { canReadAthleteResource } from "@/lib/auth/athlete-authorization";
import { resolveActiveAthleteContext } from "@/lib/auth/active-athlete-context";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  WORKSPACE_PATH_HEADER,
  isBoardDocumentPathname,
} from "@/lib/navigation/workspace-path-header";
import { ATHLETE_TOOL_NAV, navResourceForItem, toolIdsForSport } from "./athlete-nav";
import type {
  WorkspaceAthleteOption,
  WorkspaceContext,
} from "./workspace-context-types";

/**
 * The minimal authorized projection the workspace shell needs.
 *
 * Navigation used to render one module-level registry to everyone, so a coach
 * saw nine destinations of which five ended at Access denied — the menu
 * advertised `journey` surfaces their ceiling deliberately withholds. The fix
 * is to decide visibility from the same authorization the page guards use,
 * not to widen anyone's scope so a menu item stops failing.
 *
 * Only ids and display strings cross into the client. Relationship rows,
 * permission bundles, and athlete records stay on the server.
 */

/** Bound on how many linked athletes the switcher will offer. */
const MAX_LINKED_ATHLETES = 12;

export type {
  WorkspaceAthleteOption,
  WorkspaceContext,
} from "./workspace-context-types";

const RELATIONSHIP_LABEL: Record<AthleteRelationshipType, string> = {
  athlete_self: "You",
  guardian: "Parent or guardian",
  coach: "Coach",
  trainer: "Trainer",
  authorized_operator: "Authorized operator",
};

export function relationshipLabel(type: AthleteRelationshipType): string {
  return RELATIONSHIP_LABEL[type] ?? "Linked";
}

/**
 * Registry entries every signed-in viewer may open.
 *
 * Home is included deliberately: a viewer whose ceiling excludes `journey`
 * cannot open the athlete Home, so their landing destination becomes the first
 * tool they *can* open. See `workspaceLandingPath`.
 */
export function allowedToolIdsFor(
  relationshipType: AthleteRelationshipType | null,
  canRead: (resource: string) => boolean,
): string[] {
  return ATHLETE_TOOL_NAV.filter((item) => {
    const resource = navResourceForItem(item);
    // No athlete resource required — public within the signed-in workspace.
    if (resource === null) return true;
    if (!relationshipType) return false;
    return canRead(resource);
  }).map((item) => item.id);
}

/**
 * Where to send a viewer who cannot open Home.
 *
 * A coach landing on Access denied is the defect; sending them to the first
 * destination their role can actually use is the repair.
 */
export function workspaceLandingPath(allowedToolIds: readonly string[]): string {
  const first = ATHLETE_TOOL_NAV.find(
    (item) => allowedToolIds.includes(item.id) && item.id !== "home",
  );
  return first?.fallbackHref ?? first?.href ?? "/dashboard/highlights";
}

/**
 * The answer when authorization could not be established at all.
 *
 * `allowedToolIds` is null, not empty. Empty is a real answer meaning "this
 * viewer may open nothing"; null means the question went unanswered, which is
 * what a signed-out request or an unavailable gateway produces. Sending empty
 * for the latter erased the whole menu on a transient failure, so the drawer
 * falls back to the unprojected registry instead — the page guards, not the
 * chrome, are what fail closed.
 */
function unresolvedContext(): WorkspaceContext {
  return {
    allowedToolIds: null,
    activeAthleteId: null,
    activeAthleteName: null,
    primarySport: null,
    viewerRoleLabel: null,
    athletes: [],
  };
}

/**
 * Resolve the shell projection for the current request.
 *
 * Returns an unresolved projection rather than throwing: the shell must still
 * render when the gateway is unavailable, and a page guard — not the chrome —
 * is what turns an authorization problem into a redirect.
 */
export async function resolveWorkspaceContext(): Promise<WorkspaceContext> {
  const context = await resolveActiveAthleteContext({
    // `coach_relevant` is the one read scope present in every relationship
    // ceiling, so resolving the shell never itself denies a linked coach.
    resource: "coach_relevant",
  }).catch(() => null);

  if (
    !context ||
    !context.user ||
    !context.relationship ||
    !context.activeAthleteId
  ) {
    return unresolvedContext();
  }

  const relationship = context.relationship;
  const allowedToolIds = toolIdsForSport(
    allowedToolIdsFor(relationship.relationshipType, (resource) =>
      canReadAthleteResource(relationship, resource),
    ),
    context.athlete?.primarySport,
  );

  const store = getOwnershipStore();
  let athletes: WorkspaceAthleteOption[] = [];
  try {
    const relationships = await store.listActiveRelationshipsForUser(
      context.user.id,
    );
    const linked = relationships
      .filter((row) => row.athleteId !== DEMO_ATHLETE_ID)
      .slice(0, MAX_LINKED_ATHLETES);

    if (linked.length > 1) {
      const records = await Promise.all(
        linked.map((row) =>
          store.findAthleteById(row.athleteId).catch(() => null),
        ),
      );
      athletes = linked.map((row, index) => ({
        athleteId: row.athleteId,
        displayName: records[index]?.displayName ?? "Athlete",
        relationshipLabel: relationshipLabel(row.relationshipType),
        isActive: row.athleteId === context.activeAthleteId,
      }));
    }
  } catch {
    // A switcher is a convenience. Losing it must not blank the shell.
    athletes = [];
  }

  return {
    allowedToolIds,
    activeAthleteId: context.activeAthleteId,
    activeAthleteName: context.athlete?.displayName ?? null,
    primarySport: context.athlete?.primarySport ?? null,
    viewerRoleLabel: relationshipLabel(relationship.relationshipType),
    athletes,
  };
}

/**
 * Where a viewer who cannot open Home should go instead.
 *
 * Returns null for anyone who can open Home (athletes, guardians) and for any
 * state Home itself should handle — signed out, no athlete link, incomplete
 * setup, or an unavailable gateway all belong to `requirePageAthleteAccess`,
 * which already maps them to sign-in, Setup, or Retry. This only redirects the
 * specific case Home cannot serve: an authorized viewer whose relationship
 * ceiling withholds `journey`.
 */
export async function resolveLandingRedirectForUnprivilegedViewer(): Promise<
  string | null
> {
  const context = await resolveActiveAthleteContext({
    resource: "coach_relevant",
  }).catch(() => null);

  if (!context || context.status !== "READY" || !context.relationship) {
    return null;
  }
  if (canReadAthleteResource(context.relationship, "journey")) return null;

  const allowedToolIds = allowedToolIdsFor(
    context.relationship.relationshipType,
    (resource) => canReadAthleteResource(context.relationship!, resource),
  );
  return workspaceLandingPath(allowedToolIds);
}

/**
 * Shell projection for the dashboard layout.
 *
 * Skipped entirely for the Best 25 board document, whose document GET must
 * stay free of database work — that route authorizes on the first-paint API
 * after hydration, and its drawer loads a lightweight authorized menu after
 * mount rather than advertising the unprojected registry.
 */
export async function resolveWorkspaceContextForLayout(): Promise<WorkspaceContext | null> {
  let pathname: string | null = null;
  try {
    pathname = (await headers()).get(WORKSPACE_PATH_HEADER);
  } catch {
    pathname = null;
  }

  if (isBoardDocumentPathname(pathname)) return null;

  try {
    return await resolveWorkspaceContext();
  } catch {
    // Signed out, gateway down, or anything else: the chrome renders either
    // way, and `unresolvedContext` is what keeps the menu from going blank.
    return unresolvedContext();
  }
}
