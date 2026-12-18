import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireApiAthleteWrite } from "@/lib/auth/api-guards";
import {
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  buildAuthorizeUrl,
  isOAuthProvider,
  oauthReadiness,
} from "@/lib/integrations/external/oauth";
import { createOAuthState } from "@/lib/integrations/external/store";
import { externalErrorResponse } from "@/lib/integrations/external/http";

export const dynamic = "force-dynamic";

/** Starts "Connect Polar" or "Connect WHOOP" for one athlete the caller can consent for. */
export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  if (!isOAuthProvider(provider)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const athleteId = z.string().uuid().safeParse(new URL(request.url).searchParams.get("athleteId"));
  if (!athleteId.success) return NextResponse.json({ error: "Invalid athlete" }, { status: 400 });

  const readiness = oauthReadiness(provider);
  if (!readiness.ready) {
    return NextResponse.json({ error: "This connection isn't set up yet." }, { status: 503 });
  }
  try {
    const access = await requireApiAthleteWrite(athleteId.data, "consent");
    const state = await createOAuthState(db, {
      athleteId: athleteId.data,
      provider,
      userId: access.user.id,
    });
    const response = NextResponse.redirect(
      buildAuthorizeUrl({
        provider,
        clientId: readiness.clientId,
        redirectUri: readiness.redirectUri,
        state,
      }),
      302,
    );
    response.cookies.set(OAUTH_STATE_COOKIE, `${provider}.${state}`, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/api/integrations/external",
      maxAge: Math.floor(OAUTH_STATE_TTL_MS / 1000),
    });
    return response;
  } catch (error) {
    return externalErrorResponse(error, request);
  }
}
