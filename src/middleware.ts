import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const APEX_HOST = "athletehouze.com";
const WWW_HOST = `www.${APEX_HOST}`;

export function middleware(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0]?.toLowerCase();
  if (host === WWW_HOST) {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.host = APEX_HOST;
    return NextResponse.redirect(url, 301);
  }
}

export const config = {
  matcher: "/:path*",
};
