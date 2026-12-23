import Step from "@/components/composites/map-toolbar/point-search-sheet/step";
import type { Railway } from "@arow/contract/domain/railway";
import type { RailwaySection } from "@arow/contract/domain/railway-section";

const SECTION_STEP_NUMBER = 2;

export default class SectionStep extends Step {
  readonly #selectedLine: Railway | undefined;
  readonly #selectedSection: RailwaySection | undefined;

  /** Keep line and section context together so section progress reflects its prerequisite. */
  public constructor(
    selectedLine: Railway | undefined,
    selectedSection: RailwaySection | undefined,
  ) {
    super(SECTION_STEP_NUMBER, "Section");
    this.#selectedLine = selectedLine;
    this.#selectedSection = selectedSection;
  }

  /** Distinguish a missing line from a pending or completed section choice. */
  public get status(): string {
    if (this.#selectedLine === undefined) {
      return "Ligne requise";
    }

    if (this.#selectedSection === undefined) {
      return "À choisir";
    }

    return `Section ${this.#selectedSection.sectionRank}`;
  }
}
