/** @jest-environment node */

import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const paths = [
  "lignes-par-type.geojson",
  "railway_reference.import-report.json",
  "railway_reference.sqlite",
];

function runCommand(directory: string, command: string, preload?: string) {
  const script = resolve("script", command);
  const tsx = pathToFileURL(require.resolve("tsx")).href;
  return spawnSync(
    process.execPath,
    ["--import", tsx, ...(preload ? ["--import", preload] : []), script],
    { cwd: directory, encoding: "utf8", timeout: 15_000 },
  );
}

let directory: string;
beforeEach(prepareRailwayAssetsDirectory);

/** Let the asset entry points operate on an empty isolated directory rather than the checkout. */
function prepareRailwayAssetsDirectory(): void {
  directory = mkdtempSync(join(tmpdir(), "arow-mobile-assets-"));
}
afterEach(removeRailwayAssetsDirectory);

/** Discard temporary assets without touching the rail data used by other suites. */
function removeRailwayAssetsDirectory(): void {
  rmSync(directory, { recursive: true, force: true });
}

test.each(["data/check-railway-database.ts", "build/check-railway-assets.ts"])(
  "%s uses the Mobile assets directory and reports setup guidance",
  validatesMobileRailwayAssetEntryPoint,
);

/** Each railway asset check must report the Mobile setup path on missing data. */ function validatesMobileRailwayAssetEntryPoint(
  script: string,
): void {
  const result = runCommand(directory, script);
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("src/statics/lignes-par-type.geojson");
  expect(result.stderr).toContain("npm run database:setup");
}

test(
  "database setup leaves the three installed Mobile paths intact after a download failure",
  databaseSetupLeavesThreeInstalledMobilePathsIntactAfterDownloadFailure,
);

/** Database setup leaves the three installed Mobile paths intact after a download failure. */
function databaseSetupLeavesThreeInstalledMobilePathsIntactAfterDownloadFailure(): void {
  const assets = join(directory, "src/statics");
  const preload = join(directory, "offline.mjs");
  mkdirSync(assets, { recursive: true });
  for (const path of paths) writeFileSync(join(assets, path), path);
  writeFileSync(
    preload,
    "globalThis.fetch = async () => new Response(null, { status: 503 });",
  );

  const result = runCommand(
    directory,
    "data/update-railway-database.ts",
    pathToFileURL(preload).href,
  );
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("HTTP 503");
  expect(readdirSync(assets).sort()).toEqual(paths);
  for (const path of paths)
    expect(readFileSync(join(assets, path), "utf8")).toBe(path);
}
