#!/usr/bin/env tsx
/**
 * Safe clean of generated OpenNext output only.
 *
 * Removes `.open-next` so the next production build is traced from scratch.
 * Deliberately does not touch `.next`, `.wrangler`, `.data`, `node_modules`,
 * source, or any environment file.
 */
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { OPEN_NEXT_DIR } from "@/lib/deployment/artifact-guard";

const target = path.join(process.cwd(), OPEN_NEXT_DIR);

if (!existsSync(target)) {
  console.log(`${OPEN_NEXT_DIR} already absent — nothing to clean.`);
  process.exit(0);
}

rmSync(target, { recursive: true, force: true });
console.log(`✓ Removed ${OPEN_NEXT_DIR}`);
