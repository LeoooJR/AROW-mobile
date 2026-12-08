# Run the Android Maestro flows

Run one flow for the behavior you want to check. Choose a [journey](journeys/) for
an end-to-end user goal or a [feature flow](features/) for a focused regression.
Read its preconditions before running it alone. Run commands from the repository root.

## Prepare the emulator

Follow the [Android development setup](../docs/development.md#get-started) to
prepare the railway assets and install the development client on a booted AVD.
Install Maestro if needed. Run `adb devices -l` and identify the serial for
that same emulator. Use the AVD name for the build helper and the
`emulator-*` serial for Maestro.

## Run a flow

The development client uses Metro on port 8081. Reuse the Metro server from the build helper. If it has stopped, start it in one terminal and leave it running:

```bash
./script/development/start_dev_client.sh --dev-client
```

In another terminal, substitute the serial you confirmed with `adb devices -l`.
This example checks recovery after location permission is denied.

```bash
export AROW_EMULATOR_SERIAL=emulator-5554
maestro --device "$AROW_EMULATOR_SERIAL" test .maestro/journeys/manage-location-permission.yaml
```

## Flows with special prerequisites

For location accuracy, choose the [permission API flow](features/manage-location-accuracy.yaml)
to exercise permission states or the [Android Settings flow](features/manage-location-permission-settings.yaml)
to test real Settings transitions. If Android blocks the change, the Settings flow
must fail. For process-restart checks, prefer a standalone preview. Verify native
coordinates, advancing fix timestamps and provider cleanup independently of the UI.

Before running the [notification permission journey](journeys/manage-simulation-notification.yaml),
select AROW as the mock-location app. Reset notification consent on the confirmed
emulator so Android can show the first-request prompt. Maestro's `notifications: unset`
leaves the denial flags in place.

```bash
adb -s "$AROW_EMULATOR_SERIAL" shell pm revoke com.leooojrrr.AROWmobile android.permission.POST_NOTIFICATIONS
adb -s "$AROW_EMULATOR_SERIAL" shell pm clear-permission-flags com.leooojrrr.AROWmobile android.permission.POST_NOTIFICATIONS user-set user-fixed
```

## Run the configured suite

The [suite configuration](config.yaml) runs the missing-provider journey before
selecting AROW as the mock-location app for active simulation tests. Include
system setup by explicit filename. Subflows run through their parent flows.

Before running the suite, record the emulator's current **Select mock location app**
setting in Developer options. If AROW is selected, choose **Nothing** so the first
mock-location check exercises the missing-provider error. Keep Developer options
and USB debugging enabled. After the run, including failure or interruption,
stop any active simulation, restore the original selection, and verify it in Settings.

Run the suite against the confirmed emulator:

```bash
adb -s "$AROW_EMULATOR_SERIAL" reverse tcp:8081 tcp:8081
maestro --device "$AROW_EMULATOR_SERIAL" test .maestro
```

When authoring flows, follow the [cleanup and recording rules](CONTEXT.md). Run
`npm run check:validation` to validate YAML, references and suite order.
