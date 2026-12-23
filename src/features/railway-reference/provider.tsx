import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";

import type { Milestone } from "@arow/contract/domain/milestone";
import type { MilestoneId } from "@arow/contract/domain/milestone-id";
import type { RailwaySearchState } from "@/features/railway-reference/search/contracts";
import {
  RailwayReferenceContext,
  type RailwayReferenceModel,
} from "@/features/railway-reference/context";
import {
  findMilestone as findMilestoneInDatabase,
  findMilestoneNeighbours as findNeighboursInDatabase,
  findRailwayMilestoneBounds as findBoundsInDatabase,
  findVisibleMilestones as findVisibleInDatabase,
  loadSearchableRailways,
} from "@arow/contract/reference/repository";
import railwayReferenceDatabaseAsset from "@/statics/railway_reference.sqlite";
import { RAILWAY_REFERENCE_DATABASE_NAME } from "@arow/contract/reference/database-version";
import type { RailwaySectionId } from "@arow/contract/domain/railway-section-id";
import type { MapViewport } from "@/types/map-viewport";
import {
  MILESTONE_DISPLAY_CLASSES,
  type MilestoneDisplayInterval,
} from "@arow/contract/reference/milestone-visibility-class";
import { sortRailwaysByName } from "@arow/contract/reference/railway-search";

export interface RailwayReferenceProviderProps {
  readonly children: ReactNode;
  readonly onError?: (error: Error) => void;
}

/** Keep railway queries tied to the SQLite connection that owns the bundled snapshot. */
function RailwayReferenceDataProvider({
  children,
}: RailwayReferenceProviderProps): ReactElement {
  const database = useSQLiteContext();
  const { searchState, loadRailways } = useSearchableRailwayCatalog(database);
  const findMilestone = useCallback(
    /** Keep exact milestone lookups attached to the provider's open database. */
    function queryMilestone(
      input: MilestoneId,
    ): Promise<Milestone | undefined> {
      return findMilestoneInDatabase(database, input);
    },
    [database],
  );
  const findRailwayMilestoneBounds = useCallback(
    /** Read actual recorded boundaries for the selected section. */
    function querySectionBounds(
      section: RailwaySectionId,
    ): ReturnType<RailwayReferenceModel["findRailwayMilestoneBounds"]> {
      return findBoundsInDatabase(database, section);
    },
    [database],
  );
  const findMilestoneNeighbours = useCallback(
    /** Find navigation targets around the selected exact milestone. */
    function queryMilestoneNeighbours(
      id: MilestoneId,
    ): ReturnType<RailwayReferenceModel["findMilestoneNeighbours"]> {
      return findNeighboursInDatabase(database, id);
    },
    [database],
  );
  const findVisibleMilestones = useCallback(
    /** Translate the renderer's display interval to the bundled database's visibility class. */
    function queryViewportMilestones(
      bounds: MapViewport["bounds"],
      interval: MilestoneDisplayInterval,
    ): Promise<readonly Milestone[]> {
      return findVisibleInDatabase(
        database,
        bounds,
        MILESTONE_DISPLAY_CLASSES[interval],
      );
    },
    [database],
  );
  const value = useMemo<RailwayReferenceModel>(
    /** Keep the context stable while the active database and catalogue state are unchanged. */
    function buildReferenceModel(): RailwayReferenceModel {
      return {
        findVisibleMilestones,
        findMilestoneNeighbours,
        findRailwayMilestoneBounds,
        milestoneSearch: { findMilestone, loadRailways, state: searchState },
      };
    },
    [
      findMilestoneNeighbours,
      findMilestone,
      findRailwayMilestoneBounds,
      loadRailways,
      searchState,
      findVisibleMilestones,
    ],
  );

  return (
    <RailwayReferenceContext.Provider value={value}>
      {children}
    </RailwayReferenceContext.Provider>
  );
}

interface SearchableRailwayCatalog {
  readonly searchState: RailwaySearchState;
  readonly loadRailways: () => void;
}

/** Load the catalogue on demand so the initial map can query milestones independently. */
function useSearchableRailwayCatalog(
  database: ReturnType<typeof useSQLiteContext>,
): SearchableRailwayCatalog {
  const [searchState, setSearchState] = useState<RailwaySearchState>({
    status: "idle",
  });
  const catalogLoadStarted = useRef(false);
  const mounted = useRef(true);
  useEffect(
    /** Keep catalogue completion from publishing to a provider that has been removed. */
    function trackCatalogLifetime(): () => void {
      mounted.current = true;
      return stopPublishingCatalog;

      /** Retire pending catalogue results when the provider unmounts. */
      function stopPublishingCatalog(): void {
        mounted.current = false;
      }
    },
    [],
  );
  const loadRailways = useCallback(
    /** Start one catalogue query, even if the user reopens search before it completes. */
    function loadCatalogOnce(): void {
      if (catalogLoadStarted.current) return;
      catalogLoadStarted.current = true;
      setSearchState({ status: "loading" });
      void loadSearchableRailways(database).then(
        publishCatalog,
        reportCatalogUnavailable,
      );

      /** Give search a stable name order independent of the database's row order. */
      function publishCatalog(
        railways: Awaited<ReturnType<typeof loadSearchableRailways>>,
      ): void {
        if (mounted.current) {
          setSearchState({
            railways: sortRailwaysByName(railways),
            status: "ready",
          });
        }
      }

      /** Expose a failed catalogue load as an error rather than an empty search result. */
      function reportCatalogUnavailable(): void {
        if (mounted.current) setSearchState({ status: "error" });
      }
    },
    [database],
  );
  return { searchState, loadRailways };
}

/** Supply railway reference capabilities independently of the route that consumes them. */
export default function RailwayReferenceProvider({
  children,
  onError,
}: RailwayReferenceProviderProps): ReactElement {
  const reportError = useCallback(
    /** Let SQLite finish rendering before its error updates the root startup state. */
    function deferDatabaseError(error: Error): void {
      queueMicrotask(reportDatabaseError);

      /** Forward the original initialization failure after the current render. */
      function reportDatabaseError(): void {
        onError?.(error);
      }
    },
    [onError],
  );
  return (
    <SQLiteProvider
      assetSource={{ assetId: railwayReferenceDatabaseAsset }}
      databaseName={RAILWAY_REFERENCE_DATABASE_NAME}
      onError={onError === undefined ? undefined : reportError}
    >
      <RailwayReferenceDataProvider>{children}</RailwayReferenceDataProvider>
    </SQLiteProvider>
  );
}
