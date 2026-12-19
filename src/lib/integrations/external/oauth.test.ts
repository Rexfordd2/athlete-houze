import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildAuthorizeUrl,
  decryptToken,
  encryptToken,
  exchangeAuthorizationCode,
  generateOAuthState,
  hashOAuthState,
  oauthReadiness,
  safeEqual,
} from "./oauth";

const key = randomBytes(32);
const env = {
  WHOOP_CLIENT_ID: "id",
  WHOOP_CLIENT_SECRET: "secret",
  POLAR_CLIENT_ID: "pid",
  POLAR_CLIENT_SECRET: "psecret",
  EXTERNAL_OAUTH_REDIRECT_BASE: "https://athletehouze.com",
  EXTERNAL_TOKEN_ENCRYPTION_KEY: key.toString("base64"),
};

describe("oauthReadiness", () => {
  it("is ready with every key and builds the callback address", () => {
    const r = oauthReadiness("whoop", env);
    expect(r.ready).toBe(true);
    if (r.ready) expect(r.redirectUri).toBe("https://athletehouze.com/api/integrations/external/whoop/callback");
  });

  it("names what is missing and refuses a non-https base or a short key", () => {
    const r = oauthReadiness("polar", { ...env, POLAR_CLIENT_SECRET: "", EXTERNAL_OAUTH_REDIRECT_BASE: "http://x.com", EXTERNAL_TOKEN_ENCRYPTION_KEY: "c2hvcnQ=" });
    expect(r.ready).toBe(false);
    if (!r.ready) {
      expect(r.missing).toEqual(
        expect.arrayContaining(["POLAR_CLIENT_SECRET", "EXTERNAL_OAUTH_REDIRECT_BASE", "EXTERNAL_TOKEN_ENCRYPTION_KEY"]),
      );
    }
  });
});

describe("state and authorize URL", () => {
  it("makes unguessable state bound to one provider", () => {
    const s = generateOAuthState();
    expect(s).toHaveLength(24);
    expect(generateOAuthState()).not.toBe(s);
    expect(hashOAuthState("whoop", s)).not.toBe(hashOAuthState("polar", s));
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("sends WHOOP scopes and leaves Polar's out", () => {
    const whoop = new URL(buildAuthorizeUrl({ provider: "whoop", clientId: "id", redirectUri: "https://a/cb", state: "s" }));
    expect(whoop.searchParams.get("scope")).toContain("read:recovery");
    expect(whoop.searchParams.get("state")).toBe("s");
    const polar = new URL(buildAuthorizeUrl({ provider: "polar", clientId: "id", redirectUri: "https://a/cb", state: "s" }));
    expect(polar.searchParams.has("scope")).toBe(false);
    expect(polar.origin).toBe("https://flow.polar.com");
  });
});

describe("token sealing", () => {
  it("round-trips and fails closed on tampering or the wrong key", () => {
    const sealed = encryptToken("token-value", key);
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain("token-value");
    expect(decryptToken(sealed, key)).toBe("token-value");
    expect(decryptToken(sealed, randomBytes(32))).toBeNull();
    const parts = sealed.split(".");
    parts[2] = parts[2].slice(0, -2) + (parts[2].endsWith("A") ? "BB" : "AA");
    expect(decryptToken(parts.join("."), key)).toBeNull();
    expect(decryptToken("garbage", key)).toBeNull();
  });
});

describe("exchangeAuthorizationCode", () => {
  it("uses basic auth for Polar and reads x_user_id", async () => {
    let seen: RequestInit | undefined;
    const result = await exchangeAuthorizationCode({
      provider: "polar",
      code: "c",
      clientId: "pid",
      clientSecret: "psecret",
      redirectUri: "https://a/cb",
      fetchImpl: async (_url, init) => {
        seen = init;
        return new Response(JSON.stringify({ access_token: "at", x_user_id: 1234 }), { status: 200 });
      },
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.tokens.externalUserId).toBe("1234");
    expect((seen?.headers as Record<string, string>).authorization).toMatch(/^Basic /);
    expect(String(seen?.body)).not.toContain("client_secret");
  });

  it("sends client credentials in the body for WHOOP and sets expiry", async () => {
    const now = new Date("2026-12-18T00:00:00Z");
    let body = "";
    const result = await exchangeAuthorizationCode({
      provider: "whoop",
      code: "c",
      clientId: "id",
      clientSecret: "secret",
      redirectUri: "https://a/cb",
      now,
      fetchImpl: async (_url, init) => {
        body = String(init?.body);
        return new Response(JSON.stringify({ access_token: "at", refresh_token: "rt", expires_in: 3600 }), { status: 200 });
      },
    });
    expect(body).toContain("client_secret=secret");
    expect(result.ok && result.tokens.expiresAt?.toISOString()).toBe("2026-12-18T01:00:00.000Z");
  });

  it("reports a rejected code without the provider's body", async () => {
    const result = await exchangeAuthorizationCode({
      provider: "whoop",
      code: "c",
      clientId: "id",
      clientSecret: "secret",
      redirectUri: "https://a/cb",
      fetchImpl: async () => new Response("{\"error\":\"invalid_grant\"}", { status: 400 }),
    });
    expect(result).toEqual({ ok: false, errorCode: "TOKEN_REJECTED" });
  });
});
