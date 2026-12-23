import Step from "@/components/composites/map-toolbar/point-search-sheet/step";
import type { Railway } from "@arow/contract/domain/railway";

const LINE_STEP_NUMBER = 1;

export default class LineStep extends Step {
  readonly #selectedLine: Railway | undefined;

  /** Capture the line selection separately from later section and milestone choices. */
  public constructor(selectedLine: Railway | undefined) {
    super(LINE_STEP_NUMBER, "Ligne");
    this.#selectedLine = selectedLine;
  }

  /** Tell the operator whether the workflow already has a railway line. */
  public get status(): string {
    return this.#selectedLine === undefined ? "À renseigner" : "Validée";
  }
}
