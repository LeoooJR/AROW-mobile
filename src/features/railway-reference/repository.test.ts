import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import { Milestone } from "@arow/contract/domain/milestone";

import {
  findMilestone,
  findVisibleMilestones,
  loadSearchableRailways,
} from "./repository";
import {
  FIND_MILESTONE_QUERY,
  LOAD_SEARCHABLE_RAILWAYS_QUERY,
} from "@arow/contract/reference/queries";

const MILESTONE_RECORD = {
  code_ligne: "893000",
  label: "509+000",
  latitude: 45.74744,
  longitude: 4.85933,
  position_m: 509_000,
  position_in_section: 10,
  visibility_class: 0,
  rg_troncon: 1,
};

const SECTION_RECORD = {
  code_ligne: "893000",
  has_geometry: 1,
  idgaia: "gaia-id",
  lib_ligne: "Ligne de Collonges-Fontaines à Lyon-Guillotière",
  milestone_count: 12,
  maximum_label: "509+000",
  maximum_position_m: 509_000,
  minimum_label: "499+000",
  minimum_position_m: 499_000,
  first_recorded_position_m: 499_000,
  last_recorded_position_m: 509_000,
  rg_troncon: 1,
  type_ligne: "Ligne",
};

describe("railway reference database", () => {
  test("rejects malformed viewport rows and preserves query failures", async () => {
    const bounds = [4, 45, 5, 46] as const;
    await expect(
      findVisibleMilestones(
        {
          getAllAsync: jest
            .fn()
            .mockResolvedValue([{ ...MILESTONE_RECORD, latitude: 91 }]),
        },
        bounds,
        100,
      ),
    ).rejects.toThrow("visible map point");
    const error = new Error("database unavailable");
    await expect(
      findVisibleMilestones(
        {
          getAllAsync: jest.fn().mockRejectedValue(error),
        },
        bounds,
        100,
      ),
    ).rejects.toBe(error);
  });
  test("executes and converts searchable railway loading", async () => {
    const getAllAsync = jest.fn().mockResolvedValue([SECTION_RECORD]);
    const railways = await loadSearchableRailways({ getAllAsync });

    expect(railways[0]?.code).toBe("893000");
    expect(getAllAsync).toHaveBeenCalledWith(LOAD_SEARCHABLE_RAILWAYS_QUERY);
  });

  test("rejects malformed searchable railway rows with their row index", async () => {
    await expect(
      loadSearchableRailways({
        getAllAsync: jest
          .fn()
          .mockResolvedValue([
            SECTION_RECORD,
            { ...SECTION_RECORD, minimum_position_m: -1 },
          ]),
      }),
    ).rejects.toThrow("Invalid searchable railway section at row 1");
  });

  test("binds the exact composite milestone lookup", async () => {
    const getFirstAsync = jest.fn().mockResolvedValue(MILESTONE_RECORD);
    const milestone = await findMilestone(
      { getFirstAsync },
      new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
    );

    expect(milestone).toBeInstanceOf(Milestone);
    expect(getFirstAsync).toHaveBeenCalledWith(
      FIND_MILESTONE_QUERY,
      "893000",
      1,
      509_000,
    );
  });

  test("returns undefined for an unavailable exact point", async () => {
    await expect(
      findMilestone(
        { getFirstAsync: jest.fn().mockResolvedValue(null) },
        new MilestoneId(new RailwaySectionId("893000", 1), 508_500),
      ),
    ).resolves.toBeUndefined();
  });

  test("rejects malformed query rows with their adapter context", async () => {
    await expect(
      findMilestone(
        {
          getFirstAsync: jest
            .fn()
            .mockResolvedValue({ ...MILESTONE_RECORD, label: null }),
        },
        new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
      ),
    ).rejects.toThrow("Invalid milestone lookup result");
  });
});
