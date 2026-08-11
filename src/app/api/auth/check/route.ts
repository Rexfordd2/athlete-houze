import { NextResponse } from "next/server";
import {
  authenticatedCanaryPayload,
  getOptionalAuthenticatedIdentity,
  unauthorizedJsonResponse,
} from "@/lib/auth/identity";

export const dynamic = "force-dynamic";

/**
 * Auth canary API. Authenticated → { authenticated: true }.
 * Unauthenticated → generic 401. Never returns email, subject, session, or JWT.
 * Query/body identity claims are ignored.
 */
export async function GET() {
  const identity = await getOptionalAuthenticatedIdentity();
  if (!identity.authenticated) {
    return unauthorizedJsonResponse();
  }
  return NextResponse.json(authenticatedCanaryPayload());
}

export async function POST() {
  // Body must not override Clerk identity — same decision path as GET.
  return GET();
}
