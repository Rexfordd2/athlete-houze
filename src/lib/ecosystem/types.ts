import type { BuildingIconId } from "@/components/icons/EcosystemIcons";

export type ModuleStatus = "mvp" | "mockup" | "future-state";

export type AthleteTypeId =
  | "youth-foundation"
  | "high-school-recruit"
  | "under-recruited"
  | "club-travel"
  | "college-nil"
  | "transfer-portal"
  | "female-non-revenue"
  | "comeback"
  | "pro-hopeful";

export type TimelineBucketId = "now" | "near-term" | "future-state";

export interface EcosystemModule {
  id: string;
  name: string;
  aliases?: string[];
  description: string;
  users: string[];
  useCases: string[];
  status: ModuleStatus;
  accentColor: string;
  buildingId?: BuildingIconId;
}

export interface AthleteTypeStakeholders {
  parent?: string;
  coach?: string;
  sponsor?: string;
  alumni?: string;
}

export interface AthleteType {
  id: AthleteTypeId;
  name: string;
  ageRange?: string;
  primaryProblem: string;
  houzeRole: string;
  modules: string[];
  journey: string[];
  outputs: string[];
  stakeholders: AthleteTypeStakeholders;
}

export interface UseCaseCell {
  relevant: boolean;
  note?: string;
}

export interface UseCaseRow {
  id: string;
  label: string;
  relevance: Record<AthleteTypeId, UseCaseCell>;
}

export interface JourneyStep {
  id: string;
  label: string;
  athleteAction: string;
  houzeAction: string;
  modules: string[];
  output: string;
}

export interface Stakeholder {
  id: string;
  role: string;
  benefits: string[];
}

export interface TimelineBucket {
  id: TimelineBucketId;
  label: string;
  items: string[];
}

export interface MockOutput {
  label: string;
  example: string;
}

export interface HeroCopy {
  headline: string;
  subheadline: string;
  coreLine: string;
  trustLine: string;
  badge: string;
  purpose: string;
}

export interface EndGoalCopy {
  title: string;
  athlete: string;
  family: string;
  coach: string;
  sponsor: string;
  alumni: string;
  school: string;
  closingLine: string;
}
