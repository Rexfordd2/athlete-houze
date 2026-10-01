/**
 * Preflight for `npm run db:migrate`, wired as the `predb:migrate` hook.
 *
 * Refuses pooled hosts and unconfirmed production targets. Loads env the same
 * way drizzle.config.ts does so it classifies exactly the URL drizzle-kit will
 * use. Prints hostnames only; never the connection string.
 */
import dotenv from "dotenv";
import {
  evaluateMigrationTarget,
  formatMigrationTarget,
} from "@/lib/deployment/migration-target";

// Mirrors drizzle.config.ts load order: shell env wins, then .env.local, then .env.
dotenv.config({ path: ".env.local" });
dotenv.config();

const decision = evaluateMigrationTarget({
  databaseUrl: process.env.DATABASE_URL,
  confirmation: process.env.PRODUCTION_MIGRATION_CONFIRMATION,
  productionHostFingerprint: process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT,
});

if (decision.target) {
  for (const line of formatMigrationTarget(decision.target)) {
    console.log(`  ${line}`);
  }
}

if (!decision.allowed) {
  console.error("\nREFUSING db:migrate");
  for (const reason of decision.reasons) {
    console.error(`  - ${reason}`);
  }
  process.exit(1);
}

console.log("\ndb:migrate target check: PASS");
