import type { MetadataRoute } from "next";

function isInviteOnlyBetaHost(): boolean {
  const appEnv = process.env.APP_ENV?.trim().toLowerCase();
  if (appEnv === "preview" || appEnv === "preview_readonly") {
    return true;
  }
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.PREVIEW_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    "";
  if (!siteUrl) return false;
  try {
    const host = new URL(siteUrl).hostname.toLowerCase();
    return (
      host === "beta.athletehouze.com" ||
      host.endsWith(".workers.dev")
    );
  } catch {
    return false;
  }
}

export default function robots(): MetadataRoute.Robots {
  if (isInviteOnlyBetaHost()) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/demo",
        "/ecosystem-demo",
        "/investors",
        "/investor-package",
        "/dashboard/",
        "/founder/",
        "/passport/share/",
        "/privacy/request",
        "/api/",
      ],
    },
  };
}
