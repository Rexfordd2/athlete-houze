import { NextResponse } from "next/server";

const OG_ASSET_PATH = "/assets/brand/athlete-houze-intelligence-hub-og.png";

export async function GET(request: Request) {
  return NextResponse.redirect(new URL(OG_ASSET_PATH, request.url), 307);
}
