import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { env } from "node:process";

const EXCLUDED_EAS_FIXTURES = [
  "script/ci/check-architecture.ts",
  "script/ci/new-check.ts",
  "script/data/railway-reference/setup.ts",
  "script/data/future-importer.ts",
  "script/development/build_dev_client.sh",
  "script/local/.gitkeep",
  "script/local/probe.ts",
  "script/build_and_run.sh",
  "script/future-area/tool.ts",
  "script/shared/railway-reference/asset-validation.ts",
  "shared/railway-reference/schema.ts",
  "script/build/example.spec.ts",
  "src/statics/railway_reference.import-report.json",
  "src/statics/milestones.geojson",
  ".env",
  ".env.production",
  "credentials.json",
  "service-account-prod.json",
  "release.keystore",
  "docs/development.md",
  "design-prototype/android-home.html",
  ".maestro/journeys/mock-phone-location.yaml",
  ".github/workflows/ci.yml",
  "src/tests/asset-mock.ts",
  "modules/arow-mock-location/android/build/output.jar",
];

const requireFromProject = createRequire(resolve("package.json"));

type CopyBuildArchive = (source: string, destination: string) => Promise<void>;

/** Check that the EAS build hook runs from the same inputs uploaded for a build. */
async function checkEasBuildArchive(): Promise<void> {
  const copyBuildArchive = loadArchiveCopier();
  const contractArchive = verifyVendoredContract();
  const required = requiredArchiveEntries(contractArchive);
  const directory = mkdtempSync(join(tmpdir(), "arow-eas-archive-"));
  try {
    const source = join(directory, "source");
    const archive = join(directory, "archive");
    prepareArchiveSource({ source, contractArchive, required });
    await copyBuildArchive(source, archive);
    verifyArchiveEntries(archive, required);
    runUploadedBuildHook(archive);
    console.log("EAS archive and post-install hook passed.");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Use the same archive implementation as the EAS CLI selected by npm exec. */
function loadArchiveCopier(): CopyBuildArchive {
  const searchPath = env.PATH ?? "";
  const easPackage = searchPath
    .split(delimiter)
    .map(resolveEasPackage)
    .find(existsSync);
  assert(easPackage, "Run npm run test:eas-archive to provide the EAS CLI.");
  const { makeShallowCopyAsync } = requireFromProject(
    join(dirname(easPackage), "build/vcs/local.js"),
  ) as {
    readonly makeShallowCopyAsync: CopyBuildArchive;
  };
  return makeShallowCopyAsync;

  /** Find the CLI installation next to an executable directory on npm's PATH. */
  function resolveEasPackage(bin: string): string {
    return resolve(bin, "../eas-cli/package.json");
  }
}

/** Verify that the exact vendored contract installed in EAS agrees with the project's lockfile. */
function verifyVendoredContract(): string {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as {
    packages: Record<string, { resolved: string; integrity: string }>;
  };
  const contract = lock.packages["node_modules/@arow/contract"];
  assert(
    contract?.resolved.startsWith("file:vendor/"),
    "Missing vendored contract lock entry.",
  );
  const contractArchive = contract.resolved.slice("file:".length);
  const digest = createHash("sha512")
    .update(readFileSync(contractArchive))
    .digest("base64");
  assert.equal(
    contract.integrity,
    `sha512-${digest}`,
    "The contract archive differs from the lockfile.",
  );
  return contractArchive;
}

/** Include required build inputs and representative future files that must remain uploadable. */
function requiredArchiveEntries(contractArchive: string): readonly string[] {
  return [
    ".npmrc",
    "package.json",
    "package-lock.json",
    "app.json",
    "script/build",
    contractArchive,
    "script/build/check-railway-assets.ts",
    "script/build/future-check.ts",
    "src/app/_layout.tsx",
    "src/statics/lignes-par-type.geojson",
    "src/statics/railway_reference.sqlite",
    "assets/images/icon.png",
    "modules/arow-mock-location/app.plugin.js",
    "modules/arow-mock-location/android/src/main/AndroidManifest.xml",
  ];
}

/** Copy real build inputs and supply fixtures for rules that anticipate absent paths. */
function prepareArchiveSource({
  source,
  contractArchive,
  required,
}: {
  readonly source: string;
  readonly contractArchive: string;
  readonly required: readonly string[];
}): void {
  const actualInputs = [
    ".easignore",
    ".npmrc",
    "package.json",
    "script/build",
    "package-lock.json",
    contractArchive,
    "src/statics/lignes-par-type.geojson",
    "src/statics/railway_reference.sqlite",
  ];
  for (const path of actualInputs) {
    assert(
      existsSync(path),
      `Missing ${path}. Run npm run database:setup to prepare the railway assets.`,
    );
    cpSync(path, join(source, path), { recursive: true });
  }
  // Archive rules also cover file names that need not exist in the checkout.
  for (const path of [...EXCLUDED_EAS_FIXTURES, ...required]) {
    const fixture = join(source, path);
    if (!existsSync(fixture)) {
      mkdirSync(dirname(fixture), { recursive: true });
      writeFileSync(fixture, "");
    }
  }
}

/** Report the exact path when EAS includes an excluded file or omits a required input. */
function verifyArchiveEntries(
  archive: string,
  required: readonly string[],
): void {
  for (const path of EXCLUDED_EAS_FIXTURES) {
    assert(
      !existsSync(join(archive, path)),
      `Unexpected EAS archive entry ${path}`,
    );
  }
  for (const path of required) {
    assert(
      existsSync(join(archive, path)),
      `Missing EAS archive entry ${path}`,
    );
  }
}

/** Evaluate post-install from the archived lockfile so local dependencies cannot conceal missing inputs. */
function runUploadedBuildHook(archive: string): void {
  // Install from the uploaded lockfile and archive before calling the hook.
  execFileSync(
    "npm",
    [
      "ci",
      "--include=dev",
      "--ignore-scripts",
      "--prefer-offline",
      "--no-audit",
      "--no-fund",
    ],
    { cwd: archive, stdio: "inherit" },
  );
  execFileSync("npm", ["run", "eas-build-post-install"], {
    cwd: archive,
    stdio: "inherit",
  });
}

void checkEasBuildArchive().catch(reportArchiveFailure);

/** Make a failed archive or build-hook check visible to the invoking process. */
function reportArchiveFailure(cause: unknown): void {
  console.error(cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
}
