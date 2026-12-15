import { setupRailwayDatabase } from "@arow/contract/node/import/install";

setupRailwayDatabase().catch((cause: unknown) => {
  console.error(cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
});
