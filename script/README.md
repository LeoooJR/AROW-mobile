# Repository tooling

Run commands from the repository root. To add a tool, choose its directory by
where it runs and whether EAS Build needs it.

| Area           | Responsibility                                                                                                     | Sent to EAS Build? |
| -------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------ |
| `build/`       | Build entry points; verify the bundled railway GeoJSON and SQLite before native compilation                        | Yes                |
| `data/`        | Download pinned sources, generate reference assets and import reports, and validate the complete local audit trail | No                 |
| `ci/`          | Architecture rules, validation-tooling checks, and EAS archive contract tests                                      | No                 |
| `development/` | Local Android builds, release previews, and Metro startup                                                          | No                 |
| `local/`       | Disposable task-specific investigations; only `.gitkeep` is tracked                                                | No                 |

## Commands and environments

| Command                          | Intended use                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run database:setup`         | Local data preparation; downloads pinned inputs and stages/validates outputs before promotion                |
| `npm run database:check`         | Full local data validation, including the import report; used before development and dataset-dependent tests |
| `npm run build:check-assets`     | Offline verification of the two assets shipped with the application                                          |
| `npm run eas-build-post-install` | EAS lifecycle hook; runs only `build:check-assets` and needs no importer or report                           |
| `npm run check`                  | Local/CI architecture, validation layout, formatting, lint, and type checks                                  |
| `npm run test:ci`                | Asset-independent Jest tests; no dataset download, Metro, or emulator                                        |
| `npm test`                       | Full local Jest tests, with the normal dataset precheck                                                      |
| `npm run test:e2e`               | Full configured Maestro suite; see the Maestro guide for an individual flow or explicit device selection     |

CI runs `check` and `test:ci` independently. HTTP integration tests need
permission to listen on localhost. To exercise the app on a device, follow the
[Android workflow](../docs/agents/android.md) and [Maestro guide](../.maestro/README.md).

For local builds, use [the development helpers](../docs/development.md#get-started)
with an explicitly selected, booted AVD. Existing Codex actions use the
`script/build_and_run.sh` compatibility launcher.

## Dependencies and upload boundary

The build hook imports only the offline asset validator from `@arow/contract`
along with its own tools and Node built-ins. The data commands delegate to the
contract's Node entry points. The application uses the domain and reference
exports. `npm run check:architecture` enforces these boundaries, including
type-only imports. Use literal import specifiers in the build hook.

EAS uploads `script/build/` and the package archive in `vendor/`. Local data
commands, tests and the import report stay outside the EAS archive.

After preparing the railway assets, run `npm run test:eas-archive` to verify the
upload contents. The check installs dependencies from the copied archive’s
lockfile and runs its post-install hook.

## Local experiments

Use `script/local/` for a one-off investigation and `.maestro/artifacts/` for
diagnostic output. Both are ignored. Use repository-relative paths and explicit
emulator serials. Keep maintained imports and documentation links independent
of these local files so they work on a fresh checkout.

Promote a script when a recurring task needs it. Move it to the owning area,
give it a stable interface and tests, and document the validation command and
what it proves. `npm run check:validation` rejects force-added local files.
