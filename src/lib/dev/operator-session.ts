import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { operatorAccessTokenMatches } from "@/lib/dev/mvp-guards";

export const OPERATOR_SESSION_COOKIE = "ah_op_sess";
export const OPERATOR_SESSION_MAX_AGE_SEC = 2 * 60 * 60;

function signingKey(): string | null {
  const key = process.env.OPERATOR_ACCESS_TOKEN?.trim();
  return key ? key : null;
}

function signPayload(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Signed operator unlock value. Bound to a Clerk subject and expiry.
 * Does not store OPERATOR_ACCESS_TOKEN in the cookie.
 */
export function createOperatorSessionValue(
  clerkSubject: string,
  nowMs = Date.now(),
): string | null {
  const key = signingKey();
  const subject = clerkSubject.trim();
  if (!key || !subject) return null;
  const exp = Math.floor(nowMs / 1000) + OPERATOR_SESSION_MAX_AGE_SEC;
  const payload = `${subject}.${exp}`;
  return `${payload}.${signPayload(payload, key)}`;
}

export function verifyOperatorSessionValue(
  value: string,
  clerkSubject: string,
  nowMs = Date.now(),
): boolean {
  const key = signingKey();
  const subject = clerkSubject.trim();
  const raw = value.trim();
  if (!key || !subject || !raw) return false;

  const lastDot = raw.lastIndexOf(".");
  if (lastDot <= 0) return false;
  const payload = raw.slice(0, lastDot);
  const sig = raw.slice(lastDot + 1);
  const expectedSig = signPayload(payload, key);
  if (!safeEqual(sig, expectedSig)) return false;

  const sep = payload.lastIndexOf(".");
  if (sep <= 0) return false;
  const payloadSubject = payload.slice(0, sep);
  const exp = Number.parseInt(payload.slice(sep + 1), 10);
  if (payloadSubject !== subject) return false;
  if (!Number.isFinite(exp) || exp * 1000 <= nowMs) return false;
  return true;
}

export async function hasValidOperatorSession(
  clerkSubject: string,
): Promise<boolean> {
  try {
    const jar = await cookies();
    const raw = jar.get(OPERATOR_SESSION_COOKIE)?.value ?? "";
    return verifyOperatorSessionValue(raw, clerkSubject);
  } catch {
    return false;
  }
}

export async function writeOperatorSessionCookie(
  clerkSubject: string,
): Promise<boolean> {
  const value = createOperatorSessionValue(clerkSubject);
  if (!value) return false;
  const jar = await cookies();
  jar.set(OPERATOR_SESSION_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/dashboard",
    maxAge: OPERATOR_SESSION_MAX_AGE_SEC,
  });
  return true;
}

export async function clearOperatorSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(OPERATOR_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/dashboard",
    maxAge: 0,
  });
}

export function submittedOperatorTokenMatches(token: string): boolean {
  return operatorAccessTokenMatches(token, null);
}
