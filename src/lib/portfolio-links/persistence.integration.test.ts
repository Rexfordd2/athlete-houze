/**
 * Non-production persistence for athlete-supplied portfolio links.
 *
 * Runs only against the loopback database `athlete_houze_next_action`.
 * A Neon host, including any production fingerprint, is refused.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { __resetDbClientForTests, getDb } from "@/db/client";
import {
  athletePortfolioConsents,
  athletePortfolioLinks,
  athletes,
  users,
} from "@/db/schema";
import {
  grantPortfolioConsent,
  importPortfolioFact,
  projectPortfolioLinks,
  savePortfolioLink,
  type PortfolioActor,
} from "@/lib/portfolio-links";
import { loadPortfolioState, savePortfolioState } from "./persistence";

const FAMILY_A = {
  userId: "66666666-6666-4666-8666-666666666666",
  athleteId: "77777777-7777-4777-8777-777777777777",
  displayName: "Synthetic Avery Portfolio",
};
const FAMILY_B = {
  userId: "99999999-9999-4999-8999-999999999999",
  athleteId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  displayName: "Synthetic Blake Portfolio",
};
const NOW = new Date("2026-10-12T21:00:00.000Z");
const HUDL = "https://www.hudl.com/video/3/20706114/691a92c4762a2df8434fedf9";
const PROFILE = "https://sportsrecruits.com/athlete/synthetic_avery";

function loopbackDatabase(): boolean {
  const raw = process.env.DATABASE_URL;
  if (process.env.ONE_NEXT_ACTION_DB !== "loopback" || !raw) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.hostname.includes("neon.tech") || url.pathname.includes("neondb")) {
    throw new Error("Refusing a Neon database for this proof.");
  }
  return (
    (url.hostname === "127.0.0.1" || url.hostname === "localhost") &&
    url.pathname === "/athlete_houze_next_action"
  );
}

function avery(): PortfolioActor {
  return {
    userId: FAMILY_A.userId,
    role: "athlete",
    athleteId: FAMILY_A.athleteId,
    authorizedAthleteIds: [FAMILY_A.athleteId],
  };
}

async function ensureTables() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const migration = readFileSync(
    path.join(process.cwd(), "src/db/migrations/0040_athlete_portfolio_links.sql"),
    "utf8",
  );
  for (const statement of migration.split("--> statement-breakpoint")) {
    const trimmed = statement.trim();
    if (trimmed) await sql.unsafe(trimmed);
  }
  await sql.end();
}

async function clearFamilies() {
  const db = getDb();
  for (const athleteId of [FAMILY_A.athleteId, FAMILY_B.athleteId]) {
    await db
      .delete(athletePortfolioLinks)
      .where(eq(athletePortfolioLinks.athleteId, athleteId));
    await db
      .delete(athletePortfolioConsents)
      .where(eq(athletePortfolioConsents.athleteId, athleteId));
    await db.delete(athletes).where(eq(athletes.id, athleteId));
  }
  for (const userId of [FAMILY_A.userId, FAMILY_B.userId]) {
    await db.delete(users).where(eq(users.id, userId));
  }
}

describe.skipIf(!loopbackDatabase())("portfolio link loopback persistence", () => {
  afterAll(async () => {
    if (!loopbackDatabase()) return;
    await clearFamilies();
  });

  it("keeps Avery's links off Blake's record", async () => {
    __resetDbClientForTests();
    await ensureTables();
    await clearFamilies();
    const db = getDb();
    await db.insert(users).values([
      {
        id: FAMILY_A.userId,
        email: "avery.portfolio@example.test",
        fullName: FAMILY_A.displayName,
        role: "athlete",
      },
      {
        id: FAMILY_B.userId,
        email: "blake.portfolio@example.test",
        fullName: FAMILY_B.displayName,
        role: "athlete",
      },
    ]);
    await db.insert(athletes).values([
      {
        id: FAMILY_A.athleteId,
        userId: FAMILY_A.userId,
        gradYear: 2028,
        displayName: FAMILY_A.displayName,
        classification: "high_school",
      },
      {
        id: FAMILY_B.athleteId,
        userId: FAMILY_B.userId,
        gradYear: 2027,
        displayName: FAMILY_B.displayName,
        classification: "high_school",
      },
    ]);

    const granted = grantPortfolioConsent(await loadPortfolioState(FAMILY_A.athleteId), avery(), NOW);
    expect(granted.ok).toBe(true);
    if (!granted.ok) return;
    const hudl = savePortfolioLink(granted.state, {
      actor: avery(),
      rawUrl: HUDL,
      now: NOW,
    });
    expect(hudl.ok).toBe(true);
    if (!hudl.ok) return;
    const profile = savePortfolioLink(hudl.state, {
      actor: avery(),
      rawUrl: PROFILE,
      now: NOW,
    });
    expect(profile.ok).toBe(true);
    if (!profile.ok) return;
    const labeled = importPortfolioFact(profile.state, {
      actor: avery(),
      recordId: hudl.value.id,
      statement: "Junior highlight reel",
      now: NOW,
    });
    expect(labeled.ok).toBe(true);
    if (!labeled.ok) return;
    await savePortfolioState(FAMILY_A.athleteId, labeled.state);

    const reloaded = await loadPortfolioState(FAMILY_A.athleteId);
    const averyView = projectPortfolioLinks(reloaded, avery(), NOW);
    expect(averyView.ok).toBe(true);
    if (!averyView.ok) return;
    expect(averyView.projection.records).toHaveLength(2);
    expect(averyView.projection.records[0]?.relationship).toBe(
      "athlete_authorized_imported_evidence",
    );
    expect(averyView.projection.records[0]?.providerSync).toBe("unavailable_planned");

    const blakeView = projectPortfolioLinks(
      await loadPortfolioState(FAMILY_B.athleteId),
      {
        userId: FAMILY_B.userId,
        role: "athlete",
        athleteId: FAMILY_B.athleteId,
        authorizedAthleteIds: [FAMILY_B.athleteId],
      },
      NOW,
    );
    expect(blakeView.ok).toBe(true);
    if (!blakeView.ok) return;
    expect(blakeView.projection.records).toHaveLength(0);
    expect(JSON.stringify(blakeView.projection)).not.toContain("691a92c4762a2df8434fedf9");

    const intruder = projectPortfolioLinks(reloaded, {
      userId: FAMILY_B.userId,
      role: "athlete",
      athleteId: FAMILY_A.athleteId,
      authorizedAthleteIds: [FAMILY_B.athleteId],
    }, NOW);
    expect(intruder.ok).toBe(false);
  });
});
