/**
 * Operator-only re-check of the hand-maintained Football Opportunity Graph rows.
 * Reports resolve status so stale or defunct entries can be removed or downgraded
 * by hand — this script never edits the catalog.
 *
 * Usage: npx tsx scripts/revalidate-opportunity-graph.ts
 */

import {
  CONTACT_LAKE_PREVIEW,
  FOOTBALL_OPPORTUNITY_PREVIEW,
} from "../src/lib/athlete-houze/football-opportunity-graph";

const SOFT_404_MARKERS = [
  "page not found",
  "page cannot be found",
  "404 error",
  "error 404",
  "not found on this server",
];

async function check(url: string) {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(25_000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; AthleteHouzePublicSourceCheck/1.0; +https://athletehouze.com)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    const body = (await res.text()).slice(0, 20_000).toLowerCase();
    const soft = SOFT_404_MARKERS.find((m) => body.includes(m));
    return {
      status: res.status,
      finalUrl: res.url || url,
      soft: soft ?? "",
      bytes: body.length,
    };
  } catch (error) {
    return {
      status: 0,
      finalUrl: url,
      soft: error instanceof Error ? error.name : "error",
      bytes: 0,
    };
  }
}

async function main() {
  const rows = [
    ...FOOTBALL_OPPORTUNITY_PREVIEW,
    ...CONTACT_LAKE_PREVIEW.filter(
      (row) => !FOOTBALL_OPPORTUNITY_PREVIEW.some((base) => base.id === row.id),
    ),
  ];

  for (const row of rows) {
    const result = await check(row.sourceUrl);
    const verdict =
      result.status === 200 && !result.soft
        ? "OK"
        : `FAIL(${result.status || result.soft})`;
    console.log(
      [
        verdict.padEnd(16),
        row.id.padEnd(20),
        row.organizationName.padEnd(42),
        row.sourceUrl,
        result.finalUrl !== row.sourceUrl ? `-> ${result.finalUrl}` : "",
      ].join(" "),
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
