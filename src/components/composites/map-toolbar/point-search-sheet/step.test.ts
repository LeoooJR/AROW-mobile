import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import LineStep from "@/components/composites/map-toolbar/point-search-sheet/line-step";
import MilestoneStep from "@/components/composites/map-toolbar/point-search-sheet/milestone-step";
import SectionStep from "@/components/composites/map-toolbar/point-search-sheet/section-step";
import { Milestone } from "@arow/contract/domain/milestone";
import type { MilestoneResolution } from "@/features/railway-reference/search/contracts";
import { Railway } from "@arow/contract/domain/railway";
import type { RailwaySection } from "@arow/contract/domain/railway-section";

const milestone = new Milestone({
  id: new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
  coordinates: { latitude: 45.74744, longitude: 4.85933 },
  label: "509+000",
});

const line = new Railway({
  code: milestone.lineCode,
  name: "Ligne de Collonges-Fontaines à Lyon-Guillotière",
  sections: [
    {
      geometry: { status: "absent" },
      milestoneRange: {
        maximumLabel: milestone.label,
        maximumPositionMeters: milestone.positionMeters,
        minimumLabel: milestone.label,
        minimumPositionMeters: milestone.positionMeters,
      },
      sectionRank: milestone.sectionRank,
    },
  ],
});
const section = line.sections[0];

describe("point search steps", registerPointSearchStepsTests);

/** Check the route's progress labels against each prerequisite and resolution state. */
function registerPointSearchStepsTests(): void {
  test.each([
    [undefined, "À renseigner"],
    [line, "Validée"],
  ] as const)(
    "presents the line step status",
    /** Advance the search header once a catalogue entry is chosen. */
    function labelsRailwayLineStep(
      selectedLine: Railway | undefined,
      status: "À renseigner" | "Validée",
    ): void {
      const step = new LineStep(selectedLine);

      expect(step).toMatchObject({ number: 1, status, title: "Ligne" });
    },
  );

  test.each([
    [undefined, undefined, "Ligne requise"],
    [line, undefined, "À choisir"],
    [line, section, "Section 1"],
  ] as const)(
    "presents the section step status",

    /** Communicate when a railway or section must still be selected. */
    function labelsRailwaySectionStep(
      selectedLine: Railway | undefined,
      selectedSection: RailwaySection | undefined,
      status: "Ligne requise" | "À choisir" | "Section 1",
    ): void {
      const step = new SectionStep(selectedLine, selectedSection);

      expect(step).toMatchObject({ number: 2, status, title: "Section" });
    },
  );

  test.each([
    [undefined, { status: "incomplete" }, "Section requise"],
    [section, { status: "incomplete" }, "À renseigner"],
    [section, { status: "loading" }, "Recherche…"],
    [section, { message: "Invalid", status: "error" }, "À corriger"],
    [section, { milestone, status: "ready" }, "Point résolu"],
  ] satisfies readonly (readonly [
    RailwaySection | undefined,
    MilestoneResolution,
    string,
  ])[])(
    "presents the milestone step status",
    (selectedSection, resolution, status) => {
      const step = new MilestoneStep(selectedSection, resolution);

      expect(step).toMatchObject({
        number: 3,
        status,
        title: "Repère kilométrique",
      });
    },
  );
}
