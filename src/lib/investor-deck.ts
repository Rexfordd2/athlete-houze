export interface InvestorDeckSlide {
  id: number;
  filename: string;
  title: string;
}

export const investorDeckSlides: InvestorDeckSlide[] = [
  {
    id: 1,
    filename: "01.png",
    title: "The Home Base for the Modern Athlete",
  },
  {
    id: 2,
    filename: "02.png",
    title: "The Athlete Journey Is Scattered Today",
  },
  {
    id: 3,
    filename: "03.png",
    title: "One Connected Platform for the Future of Sports",
  },
  {
    id: 4,
    filename: "04.png",
    title: "Athletes Are Becoming Brands. The Tools Are Not There Yet.",
  },
  {
    id: 5,
    filename: "05.png",
    title: "One Company. Many Ways the Brand Makes Money.",
  },
  {
    id: 6,
    filename: "06.png",
    title: "The Athlete Houze Growth Engine",
  },
  {
    id: 7,
    filename: "07.png",
    title: "Revenue Starts with Athletes. Grows with Schools and Brands.",
  },
  {
    id: 8,
    filename: "08.png",
    title: "Launch Small. Prove Fast. Grow School by School.",
  },
  {
    id: 9,
    filename: "09.png",
    title: "Athlete Houze Sits at the Center of Five Growing Markets",
  },
  {
    id: 10,
    filename: "10.png",
    title: "Built. Building. Launching.",
  },
  {
    id: 11,
    filename: "11.png",
    title: "KPI Dashboard",
  },
  {
    id: 12,
    filename: "12.png",
    title: "Milestones: 0 to 12 Months",
  },
  {
    id: 13,
    filename: "13.png",
    title: "Athlete Houze Is Not One Tool. It Is the Full Stack.",
  },
  {
    id: 14,
    filename: "14.png",
    title: "Raise Target: ~$300K",
  },
  {
    id: 15,
    filename: "15.png",
    title: "Start with the athlete. Build the future of sports around them.",
  },
];

export function getDeckSlideSrc(filename: string) {
  return `/assets/investor-deck/${filename}`;
}
