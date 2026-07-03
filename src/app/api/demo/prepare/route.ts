import { NextResponse } from "next/server";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { prepareDemo } from "@/lib/demo";

export async function POST() {
  try {
    assertDemoMutationAllowed();
  } catch (err) {
    return NextResponse.json(
      { error: redactErrorForClient(err) },
      { status: 403 },
    );
  }

  try {
    const result = await prepareDemo(db);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Prepare demo failed") },
      { status: 500 },
    );
  }
}
