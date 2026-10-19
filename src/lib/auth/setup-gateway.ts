import type { ActiveAthleteContext, ResolveActiveAthleteContextInput } from "./active-athlete-context";

/**
 * Coaches and trainers cannot read `journey`, but they still accept their own
 * Privacy and Terms notices on Setup. `coach_relevant` is inside both
 * ceilings, so it resolves their link without opening athlete surfaces.
 */
export const SUPPORT_MEMBER_NOTICE_RESOURCE = "coach_relevant";

export type SetupGatewayResult = {
  context: ActiveAthleteContext;
  /** Coach or trainer: Setup may only offer the notice acceptance. */
  supportMember: boolean;
};

function isSupportMemberLink(context: ActiveAthleteContext): boolean {
  const type = context.relationship?.relationshipType;
  return (
    context.status === "FORBIDDEN" &&
    context.reasonCode === "forbidden" &&
    (type === "coach" || type === "trainer")
  );
}

/**
 * Resolve the gateway for Setup. Athletes and guardians resolve against
 * `journey` as before. A linked coach or trainer is re-resolved against their
 * own ceiling so a stale notice acceptance is offered instead of a dead end
 * at Access denied.
 */
export async function resolveSetupGateway(
  resolve: (input: ResolveActiveAthleteContextInput) => Promise<ActiveAthleteContext>,
): Promise<SetupGatewayResult> {
  const context = await resolve({ resource: "journey" });
  if (!isSupportMemberLink(context)) return { context, supportMember: false };
  return {
    context: await resolve({ resource: SUPPORT_MEMBER_NOTICE_RESOURCE }),
    supportMember: true,
  };
}
