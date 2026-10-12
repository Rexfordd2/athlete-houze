"use server";

import { revalidatePath } from "next/cache";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import {
  importPortfolioFact,
  markPortfolioLinkBroken,
  removePortfolioLink,
  revokePortfolioConsent,
  savePortfolioLink,
  type PortfolioActionResult,
  type PortfolioActor,
} from "@/lib/portfolio-links";
import {
  loadPortfolioState,
  savePortfolioState,
} from "@/lib/portfolio-links/persistence";

async function actorFromSession(): Promise<
  { ok: true; actor: PortfolioActor } | { ok: false; detail: string }
> {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  const relationship = access.relationship.relationshipType;
  const role =
    relationship === "athlete_self"
      ? "athlete"
      : relationship === "guardian"
        ? "guardian"
        : null;
  if (!role) {
    return { ok: false, detail: "Only the athlete or a guardian can change these links." };
  }
  return {
    ok: true,
    actor: {
      userId: access.user.id,
      role,
      athleteId: access.athleteId,
      authorizedAthleteIds: [access.athleteId],
    },
  };
}

function finish(result: { ok: true } | { ok: false; detail: string }): PortfolioActionResult {
  if (!result.ok) return { ok: false, detail: result.detail };
  revalidatePath("/dashboard");
  return { ok: true, detail: "Saved." };
}

export async function savePortfolioUrlAction(
  _prev: PortfolioActionResult | null,
  formData: FormData,
): Promise<PortfolioActionResult> {
  const session = await actorFromSession();
  if (!session.ok) return session;
  try {
    const state = await loadPortfolioState(session.actor.athleteId);
    const saved = savePortfolioLink(state, {
      actor: session.actor,
      rawUrl: String(formData.get("url") ?? ""),
      now: new Date(),
    });
    if (!saved.ok) return { ok: false, detail: saved.detail };
    await savePortfolioState(session.actor.athleteId, saved.state);
    return finish({ ok: true });
  } catch {
    return { ok: false, detail: "Saving is unavailable until the link table exists." };
  }
}

export async function importPortfolioLabelAction(
  _prev: PortfolioActionResult | null,
  formData: FormData,
): Promise<PortfolioActionResult> {
  const session = await actorFromSession();
  if (!session.ok) return session;
  try {
    const state = await loadPortfolioState(session.actor.athleteId);
    const saved = importPortfolioFact(state, {
      actor: session.actor,
      recordId: String(formData.get("recordId") ?? ""),
      statement: String(formData.get("statement") ?? ""),
      now: new Date(),
    });
    if (!saved.ok) return { ok: false, detail: saved.detail };
    await savePortfolioState(session.actor.athleteId, saved.state);
    return finish({ ok: true });
  } catch {
    return { ok: false, detail: "Saving is unavailable until the link table exists." };
  }
}

export async function removePortfolioLinkAction(
  recordId: string,
): Promise<PortfolioActionResult> {
  const session = await actorFromSession();
  if (!session.ok) return session;
  try {
    const state = await loadPortfolioState(session.actor.athleteId);
    const saved = removePortfolioLink(state, {
      actor: session.actor,
      recordId,
      now: new Date(),
    });
    if (!saved.ok) return { ok: false, detail: saved.detail };
    await savePortfolioState(session.actor.athleteId, saved.state);
    return finish({ ok: true });
  } catch {
    return { ok: false, detail: "Saving is unavailable until the link table exists." };
  }
}

export async function markPortfolioLinkBrokenAction(
  recordId: string,
): Promise<PortfolioActionResult> {
  const session = await actorFromSession();
  if (!session.ok) return session;
  try {
    const state = await loadPortfolioState(session.actor.athleteId);
    const saved = markPortfolioLinkBroken(state, {
      actor: session.actor,
      recordId,
      now: new Date(),
    });
    if (!saved.ok) return { ok: false, detail: saved.detail };
    await savePortfolioState(session.actor.athleteId, saved.state);
    return finish({ ok: true });
  } catch {
    return { ok: false, detail: "Saving is unavailable until the link table exists." };
  }
}

export async function revokePortfolioConsentAction(): Promise<PortfolioActionResult> {
  const session = await actorFromSession();
  if (!session.ok) return session;
  try {
    const state = await loadPortfolioState(session.actor.athleteId);
    const saved = revokePortfolioConsent(state, session.actor, new Date());
    if (!saved.ok) return { ok: false, detail: saved.detail };
    await savePortfolioState(session.actor.athleteId, saved.state);
    return finish({ ok: true });
  } catch {
    return { ok: false, detail: "Saving is unavailable until the link table exists." };
  }
}
