/**
 * Static internal-link resolution against the App Router file tree.
 *
 * Navigation and footer entries are plain string literals, so a renamed or
 * never-built route only shows up as a 404 at runtime. Resolving them against
 * the real route tree turns that into a check.
 */
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

export interface SourceFile {
  file: string;
  contents: string;
}

export interface DeadLink {
  file: string;
  href: string;
}

/** Route segments that are grouping-only or dynamic. */
const ROUTE_GROUP = /^\(.+\)$/;
const DYNAMIC_SEGMENT = /^\[.+\]$/;
/** `[[...slug]]` also matches the parent path with zero segments. */
const OPTIONAL_CATCH_ALL = /^\[\[\.\.\..+\]\]$/;
const PRIVATE_SEGMENT = /^_/;

/**
 * Walk an App Router directory and return every routable pathname.
 * Dynamic segments become `*` so they can match any concrete value.
 */
export function collectRoutes(appDir: string): Set<string> {
  const routes = new Set<string>();

  const walk = (dir: string, segments: string[]) => {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }

    const hasPage = entries.some((entry) => /^(page|route)\.tsx?$/.test(entry));
    if (hasPage) {
      routes.add(`/${segments.join("/")}` .replace(/\/+$/, "") || "/");
    }

    for (const entry of entries) {
      const full = path.join(dir, entry);
      if (!statSync(full).isDirectory()) continue;
      if (entry === "api" || PRIVATE_SEGMENT.test(entry)) continue;

      if (ROUTE_GROUP.test(entry)) {
        walk(full, segments);
      } else if (OPTIONAL_CATCH_ALL.test(entry)) {
        walk(full, segments);
        walk(full, [...segments, "*"]);
      } else if (DYNAMIC_SEGMENT.test(entry)) {
        walk(full, [...segments, "*"]);
      } else {
        walk(full, [...segments, entry]);
      }
    }
  };

  walk(appDir, []);
  return routes;
}

function normalize(href: string): string {
  const withoutHash = href.split("#")[0]!;
  const withoutQuery = withoutHash.split("?")[0]!;
  if (withoutQuery === "" || withoutQuery === "/") return "/";
  return withoutQuery.replace(/\/+$/, "");
}

/** True when `pathname` is served by one of `routes`, allowing dynamic matches. */
export function routeExists(pathname: string, routes: Set<string>): boolean {
  if (routes.has(pathname)) return true;

  const target = pathname.split("/").filter(Boolean);
  for (const route of routes) {
    const parts = route.split("/").filter(Boolean);
    if (parts.length !== target.length) continue;
    if (parts.every((part, i) => part === "*" || part === target[i])) {
      return true;
    }
  }
  return false;
}

/** Literal internal hrefs, e.g. href="/dashboard/journey". */
const HREF_LITERAL = /href=["'](\/[^"'`$\s]*)["']/g;

export function findDeadInternalLinks(
  sources: SourceFile[],
  routes: Set<string>,
): DeadLink[] {
  const dead: DeadLink[] = [];
  const seen = new Set<string>();

  for (const source of sources) {
    for (const match of source.contents.matchAll(HREF_LITERAL)) {
      const raw = match[1]!;
      // Static files and API routes are not App Router pages.
      if (raw.startsWith("/api/") || raw.startsWith("/assets/")) continue;
      if (/\.[a-z0-9]{2,5}$/i.test(raw)) continue;

      const pathname = normalize(raw);
      if (pathname === "/") continue;
      if (routeExists(pathname, routes)) continue;

      const key = `${source.file}:${pathname}`;
      if (seen.has(key)) continue;
      seen.add(key);
      dead.push({ file: source.file, href: pathname });
    }
  }

  return dead;
}
