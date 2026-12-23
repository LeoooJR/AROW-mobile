import { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import { MilestoneId } from "@arow/contract/domain/milestone-id";
import {
  act,
  render,
  renderHook,
  waitFor,
} from "@testing-library/react-native";
import {
  type SQLiteDatabase,
  SQLiteProvider,
  useSQLiteContext,
} from "expo-sqlite";
import { type PropsWithChildren } from "react";

import { useRailwayReference } from "@/features/use-railway-reference";
import RailwayReferenceProvider from "./provider";
import {
  FIND_MILESTONE_QUERY,
  visibleMilestonesQuery,
} from "@arow/contract/reference/queries";

jest.mock("expo-sqlite", () => ({
  SQLiteProvider: jest.fn(({ children }: PropsWithChildren) => children),
  useSQLiteContext: jest.fn(),
}));
jest.mock("@/statics/railway_reference.sqlite", () => "database-asset");

const useSQLiteContextMock = jest.mocked(useSQLiteContext);
type DatabaseMock = Pick<SQLiteDatabase, "getAllAsync" | "getFirstAsync">;
const asDatabase = (database: DatabaseMock): SQLiteDatabase =>
  database as SQLiteDatabase;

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
  lib_ligne: "Ligne test",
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

describe("RailwayReferenceProvider", registerRailwayReferenceProviderTests);

/** Check that consumers can use the bundled railway provider and its lookup lifecycle. */
function registerRailwayReferenceProviderTests(): void {
  test(
    "retrieves visible points through the provider without loading the catalogue",
    retrievesVisiblePointsThroughProviderWithoutLoadingCatalogue,
  );

  /** Retrieves visible points through the provider without loading the catalogue. */
  async function retrievesVisiblePointsThroughProviderWithoutLoadingCatalogue(): Promise<void> {
    const getAllAsync = jest.fn().mockResolvedValue([MILESTONE_RECORD]);
    useSQLiteContextMock.mockReturnValue(
      asDatabase({ getAllAsync, getFirstAsync: jest.fn() }),
    );
    const view = await renderHook(() => useRailwayReference(), {
      wrapper: RailwayReferenceProvider,
    });
    const find = view.result.current.findVisibleMilestones;
    const points = await find([4, 45, 5, 46], 500);
    expect(points.map((point) => point.id.value)).toEqual(["893000:1:509000"]);
    expect(getAllAsync).toHaveBeenCalledTimes(1);
    expect(getAllAsync).toHaveBeenCalledWith(
      visibleMilestonesQuery([0, 1], "ordinary"),
      45,
      46,
      4,
      5,
      0,
      1,
    );
    await view.rerender({});
    expect(view.result.current.findVisibleMilestones).toBe(find);
    expect(view.result.current.milestoneSearch.state).toEqual({
      status: "idle",
    });
  }
  test(
    "imports the versioned asset without overwriting it on each mount",
    importsVersionedAssetWithoutOverwritingItOnEachMount,
  );

  /** Imports the versioned asset without overwriting it on each mount. */
  async function importsVersionedAssetWithoutOverwritingItOnEachMount(): Promise<void> {
    useSQLiteContextMock.mockReturnValue(
      asDatabase({ getAllAsync: jest.fn(), getFirstAsync: jest.fn() }),
    );
    await render(<RailwayReferenceProvider>{null}</RailwayReferenceProvider>);
    expect(jest.mocked(SQLiteProvider).mock.lastCall?.[0]).toMatchObject({
      databaseName: "railway_reference_v5_r2.sqlite",
      assetSource: { assetId: "database-asset" },
    });
    expect(
      jest.mocked(SQLiteProvider).mock.lastCall?.[0].assetSource
        ?.forceOverwrite,
    ).toBeUndefined();
  }
  test(
    "forwards database initialization failure outside the render phase",
    forwardsDatabaseInitializationFailureOutsideRenderPhase,
  );

  /** Forwards database initialization failure outside the render phase. */
  async function forwardsDatabaseInitializationFailureOutsideRenderPhase(): Promise<void> {
    const error = new Error("database failed");
    const onError = jest.fn();
    const provider = jest.mocked(SQLiteProvider);
    const original = provider.getMockImplementation();
    provider.mockImplementation((props) => {
      props.onError?.(error);
      expect(onError).not.toHaveBeenCalled();
      return null;
    });
    try {
      await render(
        <RailwayReferenceProvider onError={onError}>
          {null}
        </RailwayReferenceProvider>,
      );
      await waitFor(() => expect(onError).toHaveBeenCalledWith(error));
    } finally {
      if (original) provider.mockImplementation(original);
    }
  }
  test(
    "does not load the searchable catalog while mounting",
    doesNotLoadSearchableCatalogWhileMounting,
  );

  /** Does not load the searchable catalog while mounting. */
  async function doesNotLoadSearchableCatalogWhileMounting(): Promise<void> {
    const getAllAsync = jest.fn();
    useSQLiteContextMock.mockReturnValue(
      asDatabase({ getAllAsync, getFirstAsync: jest.fn() }),
    );
    const view = await renderHook(() => useRailwayReference(), {
      wrapper: RailwayReferenceProvider,
    });

    expect(view.result.current.milestoneSearch.state).toEqual({
      status: "idle",
    });
    expect(getAllAsync).not.toHaveBeenCalled();
  }

  test(
    "loads the searchable catalog once and caches it",
    loadsSearchableCatalogOnceAndCachesIt,
  );

  /** Loads the searchable catalog once and caches it. */
  async function loadsSearchableCatalogOnceAndCachesIt(): Promise<void> {
    const rows = Promise.withResolvers<unknown[]>();
    const getAllAsync = jest.fn().mockReturnValue(rows.promise);
    useSQLiteContextMock.mockReturnValue(
      asDatabase({ getAllAsync, getFirstAsync: jest.fn() }),
    );
    const view = await renderHook(() => useRailwayReference(), {
      wrapper: RailwayReferenceProvider,
    });

    await act(view.result.current.milestoneSearch.loadRailways);
    expect(view.result.current.milestoneSearch.state).toEqual({
      status: "loading",
    });
    await act(view.result.current.milestoneSearch.loadRailways);
    expect(getAllAsync).toHaveBeenCalledTimes(1);
    rows.resolve([SECTION_RECORD]);
    await waitFor(() =>
      expect(view.result.current.milestoneSearch.state.status).toBe("ready"),
    );
    await act(view.result.current.milestoneSearch.loadRailways);
    expect(getAllAsync).toHaveBeenCalledTimes(1);
  }

  test(
    "preserves catalog errors without retrying",
    preservesCatalogErrorsWithoutRetrying,
  );

  /** Preserves catalog errors without retrying. */
  async function preservesCatalogErrorsWithoutRetrying(): Promise<void> {
    const getAllAsync = jest.fn().mockRejectedValue(new Error("unavailable"));
    useSQLiteContextMock.mockReturnValue(
      asDatabase({ getAllAsync, getFirstAsync: jest.fn() }),
    );
    const view = await renderHook(() => useRailwayReference(), {
      wrapper: RailwayReferenceProvider,
    });

    await act(view.result.current.milestoneSearch.loadRailways);
    await waitFor(() =>
      expect(view.result.current.milestoneSearch.state).toEqual({
        status: "error",
      }),
    );
    await act(view.result.current.milestoneSearch.loadRailways);
    expect(getAllAsync).toHaveBeenCalledTimes(1);
  }

  test(
    "finds an exact milestone before loading the catalog",
    findsExactMilestoneBeforeLoadingCatalog,
  );

  /** Finds an exact milestone before loading the catalog. */
  async function findsExactMilestoneBeforeLoadingCatalog(): Promise<void> {
    const getAllAsync = jest.fn();
    const getFirstAsync = jest.fn().mockResolvedValue(MILESTONE_RECORD);
    useSQLiteContextMock.mockReturnValue(
      asDatabase({ getAllAsync, getFirstAsync }),
    );
    const view = await renderHook(() => useRailwayReference(), {
      wrapper: RailwayReferenceProvider,
    });

    const milestone = await view.result.current.milestoneSearch.findMilestone(
      new MilestoneId(new RailwaySectionId("893000", 1), 509_000),
    );

    expect(milestone?.id.value).toBe("893000:1:509000");
    expect(getFirstAsync).toHaveBeenCalledWith(
      FIND_MILESTONE_QUERY,
      "893000",
      1,
      509_000,
    );
    expect(getAllAsync).not.toHaveBeenCalled();
  }

  test("rejects use outside its provider", rejectsUseOutsideItsProvider);

  /** Rejects use outside its provider. */
  async function rejectsUseOutsideItsProvider(): Promise<void> {
    await expect(renderHook(useRailwayReference)).rejects.toThrow(
      "useRailwayReference must be used within RailwayReferenceProvider",
    );
  }
}
