# Develop AROW Mobile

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

To test location simulation, enable Android location services, grant AROW
approximate or precise location access, and select **AROW-mobile** as the mock
location app in Developer options. [Try a recorded milestone](search-to-simulation.md).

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

- Run `npm run check` for static checks and `npm run test:ci` for tests that
  run without the production railway data.
- If the change depends on the bundled data, prepare the assets and run
  `npm test` for the full local suite.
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
