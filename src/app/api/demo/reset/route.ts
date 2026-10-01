import { NextResponse } from "next/server";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { RESET_DEMO_CONFIRMATION, resetDemoData } from "@/lib/demo";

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
    const body = (await request.json()) as { confirm?: string };
    if (body.confirm !== RESET_DEMO_CONFIRMATION) {
      return NextResponse.json(
        { error: "Reset requires confirm === RESET_DEMO_DATA" },
        { status: 400 },
      );
    }
    const result = await resetDemoData(db, { confirm: body.confirm });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Demo reset failed") },
      { status: 500 },
    );
  }
}
