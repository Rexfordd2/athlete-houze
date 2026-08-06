import { NextResponse } from "next/server";
import { getPublicContractDocument } from "@/lib/intelligence-spine";

export const dynamic = "force-dynamic";

/** Public contract document for Vanta / NIL Roster integrators. */
export async function GET() {
  return NextResponse.json(getPublicContractDocument(), {
    headers: {
      "Cache-Control": "public, max-age=60",
    },
  });
}
