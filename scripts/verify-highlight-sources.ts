#!/usr/bin/env tsx
/**
 * Source verification and candidate import for the Highlight Library.
 *
 * Two jobs, both done against the providers themselves rather than against
 * notes in the repository:
 *
 *   npm run highlights:verify
 *     Re-checks every published entry. Hudl reels must still serve their page
 *     and their embed player; X posts must still be public, must still carry
 *     native video, and must still carry exactly the hashtags the catalog
 *     records. Exits non-zero on any mismatch, so a clip that went private or
 *     a hashtag list that drifted fails the check instead of ageing quietly.
 *
 *   npm run highlights:verify -- --candidate https://x.com/<handle>/status/<id>
 *     Verifies one canonical post a curator supplied by hand and prints a
 *     draft catalog entry with only the facts the provider stated. Discovery
 *     stays a human step: X hashtag search is behind a login wall and this
 *     project has no X API credential, so a candidate must be handed to this
 *     script, never harvested by it.
 *
 * Endpoints used, and only at curation time:
 *   - `publish.twitter.com/oembed` — X's documented embed endpoint. Proves the
 *     post exists and is public, and returns the author and the post text.
 *   - `cdn.syndication.twimg.com/tweet-result` — the embed payload X's own
 *     widget script requests. oEmbed cannot tell a photo from a video, so this
 *     is what establishes playable film and its duration.
 *   - `hudl.com/video/...` and `hudl.com/embed/video/...` — the reel page and
 *     the documented embed player. Hudl publishes no oEmbed endpoint.
 *
 * No media file is downloaded, no media URL is stored, and nothing here runs
 * at request time.
 */
import {
  acceptCandidateUrl,
  buildCandidateEntry,
  candidateIssues,
  formatCoverageReport,
  hashtagKey,
  highlightCoverageReport,
  parseXOembed,
  parseXSyndication,
  tidyCandidateTitle,
  type XSyndicationFacts,
} from "@/lib/highlights/curation";
import {
  curatedHighlightCatalog,
  highlightSourceRef,
  listPublishedHighlights,
} from "@/lib/highlights/catalog";
import type { CuratedHighlight } from "@/lib/highlights/schema";
import { highlightAccountUrl } from "@/lib/highlights/source-url";

const TIMEOUT_MS = 30_000;

/** The token X's widget derives from a status id; the endpoint expects one. */
function syndicationToken(statusId: string): string {
  return ((Number(statusId) / 1e15) * Math.PI)
    .toString(36)
    .replace(/(0+|\.)/g, "");
}

async function fetchText(url: string): Promise<{ status: number; body: string }> {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: "*/*" },
  });
  return { status: response.status, body: await response.text() };
}

async function fetchJson(url: string): Promise<{ status: number; json: unknown }> {
  const { status, body } = await fetchText(url);
  if (status !== 200) return { status, json: null };
  try {
    return { status, json: JSON.parse(body) as unknown };
  } catch {
    return { status: 0, json: null };
  }
}

async function readXPost(
  handle: string,
  statusId: string,
): Promise<{ problems: string[]; facts: XSyndicationFacts | null }> {
  const canonical = `https://x.com/${handle}/status/${statusId}`;
  const problems: string[] = [];

  const oembedUrl =
    "https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=" +
    encodeURIComponent(canonical);
  const oembed = await fetchJson(oembedUrl);
  if (oembed.status !== 200) {
    problems.push(`oEmbed returned ${oembed.status}; the post is not publicly visible.`);
  } else {
    const parsed = parseXOembed(oembed.json);
    if (!parsed.ok) problems.push(...parsed.problems);
  }

  const embedUrl =
    `https://cdn.syndication.twimg.com/tweet-result?id=${statusId}&lang=en&token=` +
    syndicationToken(statusId);
  const embed = await fetchJson(embedUrl);
  if (embed.status !== 200) {
    problems.push(`Embed payload returned ${embed.status}.`);
    return { problems, facts: null };
  }
  const parsed = parseXSyndication(embed.json);
  if (!parsed.ok) {
    problems.push(...parsed.problems);
    return { problems, facts: null };
  }
  if (parsed.facts.handle.toLowerCase() !== handle.toLowerCase()) {
    problems.push(
      `Post is authored by @${parsed.facts.handle}, not @${handle}.`,
    );
  }
  if (!parsed.facts.hasNativeVideo) {
    problems.push(
      `Post carries no native video (media: ${
        parsed.facts.mediaTypes.join(", ") || "none"
      }).`,
    );
  }
  return { problems, facts: parsed.facts };
}

async function verifyEntry(entry: CuratedHighlight): Promise<string[]> {
  const problems: string[] = [];
  const ref = highlightSourceRef(entry);

  if (ref.provider === "hudl") {
    const page = await fetchText(ref.canonicalUrl);
    if (page.status !== 200) problems.push(`Reel page returned ${page.status}.`);
    const embed = await fetchText(ref.embedUrl);
    if (embed.status !== 200) problems.push(`Embed player returned ${embed.status}.`);
    return problems;
  }

  const { problems: postProblems, facts } = await readXPost(ref.accountId, ref.videoId);
  problems.push(...postProblems);
  if (!facts) return problems;

  const observed = new Set(facts.hashtags.map(hashtagKey));
  const recorded = new Set(entry.sourceObservedHashtags.map(hashtagKey));
  for (const tag of recorded) {
    if (!observed.has(tag)) problems.push(`Recorded hashtag ${tag} is not on the post.`);
  }
  for (const tag of observed) {
    if (!recorded.has(tag)) problems.push(`Post carries ${tag}, which is not recorded.`);
  }
  if (entry.publishedAt !== null && entry.publishedAt !== facts.publishedAt) {
    problems.push(
      `Recorded publish date ${entry.publishedAt} but the post says ${facts.publishedAt}.`,
    );
  }
  if (
    entry.durationSeconds !== null &&
    facts.durationSeconds !== null &&
    Math.abs(entry.durationSeconds - facts.durationSeconds) > 2
  ) {
    problems.push(
      `Recorded duration ${entry.durationSeconds}s but the post video is ${facts.durationSeconds}s.`,
    );
  }
  return problems;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

async function runCandidate(raw: string): Promise<number> {
  const catalog = curatedHighlightCatalog();
  const accepted = acceptCandidateUrl(raw, catalog.entries);
  if (!accepted.ok) {
    for (const problem of accepted.problems) console.error(`  ✗ ${problem}`);
    return 1;
  }
  const ref = accepted.facts;
  console.log(`Candidate: ${ref.canonicalUrl}`);

  if (ref.provider === "hudl") {
    const page = await fetchText(ref.canonicalUrl);
    const embed = await fetchText(ref.embedUrl);
    console.log(`  reel page: ${page.status}`);
    console.log(`  embed player: ${embed.status}`);
    if (page.status !== 200 || embed.status !== 200) {
      console.error("  ✗ Hudl reel is not publicly playable.");
      return 1;
    }
    console.log(
      "\nHudl states its reel metadata on the page itself. Read athlete name,\n" +
        "school, city, state, class year, positions, title, and duration off that\n" +
        "page and fill them into the draft below; leave anything unstated null.",
    );
  }

  let facts: XSyndicationFacts | null = null;
  if (ref.provider === "x") {
    const post = await readXPost(ref.accountId, ref.videoId);
    for (const problem of post.problems) console.error(`  ✗ ${problem}`);
    if (post.problems.length > 0 || !post.facts) return 1;
    facts = post.facts;
    console.log(`  author: ${facts.authorName} (@${facts.handle})`);
    console.log(`  published: ${facts.publishedAt}`);
    console.log(`  native video: yes (${facts.durationSeconds ?? "unknown"}s)`);
    console.log(
      `  hashtags on the post: ${
        facts.hashtags.length > 0 ? facts.hashtags.join(" ") : "none"
      }`,
    );
  }

  const authorName = facts?.authorName ?? "";
  const draft = buildCandidateEntry({
    id: `${ref.provider}-${slugify(authorName || ref.accountId)}-clip`,
    ref,
    title: tidyCandidateTitle(facts?.postText ?? "REPLACE with the source's own title"),
    athleteName: authorName || null,
    identityConfidence: authorName ? "source_account_self_reported" : "unstated",
    publishedAt: facts?.publishedAt ?? null,
    durationSeconds: facts?.durationSeconds ?? null,
    sourceObservedHashtags: facts?.hashtags ?? [],
    attributionLabel: authorName
      ? `${authorName} (@${ref.accountId}) on X`
      : `@${ref.accountId} on X`,
    attributionUrl: highlightAccountUrl(ref),
    provenanceNote:
      ref.provider === "x"
        ? "Confirmed through X's oEmbed endpoint (the post is public) and the embed payload X's own widget requests (native video attached). Hashtags are exactly those on the post. Author name, position, and class year are whatever the account states about itself."
        : "Confirmed on the Hudl reel page itself and against Hudl's embed player for this reel.",
    checkedAt: today(),
  });

  const issues = candidateIssues(draft, facts?.hashtags ?? [], new Date());
  console.log("\nDraft entry for src/lib/highlights/curated-highlights.v1.ts:\n");
  console.log(JSON.stringify(draft, null, 2));

  if (issues.length > 0) {
    console.error(`\n✗ Draft is not publishable yet (${issues.length}):`);
    for (const issue of issues) console.error(`  ${issue}`);
    console.error(
      "\nFix the draft by hand — every remaining field must come off the source.",
    );
    return 1;
  }

  console.log(
    "\n✓ Draft passes catalog validation. Review it against the source, give it a\n" +
      "  stable id, and paste it into the catalog file.",
  );
  return 0;
}

async function runVerify(): Promise<number> {
  const entries = listPublishedHighlights();
  console.log(`Verifying ${entries.length} published entries against their sources…\n`);

  let failed = 0;
  for (const entry of entries) {
    const problems = await verifyEntry(entry);
    if (problems.length === 0) {
      console.log(`  ✓ ${entry.id}`);
      continue;
    }
    failed += 1;
    console.error(`  ✗ ${entry.id}`);
    for (const problem of problems) console.error(`      ${problem}`);
  }

  console.log(`\n${formatCoverageReport(highlightCoverageReport(entries))}`);

  if (failed > 0) {
    console.error(`\n✗ ${failed} of ${entries.length} entries need attention.`);
    console.error(
      "  Retire or hide an entry whose source is gone; see" +
        " docs/HIGHLIGHT_LIBRARY_MAINTENANCE.md.",
    );
    return 1;
  }
  console.log(`\n✓ All ${entries.length} sources verified on ${today()}.`);
  return 0;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const candidateFlag = args.indexOf("--candidate");
  const code =
    candidateFlag >= 0
      ? await runCandidate(args[candidateFlag + 1] ?? "")
      : await runVerify();
  process.exitCode = code;
}

void main();
