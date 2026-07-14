import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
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
