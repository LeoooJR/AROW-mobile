import { setupRailwayDatabase } from "@arow/contract/node/import/install";

setupRailwayDatabase().catch(reportDatabaseSetupFailure);

/** Surface railway database setup failures to both the terminal and invoking process. */
function reportDatabaseSetupFailure(cause: unknown): void {
  console.error(cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
}
