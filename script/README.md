# Repository tooling

Run commands from the repository root. To add a tool, choose its directory by
where it runs and whether EAS Build needs it.

| Area           | Responsibility                                                                                                         | Sent to EAS Build? |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `build/`       | Build entry points; verify the bundled railway GeoJSON and SQLite before native compilation                            | Yes                |
| `shared/`      | Node-only railway asset contracts, normalization, and read-only database validation used by build and data preparation | Yes                |
| `data/`        | Download pinned sources, generate reference assets and import reports, and validate the complete local audit trail     | No                 |
| `ci/`          | Architecture rules, validation-tooling checks, and EAS archive contract tests                                          | No                 |
| `development/` | Local Android builds, release previews, and Metro startup                                                              | No                 |
| `local/`       | Disposable task-specific investigations; only `.gitkeep` is tracked                                                    | No                 |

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

`build/` may import its own modules, `script/shared/`, root `shared/`, and Node
built-ins. `script/shared/` may import its own modules, root `shared/`, and Node
built-ins. Neither area may import data preparation, CI, development helpers,
application modules, or third-party runtime packages. Data preparation uses
shared validators rather than importing build entry points. Application code
must not import repository tooling. `npm run check:architecture` enforces these
boundaries, including type-only imports. Keep import specifiers literal so the
checker can resolve the uploaded dependency graph.

`.easignore` excludes `script/*` by default and admits only `build/` and `shared/`.
Tests and Markdown are still excluded by the global rules. Put a new tool in its
owning area: normal additions need no ignore-file change. A genuinely new area
needs an explicit ownership/boundary decision and starts excluded from EAS.

After preparing the railway assets, run `npm run test:eas-archive` to verify the
upload contents and run the post-install hook from the copied tree.

## Local experiments

Use `script/local/` for a one-off investigation and `.maestro/artifacts/` for
diagnostic output. Both are ignored. Use repository-relative paths and explicit
emulator serials. Keep maintained imports and documentation links independent
of these local files so they work on a fresh checkout.

Promote a script when a recurring task needs it. Move it to the owning area,
give it a stable interface and tests, and document the validation command and
what it proves. `npm run check:validation` rejects force-added local files.
