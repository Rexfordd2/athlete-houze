import { NextResponse } from "next/server";
import { z } from "zod";
import { addUrlVerification, loadSession } from "@/lib/recruiting-board/session-store";
import {
  assertSafeSourceUrl,
  gatePackageForClient,
} from "@/lib/recruiting-board/safety-gates";
import { tryRecruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import {
  assertRecruitingBoardAthleteMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import {
  ownershipErrorResponse,
  requireApiOwnedSession,
} from "@/lib/auth/api-guards";

const bodySchema = z.object({
  targetId: z.string().min(1),
  sourceUrl: z.string().url(),
  note: z.string().max(200).optional(),
  // Ignored identity spoof fields
  userId: z.string().optional(),
  athleteId: z.string().optional(),
});

interface RouteContext {
  params: Promise<{ sessionId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    assertRecruitingBoardAthleteMutationsAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  const { sessionId } = await context.params;

  try {
    await requireApiOwnedSession(sessionId, "write");
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid verification payload." }, { status: 400 });
  }

  try {
    assertSafeSourceUrl(body.sourceUrl);

    const session = await loadSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const target = session.package?.best25Targets.find((t) => t.id === body.targetId);
    if (!target) {
      return NextResponse.json({ error: "Target not found." }, { status: 404 });
    }

    if (target.bestContactUrl !== body.sourceUrl) {
      return NextResponse.json(
        { error: "Source URL does not match this target." },
        { status: 400 },
      );
    }

    const updated = await addUrlVerification(sessionId, {
      targetId: body.targetId,
      sourceUrl: body.sourceUrl,
      verifiedAt: new Date().toISOString(),
      note: body.note,
    });

    if (!updated) {
      return NextResponse.json({ error: "Could not save verification." }, { status: 500 });
    }

    return NextResponse.json(
      gatePackageForClient(
        updated.id,
        updated.status,
        updated.stage,
        updated.package,
        updated.verifications,
        updated.error,
        updated.weeklyTracker,
        updated.targetStatuses,
      ),
    );
  } catch (error) {
    return (
      tryRecruitingBoardStoreErrorResponse(error) ??
      NextResponse.json(
        { error: redactErrorForClient(error, "Verification failed.") },
        { status: 400 },
      )
    );
  }
}
