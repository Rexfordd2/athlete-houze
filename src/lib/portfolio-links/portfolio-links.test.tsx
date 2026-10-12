import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PortfolioLinksPanel } from "@/components/portfolio-links/PortfolioLinksPanel";
import { parseHighlightSourceUrl } from "@/lib/highlights/source-url";
import { INTEGRATION_PROVIDERS } from "@/lib/integrations/registry";
import {
  assessImportedStatement,
  createIdFactory,
  emptyPortfolioState,
  grantPortfolioConsent,
  importPortfolioFact,
  markPortfolioLinkBroken,
  missingPortfolioActionAnswers,
  parsePortfolioUrl,
  portfolioProviderSync,
  projectPortfolioLinks,
  removePortfolioLink,
  revokePortfolioConsent,
  savePortfolioLink,
  syntheticAveryActor,
  syntheticBlakeActor,
  syntheticOtherFamilyActor,
  syntheticPortfolioState,
  SYNTHETIC_AVERY,
  SYNTHETIC_BLAKE,
  SYNTHETIC_HUDL_EMBED_URL,
  SYNTHETIC_HUDL_FILM_URL,
  SYNTHETIC_PORTFOLIO_NOW,
  SYNTHETIC_SPORTSRECRUITS_URL,
  type PortfolioActor,
  type PortfolioLinkState,
} from "@/lib/portfolio-links";

const NOW = SYNTHETIC_PORTFOLIO_NOW;
const STALE_THEN = new Date("2026-08-01T00:00:00.000Z");

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

function actor(overrides: Partial<PortfolioActor> = {}): PortfolioActor {
  return { ...syntheticAveryActor(), ...overrides };
}

function consented(now = NOW): PortfolioLinkState {
  const granted = grantPortfolioConsent(emptyPortfolioState(), actor(), now);
  if (!granted.ok) throw new Error(granted.detail);
  return granted.state;
}

function savedHudl(state = consented(), now = NOW) {
  return savePortfolioLink(state, {
    actor: actor(),
    rawUrl: SYNTHETIC_HUDL_FILM_URL,
    now,
    ids: createIdFactory("hudl"),
  });
}

describe("portfolio URL parsing", () => {
  it("stores a Hudl video link and an embed link as the same canonical URL", () => {
    const video = parsePortfolioUrl(
      `${SYNTHETIC_HUDL_FILM_URL}?redirect=https://evil.test&utm_source=mail#t=12`,
    );
    const embed = parsePortfolioUrl(SYNTHETIC_HUDL_EMBED_URL);
    expect(video.ok && embed.ok).toBe(true);
    if (!video.ok || !embed.ok) return;
    expect(video.link.canonicalUrl).toBe(SYNTHETIC_HUDL_FILM_URL);
    expect(embed.link.canonicalUrl).toBe(video.link.canonicalUrl);
    expect(embed.link.embedUrl).toBe(SYNTHETIC_HUDL_EMBED_URL);
    expect(video.link.canonicalUrl).not.toContain("redirect");
    expect(video.link.canonicalUrl).not.toContain("utm_source");
  });

  it("leaves the highlight catalog rejecting an embed URL as a catalog source", () => {
    expect(parseHighlightSourceUrl(SYNTHETIC_HUDL_EMBED_URL).ok).toBe(false);
  });

  it("stores a SportsRecruits profile and drops a redirect query", () => {
    const parsed = parsePortfolioUrl(
      "https://www.sportsrecruits.com/athlete/Synthetic_Avery?redirect=https://evil.test",
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.link.canonicalUrl).toBe(SYNTHETIC_SPORTSRECRUITS_URL);
    expect(parsed.link.embedUrl).toBeNull();
  });

  it("rejects malicious and unofficial URLs", () => {
    const cases: Array<[string, string]> = [
      ["javascript:alert(1)", "scheme_not_https"],
      ["http://www.hudl.com/video/3/20706114/691a92c4762a2df8434fedf9", "scheme_not_https"],
      ["https://user:pw@www.hudl.com/video/3/20706114/691a92c4762a2df8434fedf9", "credentials_in_url"],
      ["https://www.hudl.com:8443/video/3/20706114/691a92c4762a2df8434fedf9", "explicit_port"],
      ["https://127.0.0.1/video/3/20706114/691a92c4762a2df8434fedf9", "host_is_address"],
      ["https://localhost/video/3/1/691a92c4762a2df8434fedf9", "host_is_address"],
      ["https://hudl.com.attacker.example/video/3/20706114/691a92c4762a2df8434fedf9", "host_not_permitted"],
      ["https://sportsrecruits.com.evil.test/athlete/synthetic_avery", "host_not_permitted"],
      ["https://help.sportsrecruits.com/athlete/synthetic_avery", "host_not_permitted"],
      ["https://www.on3.com/rivals/synthetic-avery-1/", "host_not_permitted"],
      ["https://www.ncsasports.org/athlete/synthetic-avery", "host_not_permitted"],
      ["https://www.fieldlevel.com/athlete/synthetic-avery", "host_not_permitted"],
      ["https://www.hudl.com/profile/20706114", "path_not_permitted"],
      ["https://sportsrecruits.com/athlete/synthetic_avery/edit", "path_not_permitted"],
      ["https://sportsrecruits.com/login", "path_not_permitted"],
      ["https://sportsrecruits.com/athlete/admin", "id_not_permitted"],
      ["https://www.hudl.com/video/3/abc/691a92c4762a2df8434fedf9", "id_not_permitted"],
    ];
    for (const [url, reason] of cases) {
      const parsed = parsePortfolioUrl(url);
      expect(parsed.ok, url).toBe(false);
      if (parsed.ok) continue;
      expect(parsed.reason, url).toBe(reason);
    }
  });

  it("does not request the URL", () => {
    const source = [
      "src/lib/portfolio-links/parse-url.ts",
      "src/lib/portfolio-links/store.ts",
      "src/lib/portfolio-links/persistence.ts",
    ]
      .map(read)
      .join("\n");
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toMatch(/\baxios\b/);
  });
});

describe("permissioned portfolio records", () => {
  it("saves one Hudl film link and one profile as external links only", () => {
    const state = syntheticPortfolioState();
    const view = projectPortfolioLinks(state, syntheticAveryActor(), NOW);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.projection.records.map((record) => record.provider)).toEqual([
      "hudl",
      "sportsrecruits",
    ]);
    for (const record of view.projection.records) {
      expect(record.relationship).toBe("external_link_only");
      expect(record.providerSync).toBe("unavailable_planned");
      expect(record.relationshipLabel).toBe("External link only");
    }
    expect(view.projection.nextAction.taskLabel).toBe(
      "Type what your Hudl film link is",
    );
    expect(missingPortfolioActionAnswers(view.projection.nextAction)).toEqual([]);
    expect(view.projection.nextAction.selfReportCompletes).toBe(false);
    expect(portfolioProviderSync()).toBe("unavailable_planned");
  });

  it("rejects a duplicate URL and a second link for the same provider", () => {
    const first = savedHudl();
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const again = savePortfolioLink(first.state, {
      actor: actor(),
      rawUrl: `${SYNTHETIC_HUDL_FILM_URL}?utm=again`,
      now: NOW,
    });
    expect(again.ok).toBe(false);
    if (again.ok) return;
    expect(again.reason).toBe("duplicate_record");
    expect(again.state.records).toHaveLength(1);
    const otherVideo = savePortfolioLink(first.state, {
      actor: actor(),
      rawUrl: "https://www.hudl.com/video/3/20706115/691a92c4762a2df8434fedf8",
      now: NOW,
    });
    expect(otherVideo.ok).toBe(false);
    if (otherVideo.ok) return;
    expect(otherVideo.reason).toBe("duplicate_record");
  });

  it("treats a link past its recheck date as stale", () => {
    const saved = savedHudl(consented(STALE_THEN), STALE_THEN);
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const view = projectPortfolioLinks(saved.state, actor(), NOW);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.projection.records[0]?.standing).toBe("stale");
    expect(view.projection.nextAction.taskLabel).toBe("Recheck your Hudl link");
    expect(view.projection.nextAction.referralUrl).toBe(SYNTHETIC_HUDL_FILM_URL);
  });

  it("refuses a save when consent is absent, and a coach cannot read or write", () => {
    const raw = savePortfolioLink(emptyPortfolioState(), {
      actor: actor(),
      rawUrl: SYNTHETIC_HUDL_FILM_URL,
      now: NOW,
    });
    expect(raw.ok).toBe(false);
    if (raw.ok) return;
    expect(raw.reason).toBe("consent_required");
    expect(raw.state.records).toHaveLength(0);

    const coach = actor({ role: "coach" });
    const denied = savePortfolioLink(consented(), {
      actor: coach,
      rawUrl: SYNTHETIC_HUDL_FILM_URL,
      now: NOW,
    });
    expect(denied.ok).toBe(false);
    if (denied.ok) return;
    expect(denied.reason).toBe("permission_absent");
    const coachView = projectPortfolioLinks(syntheticPortfolioState(), coach, NOW);
    expect(coachView.ok).toBe(false);
  });

  it("hides links after consent changes and still lets the athlete remove them", () => {
    const saved = savedHudl();
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const revoked = revokePortfolioConsent(saved.state, actor(), NOW);
    expect(revoked.ok).toBe(true);
    if (!revoked.ok) return;
    const view = projectPortfolioLinks(revoked.state, actor(), NOW);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.projection.consent).toBe("withdrawn");
    expect(view.projection.canSave).toBe(false);
    expect(view.projection.records).toHaveLength(1);
    const blocked = savePortfolioLink(revoked.state, {
      actor: actor(),
      rawUrl: SYNTHETIC_SPORTSRECRUITS_URL,
      now: NOW,
    });
    expect(blocked.ok).toBe(false);
    if (blocked.ok) return;
    expect(blocked.reason).toBe("consent_withdrawn");
    const removed = removePortfolioLink(revoked.state, {
      actor: actor(),
      recordId: saved.value.id,
      now: NOW,
    });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    const after = projectPortfolioLinks(removed.state, actor(), NOW);
    expect(after.ok).toBe(true);
    if (!after.ok) return;
    expect(after.projection.records).toHaveLength(0);
  });

  it("does not show one family's links to another family", () => {
    const state = syntheticPortfolioState();
    const intruder = projectPortfolioLinks(state, syntheticOtherFamilyActor(), NOW);
    expect(intruder.ok).toBe(false);
    const blake = projectPortfolioLinks(state, syntheticBlakeActor(), NOW);
    expect(blake.ok).toBe(true);
    if (!blake.ok) return;
    expect(blake.projection.athleteId).toBe(SYNTHETIC_BLAKE.athleteId);
    expect(blake.projection.records).toHaveLength(0);
    expect(JSON.stringify(blake.projection)).not.toContain("691a92c4762a2df8434fedf9");
    expect(JSON.stringify(blake.projection)).not.toContain(SYNTHETIC_AVERY.displayName);
  });

  it("imports a typed label and refuses a college-recruiting claim", () => {
    const saved = savedHudl();
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const claim = importPortfolioFact(saved.state, {
      actor: actor(),
      recordId: saved.value.id,
      statement: "Alabama is actively recruiting me for this roster spot",
      now: NOW,
    });
    expect(claim.ok).toBe(false);
    if (claim.ok) return;
    expect(claim.reason).toBe("recruiting_claim_requires_direct_evidence");
    expect(claim.state.records[0]?.importFact).toBeNull();

    const label = importPortfolioFact(saved.state, {
      actor: actor(),
      recordId: saved.value.id,
      statement: "Junior highlight reel",
      now: NOW,
    });
    expect(label.ok).toBe(true);
    if (!label.ok) return;
    expect(label.value.relationship).toBe("athlete_authorized_imported_evidence");
    expect(label.value.importFact?.verified).toBe("athlete_typed_this_label");
    expect(label.value.importFact?.suppliedByUserId).toBe(actor().userId);
    expect(label.value.importFact?.expiresAt).toBe(label.value.importFact?.recheckBy);
    const view = projectPortfolioLinks(label.state, actor(), NOW);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.projection.records[0]?.providerSync).toBe("unavailable_planned");
    expect(view.projection.nextAction.taskLabel).toContain("Recheck your Hudl film link");
  });

  it("marks a broken link without fetching it", () => {
    const saved = savedHudl();
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const broken = markPortfolioLinkBroken(saved.state, {
      actor: actor(),
      recordId: saved.value.id,
      now: NOW,
    });
    expect(broken.ok).toBe(true);
    if (!broken.ok) return;
    const view = projectPortfolioLinks(broken.state, actor(), NOW);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.projection.records[0]?.standing).toBe("broken");
    expect(view.projection.nextAction.taskLabel).toContain("broken");
  });

  it("refuses a recruiting claim that only infers from a roster", () => {
    const assessed = assessImportedStatement(
      "Being on the roster means they are recruiting me",
    );
    expect(assessed.ok).toBe(false);
    if (assessed.ok) return;
    expect(assessed.reason).toBe("recruiting_claim_requires_direct_evidence");
  });
});

describe("portfolio posture stays out of the integration registry", () => {
  it("does not register Hudl or a recruiting platform as a live connector", () => {
    const providers = INTEGRATION_PROVIDERS as readonly string[];
    expect(providers).not.toContain("hudl");
    expect(providers).not.toContain("sportsrecruits");
    expect(providers).not.toContain("on3");
    expect(providers).not.toContain("ncsa");
    expect(providers).not.toContain("fieldlevel");
    expect(providers).not.toContain("rivals");
    const posture = read("src/lib/portfolio-links/provider-posture.ts");
    expect(posture).not.toMatch(/INTEGRATION_REGISTRY/);
    expect(posture).toContain("Unavailable / planned");
  });
});

describe("portfolio link card", () => {
  it("renders both links, the five answers, and the deferred providers", () => {
    const view = projectPortfolioLinks(
      syntheticPortfolioState(),
      syntheticAveryActor(),
      NOW,
    );
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    const markup = renderToStaticMarkup(
      <PortfolioLinksPanel
        projection={view.projection}
        athleteLabel="Synthetic Avery"
      />,
    );
    expect(markup).toContain("External link only");
    expect(markup).toContain("Unavailable / planned");
    expect(markup).toContain("Connected with real approved data sync: not used.");
    expect(markup).toContain(SYNTHETIC_HUDL_FILM_URL);
    expect(markup).toContain(SYNTHETIC_SPORTSRECRUITS_URL);
    expect(markup).toContain("Type what your Hudl film link is");
    expect(markup).toContain("Why this now");
    expect(markup).toContain("Done when");
    expect(markup).toContain("What comes back to Athlete Houze");
    expect(markup).toContain("How you get back");
    expect(markup).toContain("data-live-sync=\"false\"");
    expect(markup).not.toContain("data-live-sync=\"true\"");
    expect(markup).toContain("data-portfolio-sync=\"unavailable_planned\"");
    const why = markup.indexOf("data-portfolio-why");
    const done = markup.indexOf("data-portfolio-done");
    const connection = markup.indexOf("data-portfolio-connection");
    const sync = markup.indexOf("data-portfolio-sync-explanation");
    const back = markup.indexOf("data-portfolio-return");
    expect(why).toBeGreaterThan(-1);
    expect(why).toBeLessThan(done);
    expect(done).toBeLessThan(connection);
    expect(connection).toBeLessThan(sync);
    expect(sync).toBeLessThan(back);
    expect(markup).toContain("Deferred: Rivals, On3, NCSA, FieldLevel.");
    expect(markup).toContain("NIL Roster was not verified");
  });
});
