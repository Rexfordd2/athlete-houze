"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { shouldPrefetchPublicHref } from "@/lib/navigation/public-prefetch";

type PrefetchSafeLinkProps = ComponentProps<typeof Link>;

function hrefToString(href: PrefetchSafeLinkProps["href"]): string {
  if (typeof href === "string") return href;
  if (
    href &&
    typeof href === "object" &&
    "pathname" in href &&
    typeof href.pathname === "string"
  ) {
    return href.pathname;
  }
  return "";
}

/**
 * Next.js Link that disables RSC prefetch for auth-gated destinations so
 * anonymous public pages do not CORS-fail against Clerk's accounts host.
 * Clicks still navigate; middleware continues to fail closed.
 */
export function PrefetchSafeLink({
  href,
  prefetch,
  ...rest
}: PrefetchSafeLinkProps) {
  const resolved =
    prefetch === undefined
      ? shouldPrefetchPublicHref(hrefToString(href))
      : prefetch;

  return <Link href={href} prefetch={resolved} {...rest} />;
}
