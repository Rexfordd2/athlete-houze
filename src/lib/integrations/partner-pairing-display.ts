import { createHmac, timingSafeEqual } from "node:crypto";

export type PairingDisplaySeal = {
  v: 1;
  code: string;
  userId: string;
  athleteId: string;
  sourceApp: string;
  expiresAt: string;
  mac: string;
};

export type PairingDisplayReader = {
  userId: string;
  athleteId: string;
  now: Date;
};

export type PairingDisplayDecision =
  | { ok: true; code: string; expiresAt: string; sourceApp: string; clear: false }
  | { ok: false; clear: boolean };

/** Server-only key. The raw pairing code is never stored without this binding. */
export function pairingDisplayKey(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const dedicated = env.PARTNER_PAIRING_DISPLAY_KEY?.trim();
  if (dedicated) return dedicated;
  const report = env.APP_REPORT_HMAC_SECRET?.trim();
  return report || null;
}

function canonical(input: Omit<PairingDisplaySeal, "mac" | "v">): string {
  return [input.userId, input.athleteId, input.sourceApp, input.expiresAt, input.code].join("\n");
}

function sign(input: Omit<PairingDisplaySeal, "mac" | "v">, key: string): string {
  return createHmac("sha256", key).update(canonical(input)).digest("hex");
}

function macMatches(expected: string, presented: string): boolean {
  const left = Buffer.from(expected, "utf8");
  const right = Buffer.from(presented, "utf8");
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}

export function sealPairingDisplay(
  input: Omit<PairingDisplaySeal, "mac" | "v">,
  key: string,
): string {
  const mac = sign(input, key);
  return JSON.stringify({ v: 1, ...input, mac } satisfies PairingDisplaySeal);
}

/**
 * Show the code only for the same user, athlete, and provider before expiry.
 * Any other cookie is refused and should be cleared.
 */
export function readPairingDisplay(
  raw: string | undefined,
  reader: PairingDisplayReader,
  key: string | null,
): PairingDisplayDecision {
  if (!raw) return { ok: false, clear: false };
  if (!key) return { ok: false, clear: true };
  let parsed: Partial<PairingDisplaySeal>;
  try {
    parsed = JSON.parse(raw) as Partial<PairingDisplaySeal>;
  } catch {
    return { ok: false, clear: true };
  }
  if (parsed.v !== 1 || typeof parsed.mac !== "string" || typeof parsed.code !== "string") {
    return { ok: false, clear: true };
  }
  if (
    typeof parsed.userId !== "string" ||
    typeof parsed.athleteId !== "string" ||
    typeof parsed.sourceApp !== "string" ||
    typeof parsed.expiresAt !== "string"
  ) {
    return { ok: false, clear: true };
  }
  const expected = sign(
    {
      code: parsed.code,
      userId: parsed.userId,
      athleteId: parsed.athleteId,
      sourceApp: parsed.sourceApp,
      expiresAt: parsed.expiresAt,
    },
    key,
  );
  if (!macMatches(expected, parsed.mac)) return { ok: false, clear: true };
  const expiresAt = new Date(parsed.expiresAt);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= reader.now.getTime()) {
    return { ok: false, clear: true };
  }
  if (parsed.userId !== reader.userId || parsed.athleteId !== reader.athleteId) {
    return { ok: false, clear: true };
  }
  return {
    ok: true,
    code: parsed.code,
    expiresAt: parsed.expiresAt,
    sourceApp: parsed.sourceApp,
    clear: false,
  };
}
