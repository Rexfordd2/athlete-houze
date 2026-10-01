import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getDeckSlideSrc, investorDeckSlides } from "./investor-deck";

const ASSET_DIR = join(process.cwd(), "public/assets/investor-deck");

/**
 * The deck previously listed 20 slides while only 15 images existed, so the
 * last five rendered a generic "asset unavailable" error to investors. These
 * tests keep the data and the asset folder in agreement.
 */
describe("investor deck slides", () => {
  it("numbers slides contiguously from 1", () => {
    investorDeckSlides.forEach((slide, index) => {
      expect(slide.id).toBe(index + 1);
    });
  });

  it("gives every slide a non-empty title", () => {
    for (const slide of investorDeckSlides) {
      expect(slide.title.trim().length).toBeGreaterThan(0);
    }
  });

  it("has a real image on disk for every published slide", () => {
    const missing = investorDeckSlides
      .filter((slide) => slide.visualStatus === "published")
      .filter((slide) => !existsSync(join(ASSET_DIR, slide.filename)))
      .map((slide) => slide.filename);

    expect(missing).toEqual([]);
  });

  it("marks a slide pending only when its image is genuinely absent", () => {
    const wronglyPending = investorDeckSlides
      .filter((slide) => slide.visualStatus === "pending")
      .filter((slide) => existsSync(join(ASSET_DIR, slide.filename)))
      .map((slide) => slide.filename);

    expect(wronglyPending).toEqual([]);
  });

  it("serves slides from the public asset path", () => {
    expect(getDeckSlideSrc("01.png")).toBe("/assets/investor-deck/01.png");
  });

  it("uses no placeholder or filler titles", () => {
    for (const slide of investorDeckSlides) {
      expect(slide.title).not.toMatch(
        /lorem|ipsum|placeholder|tbd|todo|coming soon|untitled|slide \d+$/i,
      );
    }
  });
});
