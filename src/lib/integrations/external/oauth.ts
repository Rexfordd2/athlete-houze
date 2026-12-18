/**
 * OAuth connections to outside apps with an open API (Polar, WHOOP).
 *
 * Off by default. A provider is connectable only when the operator has set its
 * client id and secret, the shared redirect base, and the token encryption
 * key. Nothing here is turned on by merging the code.
 *
 * Tokens are encrypted at rest with AES-256-GCM and never returned to the
 * browser. The OAuth "state" is a random value whose hash is stored in
 * athlete_source_connect_intents, bound to the Houze athlete and the signed-in
 * user who started the connect, and to a same-site cookie.
 */

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { externalSourceKey, type ExternalProviderId } from "./catalog";

export const OAUTH_PROVIDER_IDS = ["polar", "whoop"] as const;
export type OAuthProviderId = (typeof OAUTH_PROVIDER_IDS)[number];

export function isOAuthProvider(id: string): id is OAuthProviderId {
  return (OAUTH_PROVIDER_IDS as readonly string[]).includes(id);
}

export type OAuthProviderConfig = {
  id: OAuthProviderId;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: readonly string[];
  /** Polar wants client credentials as HTTP Basic; WHOOP takes them in the body. */
  clientAuth: "basic" | "body";
  clientIdEnv: string;
  clientSecretEnv: string;
};

/** Endpoints from each provider's developer documentation (checked December 2026). */
export const OAUTH_PROVIDERS: Record<OAuthProviderId, OAuthProviderConfig> = {
  polar: {
    id: "polar",
    authorizeUrl: "https://flow.polar.com/oauth2/authorization",
    tokenUrl: "https://polarremote.com/v2/oauth2/token",
    // Polar's documented authorization request needs no scope parameter.
    scopes: [],
    clientAuth: "basic",
    clientIdEnv: "POLAR_CLIENT_ID",
    clientSecretEnv: "POLAR_CLIENT_SECRET",
  },
  whoop: {
    id: "whoop",
    authorizeUrl: "https://api.prod.whoop.com/oauth/oauth2/auth",
    tokenUrl: "https://api.prod.whoop.com/oauth/oauth2/token",
    // offline is required for a refresh token.
    scopes: ["read:recovery", "read:profile", "offline"],
    clientAuth: "body",
    clientIdEnv: "WHOOP_CLIENT_ID",
    clientSecretEnv: "WHOOP_CLIENT_SECRET",
  },
};

export type OAuthEnv = Record<string, string | undefined>;

export type OAuthReadiness =
  | {
      ready: true;
      clientId: string;
      clientSecret: string;
      redirectUri: string;
      encryptionKey: Buffer;
    }
  | { ready: false; missing: string[] };

export const OAUTH_REDIRECT_BASE_ENV = "EXTERNAL_OAUTH_REDIRECT_BASE";
export const TOKEN_KEY_ENV = "EXTERNAL_TOKEN_ENCRYPTION_KEY";

function parseEncryptionKey(raw: string | undefined): Buffer | null {
  if (!raw) return null;
  try {
    const key = Buffer.from(raw.trim(), "base64");
    return key.length === 32 ? key : null;
  } catch {
    return null;
  }
}

export function oauthReadiness(provider: OAuthProviderId, env: OAuthEnv = process.env): OAuthReadiness {
  const config = OAUTH_PROVIDERS[provider];
  const missing: string[] = [];
  const clientId = env[config.clientIdEnv]?.trim();
  const clientSecret = env[config.clientSecretEnv]?.trim();
  const base = env[OAUTH_REDIRECT_BASE_ENV]?.trim();
  const encryptionKey = parseEncryptionKey(env[TOKEN_KEY_ENV]);
  if (!clientId) missing.push(config.clientIdEnv);
  if (!clientSecret) missing.push(config.clientSecretEnv);
  let redirectUri: string | null = null;
  if (base) {
    try {
      const url = new URL(base);
      if (url.protocol === "https:" && url.pathname === "/" && !url.search) {
        redirectUri = `${url.origin}/api/integrations/external/${provider}/callback`;
      }
    } catch {
      redirectUri = null;
    }
  }
  if (!redirectUri) missing.push(OAUTH_REDIRECT_BASE_ENV);
  if (!encryptionKey) missing.push(TOKEN_KEY_ENV);
  if (missing.length > 0 || !clientId || !clientSecret || !redirectUri || !encryptionKey) {
    return { ready: false, missing };
  }
  return { ready: true, clientId, clientSecret, redirectUri, encryptionKey };
}

// ---------------------------------------------------------------------------
// State

export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
export const OAUTH_STATE_COOKIE = "ah_ext_oauth_state";

export function generateOAuthState(): string {
  return randomBytes(18).toString("base64url"); // 24 characters
}

export function hashOAuthState(provider: ExternalProviderId, state: string): string {
  return createHash("sha256").update(`${externalSourceKey(provider)}:oauth-state:${state}`).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) {
    timingSafeEqual(aBuf, aBuf);
    return false;
  }
  return timingSafeEqual(aBuf, bBuf);
}

export function buildAuthorizeUrl(input: {
  provider: OAuthProviderId;
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const config = OAUTH_PROVIDERS[input.provider];
  const url = new URL(config.authorizeUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  if (config.scopes.length > 0) url.searchParams.set("scope", config.scopes.join(" "));
  url.searchParams.set("state", input.state);
  return url.toString();
}

// ---------------------------------------------------------------------------
// Token encryption

export function encryptToken(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${body.toString("base64url")}.${tag.toString("base64url")}`;
}

export function decryptToken(sealed: string, key: Buffer): string | null {
  const parts = sealed.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(parts[1], "base64url"));
    decipher.setAuthTag(Buffer.from(parts[3], "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(parts[2], "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Token exchange

export type TokenSet = {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scope: string | null;
  externalUserId: string | null;
};

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const TOKEN_TIMEOUT_MS = 10_000;

async function postToken(
  provider: OAuthProviderId,
  params: Record<string, string>,
  creds: { clientId: string; clientSecret: string },
  fetchImpl: FetchLike,
  now: Date,
): Promise<{ ok: true; tokens: TokenSet } | { ok: false; errorCode: string }> {
  const config = OAUTH_PROVIDERS[provider];
  const body = new URLSearchParams(params);
  const headers: Record<string, string> = {
    "content-type": "application/x-www-form-urlencoded",
    accept: "application/json",
  };
  if (config.clientAuth === "basic") {
    headers.authorization = `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64")}`;
  } else {
    body.set("client_id", creds.clientId);
    body.set("client_secret", creds.clientSecret);
  }
  let response: Response;
  try {
    response = await fetchImpl(config.tokenUrl, {
      method: "POST",
      headers,
      body: body.toString(),
      redirect: "error",
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, errorCode: "TOKEN_ENDPOINT_UNREACHABLE" };
  }
  if (!response.ok) {
    return { ok: false, errorCode: response.status === 400 || response.status === 401 ? "TOKEN_REJECTED" : "TOKEN_ENDPOINT_ERROR" };
  }
  let json: Record<string, unknown>;
  try {
    json = (await response.json()) as Record<string, unknown>;
  } catch {
    return { ok: false, errorCode: "TOKEN_RESPONSE_INVALID" };
  }
  const accessToken = typeof json.access_token === "string" ? json.access_token : null;
  if (!accessToken) return { ok: false, errorCode: "TOKEN_RESPONSE_INVALID" };
  const expiresIn = typeof json.expires_in === "number" ? json.expires_in : null;
  // Polar returns the user's id as x_user_id with the token.
  const externalUserId =
    typeof json.x_user_id === "number" || typeof json.x_user_id === "string"
      ? String(json.x_user_id)
      : null;
  return {
    ok: true,
    tokens: {
      accessToken,
      refreshToken: typeof json.refresh_token === "string" ? json.refresh_token : null,
      expiresAt: expiresIn ? new Date(now.getTime() + expiresIn * 1000) : null,
      scope: typeof json.scope === "string" ? json.scope : null,
      externalUserId,
    },
  };
}

export function exchangeAuthorizationCode(input: {
  provider: OAuthProviderId;
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetchImpl?: FetchLike;
  now?: Date;
}) {
  return postToken(
    input.provider,
    { grant_type: "authorization_code", code: input.code, redirect_uri: input.redirectUri },
    input,
    input.fetchImpl ?? fetch,
    input.now ?? new Date(),
  );
}

/** WHOOP rotates refresh tokens: the caller must store the new one at once. */
export function refreshAccessToken(input: {
  provider: OAuthProviderId;
  refreshToken: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: FetchLike;
  now?: Date;
}) {
  return postToken(
    input.provider,
    { grant_type: "refresh_token", refresh_token: input.refreshToken, scope: "offline" },
    input,
    input.fetchImpl ?? fetch,
    input.now ?? new Date(),
  );
}
