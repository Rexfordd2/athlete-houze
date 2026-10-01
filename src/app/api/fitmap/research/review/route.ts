import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ownershipErrorResponse,
  requireApiOperator,
  schemaNotReadyJsonResponse,
} from "@/lib/auth/api-guards";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { redactErrorForClient } from "@/lib/dev/mvp-guards";
import { getFitMapResearchStore } from "@/lib/fitmap/research/get-research-store";
import { FitMapResearchValidationError } from "@/lib/fitmap/research/provenance";
import {
  parseFitMapResearchReviewAction,
  reviewFitMapResearchFact,
  reviewFitMapResearchQueue,
} from "@/lib/fitmap/research/review";
import { FITMAP_QUEUE_STATUSES } from "@/lib/fitmap/research/types";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  factId: z.string().min(1).optional(),
  queueId: z.string().min(1).optional(),
  action: z.string().optional(),
  queueStatus: z.string().optional(),
  factValue: z.unknown().optional(),
  reviewerLabel: z.string().optional(),
});

function researchErrorResponse(error: unknown, fallback: string): NextResponse {
  if (isSchemaNotReadyError(error)) {
    return schemaNotReadyJsonResponse();
  }
  if (error instanceof FitMapResearchValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json(
    { error: redactErrorForClient(error, fallback) },
    { status: 400 },
  );
}

export async function PATCH(request: Request) {
  let operator;
  try {
    operator = await requireApiOperator(request);
  } catch (error) {
    return ownershipErrorResponse(error);
  }

  try {
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid review payload." }, { status: 400 });
    }
    const store = getFitMapResearchStore();
    const reviewerLabel =
      parsed.data.reviewerLabel?.trim() ||
      operator.fullName ||
      operator.email ||
      "operator";

    if (parsed.data.factId && parsed.data.action) {
      const fact = await reviewFitMapResearchFact(store, {
        factId: parsed.data.factId,
        action: parseFitMapResearchReviewAction(parsed.data.action),
        factValue: parsed.data.factValue,
        reviewerLabel,
      });
      return NextResponse.json({ fact });
    }

    if (parsed.data.queueId && parsed.data.queueStatus) {
      if (
        !(FITMAP_QUEUE_STATUSES as readonly string[]).includes(parsed.data.queueStatus)
      ) {
        return NextResponse.json({ error: "Unknown queue status." }, { status: 400 });
      }
      const item = await reviewFitMapResearchQueue(store, {
        queueId: parsed.data.queueId,
        status: parsed.data.queueStatus as (typeof FITMAP_QUEUE_STATUSES)[number],
      });
      return NextResponse.json({ queue: item });
    }

    return NextResponse.json({ error: "Review target is required." }, { status: 400 });
  } catch (error) {
    return researchErrorResponse(error, "Could not save the review.");
  }
}
