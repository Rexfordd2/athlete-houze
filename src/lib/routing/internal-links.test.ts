import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  collectRoutes,
  findDeadInternalLinks,
  routeExists,
} from "./internal-links";

const repoRoot = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

describe("route resolution", () => {
  const routes = new Set(["/", "/dashboard", "/athletes/*", "/sign-in"]);

  it("matches static routes", () => {
    expect(routeExists("/dashboard", routes)).toBe(true);
  });

  it("matches a dynamic segment against any concrete value", () => {
    expect(routeExists("/athletes/abc123", routes)).toBe(true);
  });

  it("rejects an unknown route", () => {
    expect(routeExists("/does-not-exist", routes)).toBe(false);
  });

  it("does not match a dynamic route with the wrong depth", () => {
    expect(routeExists("/athletes/abc/extra", routes)).toBe(false);
  });

  it("treats an optional catch-all as matching its parent path", () => {
    const appRoutes = collectRoutes(path.join(repoRoot, "src/app"));
    expect(routeExists("/sign-in", appRoutes)).toBe(true);
    expect(routeExists("/sign-up", appRoutes)).toBe(true);
  });
});

describe("dead link detection", () => {
  it("flags an href with no matching route", () => {
    const dead = findDeadInternalLinks(
      [{ file: "Nav.tsx", contents: '<a href="/nowhere">Go</a>' }],
      new Set(["/"]),
    );
    expect(dead).toEqual([{ file: "Nav.tsx", href: "/nowhere" }]);
  });

  it("ignores api routes, static assets, and file paths", () => {
    const dead = findDeadInternalLinks(
      [
        {
          file: "X.tsx",
          contents:
            'href="/api/health" href="/assets/x.png" href="/robots.txt"',
        },
      ],
      new Set(["/"]),
    );
    expect(dead).toEqual([]);
  });

  it("ignores query strings and hashes when resolving", () => {
    const dead = findDeadInternalLinks(
      [{ file: "X.tsx", contents: 'href="/dashboard?tab=a#top"' }],
      new Set(["/", "/dashboard"]),
    );
    expect(dead).toEqual([]);
  });

  it("counts a non-API route handler as a link target", () => {
    const routes = collectRoutes(path.join(repoRoot, "src/app"));
    expect(routes.has("/dashboard/proof-sprint-cases/ledger")).toBe(true);
    expect(routeExists("/dashboard/proof-sprint-cases/missing", routes)).toBe(false);
  });

  it("has no dead internal links anywhere in the app", () => {
    const routes = collectRoutes(path.join(repoRoot, "src/app"));
    const sources = [
      ...walk(path.join(repoRoot, "src/app")),
      ...walk(path.join(repoRoot, "src/components")),
    ].map((file) => ({
      file: path.relative(repoRoot, file),
      contents: readFileSync(file, "utf8"),
    }));

    expect(findDeadInternalLinks(sources, routes)).toEqual([]);
  });
});
