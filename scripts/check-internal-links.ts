#!/usr/bin/env tsx
/**
 * Static internal-link check.
 *
 * Collects every literal internal href in the app and component tree and
 * confirms a matching App Router page exists. Catches navigation and footer
 * entries that point at routes which were renamed or never built.
 *
 *   npm run check:links
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { collectRoutes, findDeadInternalLinks } from "@/lib/routing/internal-links";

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

const repoRoot = process.cwd();
const appDir = path.join(repoRoot, "src/app");

const routes = collectRoutes(appDir);
const sources = [
  ...walk(path.join(repoRoot, "src/app")),
  ...walk(path.join(repoRoot, "src/components")),
].map((file) => ({
  file: path.relative(repoRoot, file),
  contents: readFileSync(file, "utf8"),
}));

const dead = findDeadInternalLinks(sources, routes);

console.log(`Known routes: ${routes.size}`);
console.log(`Files scanned: ${sources.length}`);

if (dead.length > 0) {
  console.error(`\n✗ Dead internal links (${dead.length}):`);
  for (const link of dead) {
    console.error(`  ${link.href}  <- ${link.file}`);
  }
  process.exit(1);
}

console.log("\n✓ No dead internal links");
