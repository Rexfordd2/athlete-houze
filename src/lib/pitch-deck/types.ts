export interface PublicDemoSummary {
  headline: string;
  subheadline: string;
  proofLine: string;
  trustLine: string;
  moatLine: string;
}

export interface InvestorProofSummaryDeck {
  deckThesis: string;
  problem: string;
  familyPain: string;
  growthEngineSolution: string;
  agentSystem: string;
  trainingIntelligence: string;
  recruitingFit: string;
  contentDistribution: string;
  nilRosterConversion: string;
  sponsorReliability: string;
  alumniGrowthChannel: string;
  stakeholderMomentum: string;
  monetizationPath: string;
  wedgeStrategy: string;
  safetyTrust: string;
  athleteGraphMoat: string;
  currentProof: string[];
  notYetProven: string[];
  nextMilestones: string[];
  /** Aggregate demo walkthrough signals — never counted as real investor traction. */
  demoWalkthroughData?: string[];
}

export interface PitchDeckSlide {
  id: number;
  title: string;
  routePath: string | null;
  docPath: string | null;
  publicSafeCopy?: string;
  appSupport: string;
  notYetProven: string;
}
