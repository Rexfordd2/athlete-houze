import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { AGENT_IDS } from "@/lib/agents/types";
import { runAgent } from "@/lib/agents/runner";
import {
  assertDemoMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import {
  ownershipErrorResponse,
  requireApiAthleteWrite,
} from "@/lib/auth/api-guards";
import { resolvePrimaryOwnedAthleteId } from "@/lib/auth/page-guards";

const bodySchema = z.object({
  athleteId: z.string().uuid().optional(),
  userId: z.string().optional(),
  input: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ agentId: string }> },
) {
  try {
    assertDemoMutationsAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  const { agentId } = await context.params;

  if (!AGENT_IDS.includes(agentId as (typeof AGENT_IDS)[number])) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: z.infer<typeof bodySchema> = {};
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    body = {};
  }

  try {
    void body.userId;
    const owned = await resolvePrimaryOwnedAthleteId();
    const athleteId = body.athleteId ?? owned;
    if (!athleteId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    await requireApiAthleteWrite(athleteId, "recruiting_board");

    const result = await runAgent({
      db,
      athleteId,
      agentId: agentId as (typeof AGENT_IDS)[number],
      input: body.input,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "OwnershipAuthorizationError" ||
        error.name === "AuthenticationRequiredError" ||
        error.name === "AccountDisabledError")
    ) {
      return ownershipErrorResponse(error);
    }
    return NextResponse.json(
      { error: redactErrorForClient(error, "Agent run failed") },
      { status: 500 },
    );
  }
}
