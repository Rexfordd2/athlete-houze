import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { computeGtmProofMetrics } from "@/lib/gtm-proof";

const bodySchema = z.object({
  cohortId: z.string().uuid().nullable().optional(),
  metricDate: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    assertDemoMutationAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  let body: z.infer<typeof bodySchema> = {};
  try {
    const json = await request.json().catch(() => ({}));
    body = bodySchema.parse(json);
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    const result = await computeGtmProofMetrics(db, body);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "GTM metrics computation failed") },
      { status: 500 },
    );
  }
}
