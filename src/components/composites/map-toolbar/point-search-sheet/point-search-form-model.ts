import type { MilestoneResolution } from "@/features/railway-reference/search/contracts";
import type { Railway } from "@arow/contract/domain/railway";
import type { RailwaySection } from "@arow/contract/domain/railway-section";

export interface LineSearchFormModel {
  readonly changeQuery: (query: string) => void;
  readonly query: string;
  readonly queryReady: boolean;
  readonly reset: () => void;
  readonly results: readonly Railway[];
  readonly select: (line: Railway) => void;
  readonly selected?: Railway;
}

export interface SectionSearchFormModel {
  readonly line?: Railway;
  readonly select: (section: RailwaySection) => void;
  readonly selected?: RailwaySection;
}

export interface MilestoneSearchFormModel {
  readonly changeKilometer: (value: string) => void;
  readonly changeMetric: (value: string) => void;
  readonly kilometer: string;
  readonly line?: Railway;
  readonly metric: string;
  readonly resolution: MilestoneResolution;
  readonly stepKilometer: (direction: -1 | 1) => void;
  readonly section?: RailwaySection;
}

export default interface PointSearchFormModel {
  readonly line: LineSearchFormModel;
  readonly milestone: MilestoneSearchFormModel;
  readonly section: SectionSearchFormModel;
}
