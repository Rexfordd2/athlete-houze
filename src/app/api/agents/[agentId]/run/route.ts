import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { AGENT_IDS } from "@/lib/agents/types";
import { runAgent } from "@/lib/agents/runner";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  assertDemoMutationsAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";

const bodySchema = z.object({
  athleteId: z.string().uuid().optional(),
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
    return NextResponse.json({ error: "Unknown agent" }, { status: 404 });
  }

  let body: z.infer<typeof bodySchema> = {};
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    body = {};
  }

  try {
    const result = await runAgent({
      db,
      athleteId: body.athleteId ?? DEMO_ATHLETE_ID,
      agentId: agentId as (typeof AGENT_IDS)[number],
      input: body.input,
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Agent run failed") },
      { status: 500 },
    );
  }
}
