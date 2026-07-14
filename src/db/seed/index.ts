import "dotenv/config";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

import { db } from "../client";
import { seedDemoAthleteGraph } from "./athlete-graph-demo";
import { seedDemoAthlete } from "./demo-athlete";

async function main() {
  console.log("Seeding Athlete Houze demo data...");
  const result = await seedDemoAthlete(db);
  if (process.env.SEED_ATHLETE_GRAPH === "1") {
    console.log("Seeding demo Athlete Graph progressive fixtures...");
    const graph = await seedDemoAthleteGraph(db, result.athleteId);
    console.log(
      `Athlete Graph demo fixtures: ${graph.observationCount} observations (demo=${graph.demo})`,
    );
  }
  console.log("Seed complete.");
  console.log(`Demo athlete ID: ${result.athleteId}`);
  console.log(`Set DEMO_ATHLETE_ID=${result.athleteId} in .env`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
