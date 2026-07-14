import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function tokenPrefix(rawToken: string): string {
  return rawToken.slice(0, 6);
}

export function tokensEqual(aHash: string, bHash: string): boolean {
  const a = Buffer.from(aHash, "utf8");
  const b = Buffer.from(bHash, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function invitePathForToken(rawToken: string): string {
  return `/invite/${encodeURIComponent(rawToken)}`;
}

export function addDaysIso(from: Date, days: number): string {
  const next = new Date(from.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString();
}
