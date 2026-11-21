import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppClustersSection } from "@/components/athlete-houze/ecosystem-home/AppClustersSection";
import { ConnectToolsSection } from "@/components/athlete-houze/ecosystem-home/ConnectToolsSection";
import { HubOrbit } from "@/components/athlete-houze/ecosystem-home/HubOrbit";
import { IntelligenceHubSection } from "@/components/athlete-houze/ecosystem-home/IntelligenceHubSection";
import { INTEGRATION_PROVIDERS, getIntegration } from "@/lib/integrations/registry";
import {
  ATHLETE_TOOL_NAV,
  RECRUITING_BOARD_ALIAS_PATH,
  RECRUITING_FITMAP_PATH,
} from "./athlete-nav";
import {
  AUDIENCES,
  CONNECTION_LEVELS,
  DATA_JOURNEY,
  EXTERNAL_PLATFORMS,
  EXTERNAL_PLATFORM_LINK_STATUS,
  FIRST_PARTY_APPS,
  HOME_SECTION_IDS,
  HUB_TOOLS,
  PUBLIC_NAV_LINKS,
  RECRUITING_STEPS,
  TRUST_PRINCIPLES,
  dataLinkStatus,
  displayHost,
  formatNameList,
} from "./ecosystem-home";
import { containsBannedClaim } from "./safety";

const root = process.cwd();
const read = (relativePath: string) => readFileSync(path.join(root, relativePath), "utf8");

const HOMEPAGE_SOURCES = [
  "src/components/athlete-houze/ProductHero.tsx",
  "src/components/athlete-houze/ProductChrome.tsx",
  "src/components/athlete-houze/ecosystem-home/IntelligenceHubSection.tsx",
  "src/components/athlete-houze/ecosystem-home/AppClustersSection.tsx",
  "src/components/athlete-houze/ecosystem-home/ConnectToolsSection.tsx",
  "src/components/athlete-houze/ecosystem-home/AboutSection.tsx",
  "src/components/athlete-houze/ecosystem-home/HubOrbit.tsx",
  "src/lib/athlete-houze/ecosystem-home.ts",
];

function allHomepageCopy(): string {
  return [
    ...FIRST_PARTY_APPS.flatMap((app) => [app.summary, app.audience, app.sharedEvidence]),
    ...HUB_TOOLS.map((tool) => tool.line),
    ...DATA_JOURNEY.flatMap((step) => [step.title, step.body]),
    ...CONNECTION_LEVELS.flatMap((level) => [level.title, level.statusLabel, level.body]),
    ...EXTERNAL_PLATFORMS.flatMap((platform) => [platform.role, platform.withAthleteHouze]),
    ...RECRUITING_STEPS.flatMap((step) => [step.title, step.body]),
    ...AUDIENCES.flatMap((item) => [item.title, item.body]),
    ...TRUST_PRINCIPLES.flatMap((item) => [item.title, item.body]),
  ].join("\n");
}

describe("first-party ecosystem apps", () => {
  it("lists the five founder-owned apps with verified https destinations", () => {
    expect(FIRST_PARTY_APPS.map((app) => [app.name, app.url])).toEqual([
      ["Secrets of Athleticism", "https://secrets.athletehouze.com/"],
      ["Vanta", "https://vanta-beta.vercel.app/"],
      ["GameSpeed", "https://gamespeed.vercel.app/"],
      ["NIL Roster", "https://athlete-ledger.vercel.app/"],
      ["NIL Base", "https://nilbase.io/demo"],
    ]);
  });

  it("sends NIL Roster visitors to the canonical deployment without vouching for account workflows", () => {
    const nilRoster = FIRST_PARTY_APPS.find((app) => app.provider === "nil_roster")!;
    expect(FIRST_PARTY_APPS.some((app) => app.url.includes("athlete-ledger-beta"))).toBe(false);
    expect(nilRoster.availability).toBe("Beta");
    expect(nilRoster.availabilityEvidence).toContain("not been independently verified");
  });

  it("features Secrets of Athleticism and keeps every app's evidence for its badge", () => {
    expect(FIRST_PARTY_APPS.filter((app) => app.featured).map((app) => app.provider)).toEqual([
      "secrets_to_athleticism",
    ]);
    for (const app of FIRST_PARTY_APPS) {
      expect(["Live", "Beta", "Demo", "Planned"]).toContain(app.availability);
      expect(app.availabilityEvidence.length).toBeGreaterThan(10);
      expect(app.audience.length).toBeGreaterThan(5);
    }
  });

  it("derives the data-link status from the Integration Registry", () => {
    const expected: Record<string, string> = {
      live_ingest: "Evidence link supported",
      pairing_ready: "Pairing ready",
      planned: "Planned",
      absent: "Planned",
    };
    for (const app of FIRST_PARTY_APPS) {
      const definition = getIntegration(app.provider);
      expect(definition, app.provider).toBeDefined();
      expect(dataLinkStatus(app.provider).label).toBe(expected[definition!.status]);
    }
    expect(dataLinkStatus("nil_base").tone).toBe("planned");
  });

  it("never labels an app Connected on the public homepage", () => {
    for (const app of FIRST_PARTY_APPS) {
      expect(dataLinkStatus(app.provider).label).not.toMatch(/connected/i);
    }
    const markup = renderToStaticMarkup(createElement(AppClustersSection));
    expect(markup).not.toMatch(/>\s*Connected\s*</);
    expect(markup).not.toMatch(/auto(matic)?[- ]?sync/i);
  });

  it("renders every app card with a safe new-tab link to its verified URL", () => {
    const markup = renderToStaticMarkup(createElement(AppClustersSection));
    for (const app of FIRST_PARTY_APPS) {
      expect(markup).toContain(`data-first-party-app="${app.provider}"`);
      expect(markup).toContain(
        `href="${app.url}" target="_blank" rel="noopener noreferrer" data-external-link="first-party-app"`,
      );
    }
    expect(markup).toContain(`id="${HOME_SECTION_IDS.apps}"`);
  });
});

describe("compatible external platforms", () => {
  it("links to the six official destinations and nothing else", () => {
    expect(EXTERNAL_PLATFORMS.map((platform) => [platform.name, platform.url])).toEqual([
      ["Hudl", "https://www.hudl.com/"],
      ["MaxPreps", "https://www.maxpreps.com/"],
      ["Rivals / On3", "https://www.on3.com/recruits/"],
      ["247Sports", "https://247sports.com/"],
      ["SportsRecruits", "https://sportsrecruits.com/"],
      ["NCSA", "https://www.ncsasports.org/"],
    ]);
  });

  it("treats every external platform as link-only, never an integration provider", () => {
    const providers = new Set<string>(INTEGRATION_PROVIDERS);
    for (const platform of EXTERNAL_PLATFORMS) {
      expect(providers.has(platform.id)).toBe(false);
      expect(platform.withAthleteHouze).not.toMatch(/sync|import|partner|official|api/i);
    }
    expect(EXTERNAL_PLATFORM_LINK_STATUS.label).toBe("Link only");
  });

  it("offers only the connection levels that exist", () => {
    expect(CONNECTION_LEVELS.map((level) => [level.id, level.status])).toEqual([
      ["link", "available"],
      ["evidence", "available"],
      ["import", "first_party_only"],
      ["sync", "not_offered"],
    ]);
    const importLevel = CONNECTION_LEVELS.find((level) => level.id === "import")!;
    expect(importLevel.body).toContain("No third-party platform import exists.");
    for (const app of FIRST_PARTY_APPS) {
      expect(importLevel.body).toContain(app.name);
    }
  });

  it("renders external links safely with the non-affiliation disclaimer", () => {
    const markup = renderToStaticMarkup(createElement(ConnectToolsSection));
    for (const platform of EXTERNAL_PLATFORMS) {
      expect(markup).toContain(
        `href="${platform.url}" target="_blank" rel="noopener noreferrer" data-external-link="external-platform"`,
      );
    }
    expect(markup).toContain("not affiliated with, endorsed by, or partnered with them");
    expect(markup).toContain("never asks for your login");
    expect(markup).not.toMatch(/type="password"/);
  });
});

describe("intelligence hub", () => {
  it("maps every hub tool to a live customer tool route", () => {
    expect(HUB_TOOLS.map((tool) => tool.name)).toEqual([
      "Athlete Graph",
      "Intelligence",
      "Athlete Passport",
      "Autopilot",
      "Recruiting Board",
      "Recruiting FitMap",
      "Connected Apps",
    ]);
    for (const tool of HUB_TOOLS) {
      expect(ATHLETE_TOOL_NAV.some((item) => item.id === tool.id), tool.id).toBe(true);
    }
    const byId = Object.fromEntries(HUB_TOOLS.map((tool) => [tool.id, tool]));
    expect(byId["recruiting-board"]).toMatchObject({
      href: RECRUITING_BOARD_ALIAS_PATH,
      access: "public",
    });
    expect(byId.fitmap).toMatchObject({ href: RECRUITING_FITMAP_PATH, access: "account" });
  });

  it("sends every account tool through the authenticated dashboard", () => {
    for (const tool of HUB_TOOLS.filter((entry) => entry.access === "account")) {
      expect(tool.href.startsWith("/dashboard/"), tool.href).toBe(true);
    }
  });

  it("puts Athlete Houze at the center of the hub dashboard and journey", () => {
    const markup = renderToStaticMarkup(createElement(IntelligenceHubSection));
    expect(markup).toContain(`id="${HOME_SECTION_IDS.ecosystem}"`);
    expect(markup).toContain("data-hub-center");
    for (const tool of HUB_TOOLS) {
      expect(markup).toContain(`data-hub-tool="${tool.id}"`);
      expect(markup).toContain(`href="${tool.href}"`);
    }
    expect(DATA_JOURNEY.map((step) => step.title)).toEqual([
      "Athlete uses a specialized app",
      "Approved evidence",
      "Athlete Houze Graph",
      "Intelligence",
      "Human-reviewed next action",
    ]);
    expect(markup).toContain("This page never shows an app as connected for you.");
  });

  it("describes the hero orbit from registry statuses", () => {
    const markup = renderToStaticMarkup(createElement(HubOrbit));
    expect(markup).toContain('role="img"');
    for (const app of FIRST_PARTY_APPS) {
      expect(markup).toContain(app.name);
    }
    expect(markup).toContain("NIL Base (planned)");
  });
});

describe("ecosystem homepage structure", () => {
  it("explains the ecosystem before the recruiting pathway", () => {
    const hero = read("src/components/athlete-houze/ProductHero.tsx");
    const landing = hero.slice(hero.indexOf("export function ProductLandingPage"));
    const order = [
      "<ProductHero />",
      "<IntelligenceHubSection />",
      "<AppClustersSection />",
      "<ConnectToolsSection />",
      "<RecruitingSection />",
      "<StartSection />",
      "<AboutSection />",
    ].map((tag) => landing.indexOf(tag));
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("keeps the required hero copy and calls to action", () => {
    const hero = read("src/components/athlete-houze/ProductHero.tsx");
    const h1 = hero.slice(hero.indexOf("<h1"), hero.indexOf("</h1>"));
    expect(h1).toContain("One athlete.");
    expect(h1).toContain("One intelligence hub.");
    expect(h1).toContain("A connected ecosystem.");
    expect(h1).not.toMatch(/recruit/i);
    expect(hero).toContain("Specialized applications do the work. Athlete Houze brings the information together.");
    expect(hero).toContain("Athlete Houze provides one place to organize your progress");
    expect(hero).toMatch(/href=\{`#\$\{HOME_SECTION_IDS\.ecosystem\}`\}[\s\S]{0,400}Explore the Ecosystem/);
    expect(hero).toMatch(/href="\/recruiting-board"[\s\S]{0,400}Explore Recruiting/);
    expect(hero).toMatch(/href="\/opportunity-scan"[\s\S]{0,400}Start Free Opportunity Scan/);
  });

  it("keeps every recruiting entry point reachable from the homepage", () => {
    const hero = read("src/components/athlete-houze/ProductHero.tsx");
    for (const href of ['"/recruiting-board"', '"/opportunity-scan"', '"/proof-sprint"', '"/dashboard"']) {
      expect(hero).toContain(`href=${href}`);
    }
    expect(hero).toContain("href={RECRUITING_FITMAP_PATH}");
  });

  it("navigates to every homepage section by anchor", () => {
    expect(PUBLIC_NAV_LINKS.map((link) => link.label)).toEqual([
      "Home",
      "Ecosystem",
      "Our Apps",
      "Connect Your Tools",
      "Recruiting",
      "About",
    ]);
    const sources = HOMEPAGE_SOURCES.map(read).join("\n");
    for (const link of PUBLIC_NAV_LINKS.slice(1)) {
      const key = Object.entries(HOME_SECTION_IDS).find(([, id]) => link.href === `/#${id}`)?.[0];
      expect(key, link.href).toBeDefined();
      expect(sources).toContain(`id={HOME_SECTION_IDS.${key}}`);
    }
  });

  it("logo returns home and the header carries the contextual calls to action", () => {
    const chrome = read("src/components/athlete-houze/ProductChrome.tsx");
    expect(chrome).toMatch(/href="\/"[\s\S]{0,200}aria-label="Athlete Houze home"/);
    expect(chrome).toContain("PUBLIC_NAV_LINKS");
    expect(chrome).toContain("<AuthEntryLinks");
    expect(chrome).toContain('aria-controls="public-site-menu"');
  });

  it("dims the page behind the open mobile menu and closes it on a backdrop tap", () => {
    const chrome = read("src/components/athlete-houze/ProductChrome.tsx");
    expect(chrome).toMatch(
      /data-public-menu-backdrop\s+onClick=\{\(\) => closeMenu\(true\)\}\s+className="fixed inset-0 z-40/,
    );
    expect(chrome).toMatch(/id="public-site-menu"[\s\S]{0,200}bg-carbon lg:hidden/);
  });

  it("keeps a transparent header border at rest so the scrolled border never flashes white", () => {
    const chrome = read("src/components/athlete-houze/ProductChrome.tsx");
    expect(chrome).toContain('"fixed inset-x-0 top-0 z-50 border-b transition-all duration-300"');
    expect(chrome).toContain('"border-transparent bg-transparent"');
  });

  it("keeps operator-only tools out of the public chrome", () => {
    const chrome = read("src/components/athlete-houze/ProductChrome.tsx");
    expect(chrome).not.toContain("FOUNDER_TOOLS_LINK");
    expect(chrome).not.toContain("/founder/");
  });

  it("does not use banned claims, outcome promises, or automatic-contact language", () => {
    const copy = [allHomepageCopy(), ...HOMEPAGE_SOURCES.map(read)].join("\n");
    expect(containsBannedClaim(copy)).toBe(false);
    expect(copy).not.toMatch(/get recruited|get paid|guarantee/i);
    expect(copy).not.toMatch(/official partner|in partnership with|syncs automatically/i);
  });
});

describe("formatting helpers", () => {
  it("formats name lists and hosts", () => {
    expect(formatNameList(["A"])).toBe("A");
    expect(formatNameList(["A", "B"])).toBe("A and B");
    expect(formatNameList(["A", "B", "C"])).toBe("A, B, and C");
    expect(displayHost("https://www.hudl.com/")).toBe("hudl.com");
    expect(displayHost("https://nilbase.io/demo")).toBe("nilbase.io/demo");
  });
});

describe("build-time fonts and social preview", () => {
  const layout = read("src/app/layout.tsx");

  it("bundles fonts locally so builds never fetch Google Fonts", () => {
    expect(layout).not.toContain("next/font/google");
    expect(layout).toContain('from "next/font/local"');
    const fontPaths = [...layout.matchAll(/path: "\.\/(fonts\/[^"]+\.woff2)"/g)].map(
      (match) => match[1],
    );
    expect(fontPaths.length).toBeGreaterThanOrEqual(7);
    for (const fontPath of fontPaths) {
      const file = path.join(root, "src/app", fontPath);
      expect(existsSync(file), fontPath).toBe(true);
      expect(readFileSync(file).subarray(0, 4).toString("latin1")).toBe("wOF2");
    }
  });

  it("ships the SIL Open Font License beside every bundled family", () => {
    for (const family of ["inter", "orbitron", "rajdhani", "cormorant-garamond"]) {
      const license = read(`src/app/fonts/${family}/OFL.txt`);
      expect(license).toContain("SIL OPEN FONT LICENSE");
    }
  });

  it("uses a 1200x630 intelligence-hub social preview", () => {
    expect(layout).toContain("/assets/brand/athlete-houze-intelligence-hub-og.png");
    expect(layout).toMatch(/title: SITE_TITLE/);
    expect(layout).toContain("One Intelligence Hub");
    const png = readFileSync(
      path.join(root, "public/assets/brand/athlete-houze-intelligence-hub-og.png"),
    );
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });
});
