import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const API = "https://api.cloudflare.com/client/v4";
const SCRIPT_API_DATE = "2025-08-01";

type WorkerSubdomain = {
  enabled: boolean;
  previews_enabled: boolean;
  preview_url_suffix: string | null;
};

function cloudflareToken(): string {
  const fromEnv = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  const candidates = [
    process.env.WRANGLER_CONFIG_PATH,
    process.env.APPDATA
      ? path.join(process.env.APPDATA, "xdg.config", ".wrangler", "config", "default.toml")
      : undefined,
    process.env.HOME
      ? path.join(process.env.HOME, ".config", ".wrangler", "config", "default.toml")
      : undefined,
    process.env.USERPROFILE
      ? path.join(process.env.USERPROFILE, ".config", ".wrangler", "config", "default.toml")
      : undefined,
  ].filter((file): file is string => Boolean(file));
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const match = readFileSync(file, "utf8").match(/^oauth_token\s*=\s*"([^"]+)"/m);
    if (match?.[1]) return match[1];
  }
  throw new Error("Cloudflare credentials are not available for preview URL setup.");
}

async function cloudflare<T>(token: string, urlPath: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${urlPath}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const payload = (await response.json()) as {
    success?: boolean;
    errors?: Array<{ message?: string }>;
    result?: T;
  };
  if (!response.ok || payload.success === false) {
    const message = payload.errors?.map((error) => error.message).filter(Boolean).join("; ");
    throw new Error(
      `Cloudflare API ${urlPath} failed (${response.status})${message ? `: ${message}` : ""}`,
    );
  }
  return payload.result as T;
}

async function accountId(token: string): Promise<string> {
  const configured = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  if (configured) return configured;
  const accounts = await cloudflare<Array<{ id: string }>>(token, "/accounts?per_page=5");
  if (accounts.length !== 1) {
    throw new Error("Set CLOUDFLARE_ACCOUNT_ID. More than one Cloudflare account is visible.");
  }
  return accounts[0].id;
}

/**
 * Version preview URLs are extra hostnames. Enabling them does not move
 * production traffic. `wrangler versions upload` does not apply this setting.
 */
export async function ensureWorkerPreviewUrls(scriptName: string): Promise<WorkerSubdomain> {
  const token = cloudflareToken();
  const account = await accountId(token);
  const worker = await cloudflare<{
    subdomain?: {
      enabled?: boolean;
      previews_enabled?: boolean;
      preview_url_suffix?: string;
    };
  }>(token, `/accounts/${account}/workers/workers/${scriptName}`);
  const before = worker.subdomain ?? {};
  if (before.enabled === true && before.previews_enabled === true && before.preview_url_suffix) {
    console.log("Worker preview URLs are already enabled.");
    return {
      enabled: true,
      previews_enabled: true,
      preview_url_suffix: before.preview_url_suffix,
    };
  }
  const after = await cloudflare<{
    enabled?: boolean;
    previews_enabled?: boolean;
    preview_url_suffix?: string;
  }>(token, `/accounts/${account}/workers/scripts/${scriptName}/subdomain`, {
    method: "POST",
    headers: { "Cloudflare-Workers-Script-Api-Date": SCRIPT_API_DATE },
    body: JSON.stringify({ enabled: true, previews_enabled: true }),
  });
  if (after.previews_enabled !== true || !after.preview_url_suffix) {
    throw new Error("Cloudflare did not enable Worker version preview URLs.");
  }
  console.log("Enabled Worker version preview URLs without changing production traffic.");
  return {
    enabled: after.enabled === true,
    previews_enabled: true,
    preview_url_suffix: after.preview_url_suffix,
  };
}

export function versionPreviewUrl(versionId: string, previewUrlSuffix: string): string {
  return `https://${versionId.slice(0, 8)}${previewUrlSuffix}`;
}
