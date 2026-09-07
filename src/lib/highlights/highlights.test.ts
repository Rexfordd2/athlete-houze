import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALL_SOURCES,
  buildHighlightFacets,
  curatedHighlightCatalog,
  filterHighlights,
  findPublishedHighlight,
  highlightCatalogIssues,
  highlightLibraryHref,
  highlightSourceRef,
  listPublishedHighlights,
  resolveHighlightFilters,
} from "./catalog";
import {
  highlightFeatureLabel,
  validateCuratedHighlight,
  type CuratedHighlight,
} from "./schema";
import { parseHighlightSourceUrl } from "./source-url";

const rootDir = process.cwd();

function read(relative: string): string {
  return readFileSync(path.join(rootDir, relative), "utf8");
}

const baseEntry: CuratedHighlight = {
  id: "hudl-test-entry",
  origin: "public_source",
  ownedAthleteId: null,
  provider: "hudl",
  sourceUrl: "https://www.hudl.com/video/3/20706114/691a92c4762a2df8434fedf9",
  providerAccountId: "20706114",
  providerVideoId: "691a92c4762a2df8434fedf9",
  title: "Junior season film",
  athleteName: "Test Athlete",
  identityConfidence: "source_page_metadata",
  school: "Test High School",
  city: "Testville",
  state: "OK",
  gradYear: 2027,
  positions: ["QB"],
  publishedAt: "2026-04-01",
  filmSeasonLabel: "Jr. Season",
  durationSeconds: 374,
  sourceObservedHashtags: [],
  editorialSkillTags: [],
  attributionLabel: "Test Athlete on Hudl",
  attributionUrl: "https://www.hudl.com/profile/20706114",
  embedMode: "official_embed",
  checkedAt: "2026-09-06",
  editorialStatus: "published",
  ranking: null,
  provenanceNote: "Confirmed against the source page.",
};

const NOW = new Date("2026-09-06T12:00:00Z");

describe("highlight source URL validation", () => {
  it("accepts the exact permitted Hudl reel shape and rebuilds both URLs", () => {
    const parsed = parseHighlightSourceUrl(
      "https://www.hudl.com/video/3/20706114/691A92C4762A2DF8434FEDF9?utm_source=x#t=30",
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.ref.provider).toBe("hudl");
    expect(parsed.ref.accountId).toBe("20706114");
    expect(parsed.ref.videoId).toBe("691a92c4762a2df8434fedf9");
    // Query and fragment are discarded, so no redirect payload survives.
    expect(parsed.ref.canonicalUrl).toBe(
      "https://www.hudl.com/video/3/20706114/691a92c4762a2df8434fedf9",
    );
    expect(parsed.ref.embedUrl).toBe(
      "https://www.hudl.com/embed/video/3/20706114/691a92c4762a2df8434fedf9",
    );
  });

  it("accepts x.com and twitter.com status URLs and canonicalizes to x.com", () => {
    for (const host of ["x.com", "www.x.com", "twitter.com", "www.twitter.com"]) {
      const parsed = parseHighlightSourceUrl(
        `https://${host}/FrankJohns56/status/2023606751535526394?s=20`,
      );
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      expect(parsed.ref.provider).toBe("x");
      expect(parsed.ref.canonicalUrl).toBe(
        "https://x.com/FrankJohns56/status/2023606751535526394",
      );
      // X has no static embed document; its widget renders from the id.
      expect(parsed.ref.embedUrl).toBeNull();
    }
  });

  it("rejects unsafe schemes, credentials, ports, and address literals", () => {
    const cases: Array<[string, string]> = [
      ["http://www.hudl.com/video/3/1/691a92c4762a2df8434fedf9", "scheme_not_https"],
      ["javascript:alert(1)", "scheme_not_https"],
      ["data:text/html,<script>", "scheme_not_https"],
      ["//www.hudl.com/video/3/1/691a92c4762a2df8434fedf9", "not_a_url"],
      ["www.hudl.com/video/3/1/691a92c4762a2df8434fedf9", "not_a_url"],
      [
        "https://user:pw@www.hudl.com/video/3/1/691a92c4762a2df8434fedf9",
        "credentials_in_url",
      ],
      ["https://www.hudl.com:8443/video/3/1/691a92c4762a2df8434fedf9", "explicit_port"],
      ["https://127.0.0.1/video/3/1/691a92c4762a2df8434fedf9", "host_is_address"],
      ["https://10.0.0.5/video/3/1/691a92c4762a2df8434fedf9", "host_is_address"],
      ["https://localhost/video/3/1/691a92c4762a2df8434fedf9", "host_is_address"],
    ];
    for (const [url, reason] of cases) {
      const parsed = parseHighlightSourceUrl(url);
      expect(parsed.ok, url).toBe(false);
      if (parsed.ok) continue;
      expect(parsed.reason, url).toBe(reason);
    }
  });

  it("rejects lookalike hosts rather than matching a suffix", () => {
    for (const host of [
      "hudl.com.attacker.example",
      "wwwhudl.com",
      "my-hudl.com",
      "x.com.attacker.example",
      "xn--x-9ja.com",
      "hudl.com.x.com.attacker.example",
      "video.hudl.com",
    ]) {
      const parsed = parseHighlightSourceUrl(
        `https://${host}/video/3/20706114/691a92c4762a2df8434fedf9`,
      );
      expect(parsed.ok, host).toBe(false);
      if (parsed.ok) continue;
      expect(parsed.reason, host).toBe("host_not_permitted");
    }
  });

  it("rejects other provider paths, including X surfaces that look like handles", () => {
    const rejected = [
      "https://www.hudl.com/video/4/20706114/691a92c4762a2df8434fedf9",
      "https://www.hudl.com/embed/video/3/20706114/691a92c4762a2df8434fedf9",
      "https://www.hudl.com/profile/20706114",
      "https://www.hudl.com/video/3/20706114",
      "https://www.hudl.com/video/3/20706114/691a92c4762a2df8434fedf9/extra",
      "https://x.com/i/status/2023606751535526394",
      "https://x.com/search?q=%23d1bound",
      "https://x.com/FrankJohns56/statuses/2023606751535526394",
      "https://x.com/FrankJohns56",
    ];
    for (const url of rejected) {
      expect(parseHighlightSourceUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects non-numeric and malformed provider ids", () => {
    for (const url of [
      "https://www.hudl.com/video/3/abc/691a92c4762a2df8434fedf9",
      "https://www.hudl.com/video/3/20706114/not-a-hex-id",
      "https://www.hudl.com/video/3/0/691a92c4762a2df8434fedf9",
      "https://x.com/FrankJohns56/status/abc",
      "https://x.com/a-handle-with-dashes/status/2023606751535526394",
    ]) {
      const parsed = parseHighlightSourceUrl(url);
      expect(parsed.ok, url).toBe(false);
      if (parsed.ok) continue;
      expect(["id_not_permitted", "path_not_permitted"], url).toContain(parsed.reason);
    }
  });
});

describe("curated highlight entry rules", () => {
  it("the shipped catalog validates with no issues", () => {
    expect(highlightCatalogIssues(NOW)).toEqual([]);
  });

  it("ships a curated set inside the intended range, from both permitted sources", () => {
    const entries = listPublishedHighlights();
    expect(entries.length).toBeGreaterThanOrEqual(12);
    expect(entries.length).toBeLessThanOrEqual(18);
    const providers = new Set(entries.map((entry) => entry.provider));
    expect(providers).toEqual(new Set(["hudl", "x"]));
  });

  it("stores no markup and no direct media URL anywhere in the catalog file", () => {
    const source = read("src/lib/highlights/curated-highlights.v1.ts");
    expect(source).not.toMatch(/<iframe|<blockquote|<script/i);
    expect(source).not.toMatch(/\.mp4|\.m3u8|v[a-z]\.hudl\.com|video\.twimg\.com/i);
  });

  it("refuses stored provider markup", () => {
    const issues = validateCuratedHighlight(
      { ...baseEntry, title: "<iframe src=x>" },
      NOW,
    );
    expect(issues.join(" ")).toContain("must not store markup");
  });

  it("refuses a scraped media URL as an entry field", () => {
    const issues = validateCuratedHighlight(
      {
        ...baseEntry,
        attributionUrl: "https://vg.hudl.com/p-highlights/User/1/2/abc_720.mp4",
      },
      NOW,
    );
    expect(issues.join(" ")).toContain("must not store direct media URLs");
  });

  it("refuses a ranking claim with no named ranking source", () => {
    const issues = validateCuratedHighlight(
      { ...baseEntry, editorialSkillTags: ["Top 100 recruit"] },
      NOW,
    );
    expect(issues.join(" ")).toContain("no named ranking source");
  });

  it("refuses a hashtag dressed up as an offer or commitment", () => {
    const issues = validateCuratedHighlight(
      { ...baseEntry, sourceObservedHashtags: ["#Committed"] },
      NOW,
    );
    expect(issues.join(" ")).toContain("a hashtag cannot establish");
  });

  it("refuses a non-canonical or mismatched source URL", () => {
    expect(
      validateCuratedHighlight(
        {
          ...baseEntry,
          sourceUrl:
            "https://hudl.com/video/3/20706114/691a92c4762a2df8434fedf9",
        },
        NOW,
      ).join(" "),
    ).toContain("not canonical");

    expect(
      validateCuratedHighlight({ ...baseEntry, providerVideoId: "wrong" }, NOW).join(" "),
    ).toContain("providerVideoId does not match");

    expect(
      validateCuratedHighlight({ ...baseEntry, provider: "x" }, NOW).join(" "),
    ).toContain("is a hudl URL");
  });

  it("keeps the reserved owned-film discriminator honest", () => {
    expect(
      validateCuratedHighlight(
        { ...baseEntry, origin: "athlete_houze_film", ownedAthleteId: null },
        NOW,
      ).join(" "),
    ).toContain("owned film must reference the athlete record");

    expect(
      validateCuratedHighlight({ ...baseEntry, ownedAthleteId: "athlete-1" }, NOW).join(
        " ",
      ),
    ).toContain("must not reference an owned athlete");

    // Nothing shipped today claims to be athlete-owned film.
    for (const entry of curatedHighlightCatalog().entries) {
      expect(entry.origin).toBe("public_source");
      expect(entry.ownedAthleteId).toBeNull();
    }
  });

  it("refuses verification dates in the future", () => {
    expect(
      validateCuratedHighlight({ ...baseEntry, checkedAt: "2099-01-01" }, NOW).join(" "),
    ).toContain("in the future");
  });

  it("labels a clip as featured unless a named ranking source and date exist", () => {
    expect(highlightFeatureLabel(baseEntry)).toBe("Featured highlight");
    expect(
      highlightFeatureLabel({
        ...baseEntry,
        ranking: {
          source: "Example Rankings",
          asOf: "2026-08-01",
          label: "State top 25",
          url: null,
        },
      }),
    ).toBe("State top 25 — Example Rankings, 2026-08-01");

    // No shipped entry carries a ranking claim.
    for (const entry of listPublishedHighlights()) {
      expect(highlightFeatureLabel(entry)).toBe("Featured highlight");
    }
  });

  it("records hashtag discovery honestly rather than inventing tags", () => {
    for (const entry of listPublishedHighlights()) {
      expect(entry.sourceObservedHashtags).toEqual([]);
    }
    const source = read("src/lib/highlights/curated-highlights.v1.ts");
    expect(source).toContain("No hashtag-sourced discovery");
  });

  it("every published entry reparses to a permitted provider reference", () => {
    for (const entry of listPublishedHighlights()) {
      const ref = highlightSourceRef(entry);
      expect(ref.provider).toBe(entry.provider);
      if (ref.provider === "hudl") {
        expect(ref.embedUrl).toContain("https://www.hudl.com/embed/video/3/");
      } else {
        expect(ref.embedUrl).toBeNull();
      }
    }
  });
});

describe("highlight library filtering", () => {
  it("filters by position, class, source, and free text", () => {
    const entries = listPublishedHighlights();

    const quarterbacks = filterHighlights(entries, {
      query: "",
      position: "QB",
      gradYear: "",
      source: ALL_SOURCES,
      hashtag: "",
    });
    expect(quarterbacks.length).toBeGreaterThan(0);
    for (const entry of quarterbacks) expect(entry.positions).toContain("QB");

    const xOnly = filterHighlights(entries, {
      query: "",
      position: "",
      gradYear: "",
      source: "x",
      hashtag: "",
    });
    expect(xOnly.length).toBeGreaterThan(0);
    for (const entry of xOnly) expect(entry.provider).toBe("x");

    const classOf2026 = filterHighlights(entries, {
      query: "",
      position: "",
      gradYear: "2026",
      source: ALL_SOURCES,
      hashtag: "",
    });
    for (const entry of classOf2026) expect(entry.gradYear).toBe(2026);

    const bySchool = filterHighlights(entries, {
      query: "edmond north",
      position: "",
      gradYear: "",
      source: ALL_SOURCES,
      hashtag: "",
    });
    expect(bySchool.map((entry) => entry.athleteName)).toContain("Chauncey Cravens");
  });

  it("sorts newest film first and keeps undated entries last", () => {
    const results = filterHighlights(listPublishedHighlights(), {
      query: "",
      position: "",
      gradYear: "",
      source: ALL_SOURCES,
      hashtag: "",
    });
    const dated = results
      .map((entry) => entry.publishedAt)
      .filter((value): value is string => value !== null);
    expect([...dated].sort().reverse()).toEqual(dated);
  });

  it("drops unknown filter values instead of erroring", () => {
    const filters = resolveHighlightFilters({
      position: "NOT_A_POSITION",
      class: "1899",
      source: "youtube",
      tag: "#nope",
      q: "  wr  ",
    });
    expect(filters.position).toBe("");
    expect(filters.gradYear).toBe("");
    expect(filters.source).toBe(ALL_SOURCES);
    expect(filters.hashtag).toBe("");
    expect(filters.query).toBe("wr");
  });

  it("only offers facets that have values, so no filter control is dead", () => {
    const facets = buildHighlightFacets(listPublishedHighlights());
    expect(facets.positions.length).toBeGreaterThan(0);
    expect(facets.gradYears.length).toBeGreaterThan(0);
    expect(facets.sources[0]?.value).toBe(ALL_SOURCES);
    expect(facets.sources.map((option) => option.label)).toContain("Hudl");
    expect(facets.sources.map((option) => option.label)).toContain("X");
    // Nothing curated carries a hashtag today, so the control is not rendered.
    expect(facets.hashtags).toEqual([]);
  });

  it("keeps filters in the shareable clip URL", () => {
    expect(
      highlightLibraryHref(
        {
          query: "wr",
          position: "WR",
          gradYear: "2027",
          source: "hudl",
          hashtag: "",
        },
        { clipId: "hudl-tre-moore-full-season" },
      ),
    ).toBe(
      "/dashboard/highlights?q=wr&position=WR&class=2027&source=hudl&clip=hudl-tre-moore-full-season",
    );

    expect(
      highlightLibraryHref({
        query: "",
        position: "",
        gradYear: "",
        source: ALL_SOURCES,
        hashtag: "",
      }),
    ).toBe("/dashboard/highlights");
  });

  it("an unknown or retired clip id resolves to nothing, never to another athlete", () => {
    expect(findPublishedHighlight("does-not-exist")).toBeNull();
    expect(findPublishedHighlight("")).toBeNull();
    expect(findPublishedHighlight(null)).toBeNull();
  });
});

describe("highlight library surface", () => {
  it("loads embeds on interaction with a single active player and a source fallback", () => {
    const player = read("src/components/highlights/HighlightPlayer.tsx");

    // Nothing third-party is requested until the viewer asks for it.
    expect(player).toContain('useState<Phase>("idle")');
    expect(player).toContain("Load ${PROVIDER_NAME[provider]} player");
    expect(player).toContain('phase === "idle" || phase === "failed"');

    // The X widget script loads once, lazily, and only after that request.
    expect(player).toContain('id="x-widgets"');
    expect(player).toContain('strategy="lazyOnload"');
    expect(player).toContain("https://platform.twitter.com/widgets.js");
    expect(player).toContain('provider === "x" && phase === "loading"');

    // Official players only: no MP4, no rehosting, no stored provider markup.
    expect(player).not.toMatch(/\.mp4|\.m3u8|<video/i);
    expect(player).not.toContain("dangerouslySetInnerHTML");

    // Declining, failing, and timing out all end at the source link.
    expect(player).toContain("EMBED_TIMEOUT_MS");
    expect(player).toContain("did not load");
    expect(player).toContain('rel="noopener noreferrer nofollow"');
    expect(player).toContain("Try loading again");

    // Accessible player detail.
    expect(player).toContain("title={`${title}");
    expect(player).toContain('aria-live="polite"');
    expect(player).toContain("min-h-11");
  });

  it("filters and results lead the page, and the library needs no athlete data", () => {
    const page = read("src/app/dashboard/highlights/page.tsx");
    const library = read("src/components/highlights/HighlightLibrary.tsx");

    expect(page).toContain('export const dynamic = "force-dynamic"');
    expect(page).toContain("resolveHighlightFilters");
    // Curated public film: no athlete record, session, or database read.
    expect(page).not.toContain("requirePageAthleteAccess");
    expect(page).not.toContain("DEMO_ATHLETE_ID");
    expect(page).not.toMatch(/from "@\/db\//);

    // One H1, filters above the results, and a link-driven selection.
    expect(library.match(/<h1/g)?.length).toBe(1);
    expect(library.indexOf("HighlightFilters")).toBeLessThan(
      library.indexOf("highlight-results-heading"),
    );
    expect(library).toContain("clipId: entry.id");
    expect(library).toContain("no longer in the library");
  });

  it("adds no remote image host and no relaxed embed policy", () => {
    const config = read("next.config.ts");
    expect(config).not.toContain("remotePatterns");
    expect(config).not.toContain("images:");
    // Neither component reaches for a remote thumbnail host.
    for (const relative of [
      "src/components/highlights/HighlightLibrary.tsx",
      "src/components/highlights/HighlightPlayer.tsx",
      "src/components/highlights/HighlightFilters.tsx",
    ]) {
      expect(read(relative)).not.toContain("next/image");
    }
  });

  it("the route is behind the authenticated dashboard boundary", () => {
    expect(read("src/middleware.ts")).toContain('"/dashboard/highlights(.*)"');
  });

  it("ships the maintenance procedure for removing unavailable clips", () => {
    const doc = read("docs/HIGHLIGHT_LIBRARY_MAINTENANCE.md");
    expect(doc).toContain("retired");
    expect(doc).toMatch(/takedown/i);
    expect(doc).toMatch(/recheck/i);
  });
});
