import type { SOURCE_ENVIRONMENTS } from "./contract";

export type SourceEnvironment = (typeof SOURCE_ENVIRONMENTS)[number];

/**
 * The environment this receiver runs in, from deployment settings a sender
 * cannot influence. It follows the app's APP_ENV resolution, and a Vercel
 * deployment is production only when the platform also says so.
 */
export function receiverSourceEnvironment(
  env: Record<string, string | undefined> = process.env,
): SourceEnvironment {
  const vercelEnv = env.VERCEL_ENV?.trim().toLowerCase();
  if (vercelEnv && vercelEnv !== "production") return "preview";
  const appEnv =
    env.APP_ENV?.trim() ||
    (env.NODE_ENV === "test" ? "test" : env.NODE_ENV === "production" ? "production" : "local");
  switch (appEnv) {
    case "production":
      return "production";
    case "test":
      return "test";
    case "local":
      return "local";
    case "preview":
    case "preview_readonly":
      return "preview";
    default:
      return "staging";
  }
}

/**
 * A sender's `sourceEnvironment` is a claim. Only a production receiver may
 * store a production claim; any other receiver records its own environment,
 * so a nonproduction delivery can never later count as live.
 */
export function effectiveSourceEnvironment(
  claimed: SourceEnvironment,
  receiver: SourceEnvironment = receiverSourceEnvironment(),
): { stored: SourceEnvironment; capped: boolean } {
  if (claimed === "production" && receiver !== "production") {
    return { stored: receiver, capped: true };
  }
  return { stored: claimed, capped: false };
}
