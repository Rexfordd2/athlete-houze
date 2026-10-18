import { NextResponse } from "next/server";
import { resolveWorkspaceContext } from "@/lib/athlete-houze/workspace-context";
import { applyPrivateApiResponseHeaders } from "@/lib/http/private-no-store";
import { readOrCreateCorrelationId } from "@/lib/http/correlation-id";
import { isApprovedAthleteHouzeOrigin } from "@/lib/http/approved-origins";

export const dynamic = "force-dynamic";

/**
 * Lightweight authorized menu projection for chrome that cannot afford the
 * lookup on the document GET — the Best 25 board document.
 *
 * Returns only ids and display strings. Relationship rows and permission
 * bundles stay on the server. This is not a grant of `journey` to coaches;
 * it is the same projection the dashboard layout already computes.
 */

function respond(body: unknown, status: number, request: Request, correlationId: string) {
  const response = NextResponse.json(body, { status });
  applyPrivateApiResponseHeaders(response.headers, request, correlationId);
  return response;
}

export async function OPTIONS(request: Request) {
  const correlationId = readOrCreateCorrelationId(request.headers);
  const origin = request.headers.get("origin");
  if (origin && !isApprovedAthleteHouzeOrigin(origin)) {
    return respond({ error: "Not found" }, 404, request, correlationId);
  }
  const response = new NextResponse(null, { status: 204 });
  applyPrivateApiResponseHeaders(response.headers, request, correlationId);
  return response;
}

export async function GET(request: Request) {
  const correlationId = readOrCreateCorrelationId(request.headers);
  const origin = request.headers.get("origin");
  if (origin && !isApprovedAthleteHouzeOrigin(origin)) {
    return respond({ error: "Not found" }, 404, request, correlationId);
  }

  try {
    const workspace = await resolveWorkspaceContext();
    const status = workspace.allowedToolIds == null ? 401 : 200;
    return respond(workspace, status, request, correlationId);
  } catch {
    return respond(
      {
        allowedToolIds: [],
        activeAthleteId: null,
        activeAthleteName: null,
        primarySport: null,
        viewerRoleLabel: null,
        athletes: [],
        pending: false,
      },
      503,
      request,
      correlationId,
    );
  }
}
