# Develop AROW Mobile

For [static checks and CI tests](#code-quality-and-testing), you can skip
Android setup and the railway data download.

## Get started

Run commands from the repository root. You need Node.js 24 or newer, npm, Java,
the Android SDK, the `android` CLI, and an Android Virtual Device (AVD).

1. Install dependencies and generate the bundled railway data. Rerun
   `npm run database:setup` if a build reports missing or invalid railway assets.

   ```bash
   npm ci
   npm run database:setup
   ```

2. Boot your emulator. Replace `medium_phone` with its **AVD name** in the
   command below. The helper builds and installs the native development client,
   starts or reuses Metro, and opens AROW on the emulator.

   ```bash
   ./script/development/build_dev_client.sh --device medium_phone
   ```

Once the map opens, choose how to test it.

- To [simulate a recorded milestone](search-to-simulation.md), follow the
  walkthrough to select AROW as the mock location app.
- To [run Maestro](../.maestro/README.md), use the initial settings for your
  flow. The configured suite checks the missing-provider error before it
  selects AROW.

## Railway reference assets

Mobile installs the vendored `@arow/contract` package for railway data
preparation and lookups. Use the package exports and their installed TypeScript
declarations to check the available APIs. See the
[Expo SQLite provider](../src/features/railway-reference/provider.tsx) for how
Mobile calls `@arow/contract/reference/repository` and the
[package provenance](../vendor/README.md) for the installed version.

Run `npm run database:setup` to generate the SQLite database, line GeoJSON,
and import report under `src/statics/`. Run `npm run database:check` to verify
the local outputs with their audit report. EAS builds ship SQLite and GeoJSON
and check them offline. See [repository tooling](../script/README.md#commands-and-environments).

The Expo SQLite provider imports the bundled database into a versioned device
file and reuses that copy on later launches. If you regenerate local assets
with the current package and need the development app to import a fresh copy,
stop the app and remove only its imported railway database.

## Everyday development

Leave Metro running while you edit JavaScript or TypeScript. Save your change
and exercise the affected behavior in the app. If Metro has stopped, restart it
and press **a** to open the installed Android client.

```bash
./script/development/start_dev_client.sh --dev-client
```

After changing native code, native dependencies, or Expo configuration, rerun
the development build command on the booted emulator.

## Code quality and testing

From the repository root, install dependencies with `npm ci` using Node.js 24
or newer. Run `npm run check` for static checks, then choose a test suite.

- For changes independent of the bundled railway data, run `npm run test:ci`.
  The [CI suite](../jest.ci.config.js) skips the bundled GeoJSON and SQLite
  schema tests.
- For changes that depend on the bundled data, run `npm test`. If the assets
  or import report are missing, run `npm run database:setup` first. The full
  suite validates them before Jest starts.
- For app behavior, exercise the change on the emulator. Use the
  [validation guide](agents/validation.md) to choose additional checks and the
  [Maestro guide](../.maestro/README.md) to run a matching journey.

## Local Android preview

To test a cold launch or use the app without Metro, install the standalone
preview on your booted emulator.

```bash
./script/development/build_and_run_preview.sh --device medium_phone
```

The preview shares the development client's app ID. To resume editing with
Metro, reinstall the development client using the build command above.

## Shared Android preview and OTA updates

To share an internal APK, validate the local assets, build the preview, and
send teammates the EAS installation link. Installing over a local build
requires a matching signing key.

```bash
npm run database:check
npx --yes eas-cli@27.4.1 build --platform android --profile preview
```

For a compatible JavaScript or asset update, first confirm the `preview`
channel points to the intended preview branch and is separate from production.
Replace `<description>` with a summary of the change.

```bash
npm run database:check
npx --yes eas-cli@27.4.1 update --channel preview --platform android --environment preview --message "<description>"
```

Allow two cold launches for the device to download and apply the update.
Changes to the native runtime require a new build.
