import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { buildPublicHealthPayload } from "@/lib/deployment";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = await buildPublicHealthPayload(db);
    return NextResponse.json(payload, {
      status: payload.ok ? 200 : 503,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        appEnv: "production",
        demoMode: false,
        dbConfigured: false,
        dbReachable: false,
        buildInfo: null,
        timestamp: new Date().toISOString(),
        warningsCount: 0,
        blockersCount: 1,
      },
      { status: 503 },
    );
  }
}
