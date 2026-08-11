/**
 * `pending` means the narrative section is real and approved but its rendered
 * visual has not been produced yet. The viewer shows an explicitly labelled
 * title card for those, never a generic error. Keep this in sync with
 * `public/assets/investor-deck/` — `investor-deck.test.ts` enforces it.
 */
export type InvestorDeckVisualStatus = "published" | "pending";

export interface InvestorDeckSlide {
  id: number;
  filename: string;
  title: string;
  visualStatus: InvestorDeckVisualStatus;
}

export const investorDeckSlides: InvestorDeckSlide[] = [
  {
    id: 1,
    filename: "01.png",
    title: "The AI Growth Staff for the Modern Athlete",
    visualStatus: "published",
  },
  {
    id: 2,
    filename: "02.png",
    title: "Athletes Are Training Hard But Most Are Still Invisible",
    visualStatus: "published",
  },
  {
    id: 3,
    filename: "03.png",
    title: "Families Do Not Want Another Profile — They Want Momentum",
    visualStatus: "published",
  },
  {
    id: 4,
    filename: "04.png",
    title: "Focus on Training — Athlete Houze Runs the Growth Engine",
    visualStatus: "published",
  },
  {
    id: 5,
    filename: "05.png",
    title: "Effort Becomes Proof — Proof Becomes Trust — Trust Becomes Opportunity",
    visualStatus: "published",
  },
  {
    id: 6,
    filename: "06.png",
    title: "Every Place Work Exists, Athlete Houze Adds an Agent",
    visualStatus: "published",
  },
  {
    id: 7,
    filename: "07.png",
    title: "Athletes Should Know Exactly What to Train, How to Train It, and Why It Matters",
    visualStatus: "published",
  },
  {
    id: 8,
    filename: "08.png",
    title: "Recruiting Should Be Based on Fit, Not Hope",
    visualStatus: "published",
  },
  {
    id: 9,
    filename: "09.png",
    title: "The Athlete Trains — Athlete Houze Turns the Work Into Content",
    visualStatus: "published",
  },
  {
    id: 10,
    filename: "10.png",
    title: "Posting Is Not Enough — Athletes Need Distribution",
    visualStatus: "published",
  },
  {
    id: 11,
    filename: "11.png",
    title: "Social Media Creates Attention — NILRoster Converts It",
    visualStatus: "published",
  },
  {
    id: 12,
    filename: "12.png",
    title: "Sponsors Need More Than Access — They Need Reliability",
    visualStatus: "published",
  },
  {
    id: 13,
    filename: "13.png",
    title: "Alumni Should Be a Growth Channel, Not Just a Donation Source",
    visualStatus: "published",
  },
  {
    id: 14,
    filename: "14.png",
    title: "One System, Multiple Stakeholders, Shared Momentum",
    visualStatus: "published",
  },
  {
    id: 15,
    filename: "15.png",
    title: "Athlete Houze Monetizes the Growth Engine",
    visualStatus: "published",
  },
  {
    id: 16,
    filename: "16.png",
    title: "Start Narrow — Prove the Growth Sprint — Expand the Ecosystem",
    visualStatus: "pending",
  },
  {
    id: 17,
    filename: "17.png",
    title: "We Operate Around Minors, Money, Schools, Sponsors, and Claims",
    visualStatus: "pending",
  },
  {
    id: 18,
    filename: "18.png",
    title: "The Guarantee Is Momentum, Not Magic",
    visualStatus: "pending",
  },
  {
    id: 19,
    filename: "19.png",
    title: "The Moat Is the Athlete Graph",
    visualStatus: "pending",
  },
  {
    id: 20,
    filename: "20.png",
    title: "Get Better. Get Seen. Get Followed. Get Recruiting-Ready. Get Opportunity-Ready.",
    visualStatus: "pending",
  },
];

export function getDeckSlideSrc(filename: string) {
  return `/assets/investor-deck/${filename}`;
}
