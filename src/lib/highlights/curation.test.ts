import { describe, expect, it } from "vitest";
import {
  REQUESTED_HASHTAGS,
  acceptCandidateUrl,
  buildCandidateEntry,
  candidateIssues,
  formatCoverageReport,
  hashtagKey,
  hashtagsFromPostText,
  highlightCoverageReport,
  parseXOembed,
  parseXSyndication,
  postTextFromOembedHtml,
  tidyCandidateTitle,
} from "./curation";
import { listPublishedHighlights } from "./catalog";
import { requireHighlightSourceUrl } from "./source-url";
import type { CuratedHighlight } from "./schema";

const NOW = new Date("2026-09-07T12:00:00Z");

/**
 * Captured from `publish.twitter.com/oembed` for a post that is in the shipped
 * catalog. Kept verbatim so the parser is tested against the markup X actually
 * returns rather than against a guess at it.
 */
const OEMBED_FIXTURE = {
  url: "https://x.com/AidenCruz77/status/1994242629035257948",
  author_name: "Aiden Cruz 2027 OL",
  author_url: "https://x.com/AidenCruz77",
  html:
    '<blockquote class="twitter-tweet" data-dnt="true"><p lang="en" dir="ltr">' +
    "Junior Season Highlights \uD83C\uDFA5<br><br>-Week 2 Offensive Player of the Week<br>" +
    "-500+ snaps in 9 games (missed 3 due to injury)\u2026 " +
    '<a href="https://t.co/umrllusY6e">pic.twitter.com/umrllusY6e</a></p>&mdash; ' +
    'Aiden Cruz 2027 OL (@AidenCruz77) <a href="https://x.com/AidenCruz77/status/1994242629035257948?ref_src=twsrc%5Etfw">November 28, 2025</a></blockquote>',
  provider_name: "X",
  provider_url: "https://x.com",
  version: "1.0",
};

/** Captured from the embed payload X's widget script requests for that post. */
const SYNDICATION_FIXTURE = {
  __typename: "Tweet",
  created_at: "2025-11-28T03:11:08.000Z",
  entities: {
    hashtags: [],
    media: [
      {
        display_url: "pic.x.com/umrllusY6e",
        expanded_url:
          "https://x.com/AidenCruz77/status/1994242629035257948/video/1",
        url: "https://t.co/umrllusY6e",
      },
    ],
  },
  id_str: "1994242629035257948",
  text: "Junior Season Highlights \uD83C\uDFA5 https://t.co/umrllusY6e",
  mediaDetails: [{ type: "video", video_info: { duration_millis: 495166 } }],
  user: { name: "Aiden Cruz 2027 OL", screen_name: "AidenCruz77" },
};

/** A post carrying the requested tag, shaped exactly like the payload above. */
const TAGGED_SYNDICATION_FIXTURE = {
  created_at: "2025-09-07T16:06:20.000Z",
  entities: {
    hashtags: [
      { text: "Classof27" },
      { text: "HighSchoolFootball" },
      { text: "highschoolfootball" },
    ],
  },
  id_str: "1964721908181835801",
  text: "Check out my week 0-3 highlights #Classof27 #HighSchoolFootball",
  mediaDetails: [{ type: "video", video_info: { duration_millis: 261900 } }],
  user: { name: "Justin Martinez \u201927", screen_name: "justinmarttinez" },
};

describe("reading hashtags off a source post", () => {
  it("keeps the author's casing and collapses repeats", () => {
    expect(
      hashtagsFromPostText("Film is up #D1Bound #d1bound #HighSchoolFootball!"),
    ).toEqual(["#D1Bound", "#HighSchoolFootball"]);
  });

  it("compares tags case-insensitively, because X does", () => {
    expect(hashtagKey("#D1Bound")).toBe(hashtagKey("d1bound"));
  });

  it("recovers the visible post text from oEmbed markup", () => {
    const text = postTextFromOembedHtml(OEMBED_FIXTURE.html);
    expect(text).toContain("Junior Season Highlights");
    expect(text).toContain("Offensive Player of the Week");
    expect(text).not.toContain("<");
    expect(text).not.toContain("blockquote");
  });

  it("reads the author, the text, and the media marker out of oEmbed", () => {
    const parsed = parseXOembed(OEMBED_FIXTURE);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.facts.authorName).toBe("Aiden Cruz 2027 OL");
    expect(parsed.facts.hashtags).toEqual([]);
    // oEmbed shows attached media but never says whether it is film.
    expect(parsed.facts.hasAttachedMedia).toBe(true);
  });

  it("refuses an oEmbed response from anywhere but X", () => {
    const parsed = parseXOembed({ ...OEMBED_FIXTURE, provider_name: "YouTube" });
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.problems.join(" ")).toContain("not X");
  });

  it("establishes native video, duration, and the exact tag list", () => {
    const parsed = parseXSyndication(SYNDICATION_FIXTURE);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.facts.hasNativeVideo).toBe(true);
    expect(parsed.facts.durationSeconds).toBe(495);
    expect(parsed.facts.publishedAt).toBe("2025-11-28");
    expect(parsed.facts.handle).toBe("AidenCruz77");
    expect(parsed.facts.hashtags).toEqual([]);
  });

  it("reports a photo post as carrying no video rather than guessing", () => {
    const parsed = parseXSyndication({
      ...SYNDICATION_FIXTURE,
      mediaDetails: [{ type: "photo" }],
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.facts.hasNativeVideo).toBe(false);
    expect(parsed.facts.durationSeconds).toBeNull();
  });

  it("records a tagged post's tags once, in the casing the author used", () => {
    const parsed = parseXSyndication(TAGGED_SYNDICATION_FIXTURE);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.facts.hashtags).toEqual(["#Classof27", "#HighSchoolFootball"]);
  });
});

describe("importing a candidate a curator supplied", () => {
  const entries = listPublishedHighlights();

  it("refuses a URL no permitted provider serves", () => {
    const result = acceptCandidateUrl("https://youtube.com/watch?v=x", entries);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems.join(" ")).toContain("Not a permitted highlight URL");
  });

  it("refuses a post already in the catalog instead of duplicating it", () => {
    const existing = entries.find((entry) => entry.provider === "x")!;
    const result = acceptCandidateUrl(existing.sourceUrl, entries);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems.join(" ")).toContain(existing.id);
  });

  it("accepts a canonical post and normalizes a tracking URL to it", () => {
    const result = acceptCandidateUrl(
      "https://twitter.com/Davidwise71/status/1993816348359840092?s=20",
      [],
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.facts.canonicalUrl).toBe(
      "https://x.com/Davidwise71/status/1993816348359840092",
    );
  });

  it("drops shortened links and provider media shorthand from a title", () => {
    expect(
      tidyCandidateTitle(
        "Junior Season Highlights pic.twitter.com/abc https://t.co/xyz\nsecond line",
      ),
    ).toBe("Junior Season Highlights");
  });

  function draft(overrides: Partial<CuratedHighlight> = {}): CuratedHighlight {
    const base = buildCandidateEntry({
      id: "x-candidate-entry",
      ref: requireHighlightSourceUrl(
        "https://x.com/justinmarttinez/status/1964721908181835801",
      ),
      title: "Check out my week 0-3 highlights",
      athleteName: "Justin Martinez",
      identityConfidence: "source_account_self_reported",
      publishedAt: "2025-09-07",
      durationSeconds: 262,
      sourceObservedHashtags: ["#Classof27", "#HighSchoolFootball"],
      attributionLabel: "Justin Martinez (@justinmarttinez) on X",
      attributionUrl: "https://x.com/justinmarttinez",
      provenanceNote: "Confirmed through X's own endpoints.",
      checkedAt: "2026-09-07",
    });
    return { ...base, ...overrides };
  }

  it("drafts a publishable entry that claims nothing the source did not state", () => {
    const entry = draft();
    expect(candidateIssues(entry, ["#classof27", "#highschoolfootball"], NOW)).toEqual(
      [],
    );
    // A ranking needs a named publisher, which no provider payload supplies.
    expect(entry.ranking).toBeNull();
    expect(entry.editorialSkillTags).toEqual([]);
    expect(entry.origin).toBe("public_source");
    expect(entry.ownedAthleteId).toBeNull();
  });

  it("refuses a tag that is not on the post it was drafted from", () => {
    const entry = draft({ sourceObservedHashtags: ["#d1bound"] });
    expect(
      candidateIssues(entry, ["#Classof27", "#HighSchoolFootball"], NOW).join(" "),
    ).toContain("is not on the source post");
  });

  it("still applies every catalog rule to a draft", () => {
    expect(
      candidateIssues(draft({ title: "<iframe src=x>" }), [], NOW).join(" "),
    ).toContain("must not store markup");
  });
});

describe("requested-hashtag coverage", () => {
  it("counts coverage per requested tag, case-insensitively", () => {
    const entries = listPublishedHighlights();
    const report = highlightCoverageReport(entries);

    expect(report.requested.map((coverage) => coverage.tag)).toEqual([
      ...REQUESTED_HASHTAGS,
    ]);
    expect(report.usableVideos).toBe(entries.length);

    // Counted from the catalog rather than asserted as a fixed number, so the
    // report cannot drift away from what actually ships.
    for (const coverage of report.requested) {
      const expected = entries.filter((entry) =>
        entry.sourceObservedHashtags.some(
          (tag) => hashtagKey(tag) === hashtagKey(coverage.tag),
        ),
      ).length;
      expect(coverage.usableVideos).toBe(expected);
    }
    expect(report.withAnyObservedHashtag).toBe(
      entries.filter((entry) => entry.sourceObservedHashtags.length > 0).length,
    );
  });

  it("counts a ranking only when a publisher and a date are both recorded", () => {
    const entries = listPublishedHighlights();
    const withRanking = highlightCoverageReport([
      ...entries,
      {
        ...entries[0]!,
        id: "synthetic-ranked",
        ranking: {
          source: "Example Rankings",
          asOf: "2026-08-01",
          label: "State top 25",
          url: null,
        },
      },
      {
        ...entries[0]!,
        id: "synthetic-unsourced",
        ranking: { source: "", asOf: "", label: "Top recruit", url: null },
      },
    ]);
    expect(withRanking.withVerifiedRanking).toBe(1);
  });

  it("excludes hidden, retired, and link-only entries from usable counts", () => {
    const [first] = listPublishedHighlights();
    const report = highlightCoverageReport([
      { ...first!, id: "a", sourceObservedHashtags: ["#D1Bound"] },
      {
        ...first!,
        id: "b",
        editorialStatus: "retired",
        sourceObservedHashtags: ["#d1bound"],
      },
      {
        ...first!,
        id: "c",
        embedMode: "link_only",
        sourceObservedHashtags: ["#d1bound"],
      },
    ]);
    expect(report.usableVideos).toBe(1);
    expect(
      report.requested.find((coverage) => coverage.tag === "#d1bound")?.usableVideos,
    ).toBe(1);
  });

  it("prints a report a reviewer can read without running the app", () => {
    const text = formatCoverageReport(
      highlightCoverageReport(listPublishedHighlights()),
    );
    expect(text).toContain("Usable videos:");
    expect(text).toContain("#highschoolfootball:");
    expect(text).toContain("Entries with verified ranking provenance:");
  });
});
