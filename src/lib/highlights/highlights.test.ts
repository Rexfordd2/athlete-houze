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
import { highlightCoverageReport } from "./curation";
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

const NOW = new Date("2026-09-07T12:00:00Z");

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
    expect(entries.length).toBeLessThanOrEqual(24);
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

  it("labels a clip as featured film unless a named ranking source and date exist", () => {
    expect(highlightFeatureLabel(baseEntry)).toBe("Featured film");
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

    // No shipped entry carries a ranking claim, so none may say "top recruit".
    for (const entry of listPublishedHighlights()) {
      expect(highlightFeatureLabel(entry)).toBe("Featured film");
    }
  });

  it("records hashtag discovery honestly rather than inventing tags", () => {
    // What the catalog covers is a content question answered by
    // `npm run highlights:verify` against the live posts. What is asserted
    // here is the rule: every recorded tag is a plain tag, and the file says
    // how the tags were found.
    for (const entry of listPublishedHighlights()) {
      for (const tag of entry.sourceObservedHashtags) {
        expect(tag, entry.id).toMatch(/^#[A-Za-z0-9_]{1,60}$/);
      }
    }
    const source = read("src/lib/highlights/curated-highlights.v1.ts");
    expect(source).toContain("Hashtag discovery is not automated");
    expect(source).toContain("#collegerecruit");
  });

  it("reports requested-hashtag and ranking coverage instead of describing it", () => {
    const entries = listPublishedHighlights();
    const report = highlightCoverageReport(entries);

    expect(report.usableVideos).toBe(entries.length);
    expect(report.requested.map((coverage) => coverage.tag)).toEqual([
      "#highschoolfootball",
      "#collegerecruit",
      "#d1bound",
    ]);
    for (const coverage of report.requested) {
      expect(coverage.usableVideos).toBe(
        entries.filter((entry) =>
          entry.sourceObservedHashtags.some(
            (tag) => tag.toLowerCase() === coverage.tag,
          ),
        ).length,
      );
    }
    // Nothing shipped claims a ranking, so nothing may be counted as ranked.
    expect(report.withVerifiedRanking).toBe(0);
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
    const entries = listPublishedHighlights();
    const facets = buildHighlightFacets(entries);
    expect(facets.positions.length).toBeGreaterThan(0);
    expect(facets.gradYears.length).toBeGreaterThan(0);
    expect(facets.sources[0]?.value).toBe(ALL_SOURCES);
    expect(facets.sources.map((option) => option.label)).toContain("Hudl");
    expect(facets.sources.map((option) => option.label)).toContain("X");

    // The hashtag facet is whatever the shipped posts actually carry, so the
    // control appears exactly when there is something to filter by.
    expect(facets.hashtags).toEqual(
      [
        ...new Set(entries.flatMap((entry) => [...entry.sourceObservedHashtags])),
      ].sort((a, b) => a.localeCompare(b)),
    );
    for (const tag of facets.hashtags) {
      const matches = filterHighlights(entries, {
        query: "",
        position: "",
        gradYear: "",
        source: ALL_SOURCES,
        hashtag: tag,
      });
      expect(matches.length, tag).toBeGreaterThan(0);
    }
  });

  it("keeps a hashtag facet usable when a catalog carries tags", () => {
    // Deterministic UI behavior, independent of what the live posts carry.
    const [first, second] = listPublishedHighlights();
    const synthetic = [
      { ...first!, id: "synthetic-a", sourceObservedHashtags: ["#D1Bound"] },
      { ...second!, id: "synthetic-b", sourceObservedHashtags: [] },
    ];
    const facets = buildHighlightFacets(synthetic);
    expect(facets.hashtags).toEqual(["#D1Bound"]);
    expect(
      filterHighlights(synthetic, {
        query: "",
        position: "",
        gradYear: "",
        source: ALL_SOURCES,
        hashtag: "#D1Bound",
      }).map((entry) => entry.id),
    ).toEqual(["synthetic-a"]);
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

  it("resets by clip identity and discards work from a superseded request", () => {
    const library = read("src/components/highlights/HighlightLibrary.tsx");
    const player = read("src/components/highlights/HighlightPlayer.tsx");

    // React resets state at the same position when the key changes, so a new
    // clip cannot inherit the previous clip's phase or rendered widget.
    expect(library).toContain("key={entry.id}");

    // Within one clip, a stale timer or widget promise cannot settle a later
    // request, and only one widget is created per request.
    expect(player).toContain("runRef");
    expect(player).toContain("if (runRef.current !== run) return;");
    expect(player).toContain("renderedRunRef");
    expect(player).toContain("runRef.current += 1");
  });

  it("says the player is ready rather than claiming playback or ownership", () => {
    const player = read("src/components/highlights/HighlightPlayer.tsx");

    expect(player).toContain("player ready. Press play in the player to watch.");
    expect(player).not.toContain("Playing from");
    // Posting an account's film is not a copyright assertion.
    expect(player).toContain("Posted by ${attributionLabel}");
    expect(player).not.toContain("owns this film");
    // The catalog label already ends in "on Hudl" or "on X", so naming the
    // provider again read "… on X on X." next to the video.
    expect(player).not.toContain("${attributionLabel} on ${PROVIDER_NAME");
  });

  it("keeps source access available even when an embed fails silently", () => {
    const player = read("src/components/highlights/HighlightPlayer.tsx");

    // A provider can refuse a private or geo-blocked clip without the iframe
    // ever firing onError, so the source link sits in the row that renders in
    // every phase, next to the factual attribution — not inside the
    // idle-or-failed panel.
    expect(player).toMatch(
      /<OpenAtSource[^/]*\/>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?<p className="text-xs text-muted">\{`Posted by/,
    );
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

  it("puts the player first on a phone and beside a bounded list on a desktop", () => {
    const library = read("src/components/highlights/HighlightLibrary.tsx");

    // Document order is player then list, so a phone opens on film; the
    // desktop grid moves the browse list back to the left column.
    expect(library.indexOf("<HighlightDetail")).toBeLessThan(
      library.indexOf("<HighlightReel"),
    );
    expect(library).toContain("order-1 lg:order-2");
    expect(library).toContain("order-2");
    expect(library).toContain("lg:order-1");

    // The desktop browse list scrolls inside its own bounds; nothing nests a
    // scroller at phone widths.
    expect(library).toContain("lg:overflow-y-auto");
    expect(library).not.toMatch(/(?<!lg:)overflow-x-hidden/);

    // Selecting a reel moves the viewport and focus onto the player heading.
    expect(library).toContain("hash: PLAYER_ANCHOR");
    expect(library).toContain("id={PLAYER_ANCHOR}");
    expect(library).toContain("tabIndex={-1}");
    expect(library).toContain("scroll-mt-20");
  });

  it("corrects the fragment scroll a smooth root animation settles short of", () => {
    const library = read("src/components/highlights/HighlightLibrary.tsx");
    const focus = read("src/components/highlights/HighlightPlayerFocus.tsx");

    expect(library).toContain("<HighlightPlayerFocus");
    expect(library).toContain("anchorId={PLAYER_ANCHOR}");

    // Only a change of clip moves the page: the first render belongs to the
    // browser, and a heading already in view is left where it is.
    expect(focus).toContain("if (previous === null || previous === clipId) return;");
    expect(focus).toContain("box.top < 0 || box.bottom > window.innerHeight");

    // Instant, because an animation in flight would otherwise finish last.
    expect(focus).toContain('behavior: "instant"');
    expect(focus).toContain("focus({ preventScroll: true })");
  });

  it("leads each reel with film art, position, class, source, and duration", () => {
    const library = read("src/components/highlights/HighlightLibrary.tsx");

    expect(library).toContain("ReelArt");
    expect(library).toContain("formatHighlightDuration");
    expect(library).toContain("Class of");
    expect(library).toContain("HIGHLIGHT_PROVIDER_LABELS[entry.provider]");
    // Provenance detail is available but does not wall off the film.
    expect(library).toContain("How this clip was checked");
    expect(library).toContain("<details");
  });

  it("keeps implementation constraints out of the customer filter toolbar", () => {
    const filters = read("src/components/highlights/HighlightFilters.tsx");

    expect(filters).not.toMatch(/API credential/i);
    expect(filters).not.toMatch(/login/i);
    expect(filters).not.toMatch(/no hashtag filter is shown/i);
    // The constraint itself is recorded where maintainers look for it.
    const doc = read("docs/HIGHLIGHT_LIBRARY_MAINTENANCE.md");
    expect(doc).toMatch(/X API credential/);
    expect(doc).toContain("#d1bound");
  });

  it("exposes no upload or submission call to action for owned film", () => {
    const library = read("src/components/highlights/HighlightLibrary.tsx");
    const filters = read("src/components/highlights/HighlightFilters.tsx");
    for (const source of [library, filters]) {
      expect(source).not.toMatch(/upload|submit your|add your (?:clip|film)/i);
    }
    // The schema still reserves owned film for a real publication path.
    expect(read("src/lib/highlights/schema.ts")).toContain("athlete_houze_film");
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
