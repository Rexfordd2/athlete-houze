import { NextResponse } from "next/server";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";
import { seedDemoGtmProof } from "@/lib/gtm-proof";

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
    const result = await seedDemoGtmProof(db);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Demo GTM proof seed failed") },
      { status: 500 },
    );
  }
}
