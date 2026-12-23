import Step from "@/components/composites/map-toolbar/point-search-sheet/step";
import type { MilestoneResolution } from "@/features/railway-reference/search/contracts";
import type { RailwaySection } from "@arow/contract/domain/railway-section";

const MILESTONE_STEP_NUMBER = 3;

const STATUS_BY_RESOLUTION = {
  error: "À corriger",
  incomplete: "À renseigner",
  loading: "Recherche…",
  ready: "Point résolu",
} satisfies Readonly<Record<MilestoneResolution["status"], string>>;

export default class MilestoneStep extends Step {
  readonly #resolution: MilestoneResolution;
  readonly #selectedSection: RailwaySection | undefined;

  /** Keep lookup feedback tied to the section required for an exact reference. */
  public constructor(
    selectedSection: RailwaySection | undefined,
    resolution: MilestoneResolution,
  ) {
    super(MILESTONE_STEP_NUMBER, "Repère kilométrique");
    this.#selectedSection = selectedSection;
    this.#resolution = resolution;
  }

  /** Tell the user when input is needed, a lookup is running, or a point can be used. */
  public get status(): string {
    if (this.#selectedSection === undefined) {
      return "Section requise";
    }

    return STATUS_BY_RESOLUTION[this.#resolution.status];
  }
}
