import { NextResponse } from "next/server";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import {
  createDemoSession,
  DEFAULT_DEMO_SESSION_KEY,
  runDemoReadinessChecks,
} from "@/lib/demo";

export async function POST(request: Request) {
  try {
    assertDemoMutationAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      sessionKey?: string;
    };
    const sessionKey = body.sessionKey ?? DEFAULT_DEMO_SESSION_KEY;
    const session = await createDemoSession(db, { sessionKey });
    const result = await runDemoReadinessChecks(db, {
      sessionId: session.sessionId,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Readiness checks failed") },
      { status: 500 },
    );
  }
}
