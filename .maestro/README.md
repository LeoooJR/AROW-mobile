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

Set the serial in the terminal where you'll run Maestro. Replace the example
with the serial you confirmed.

```bash
export AROW_EMULATOR_SERIAL=emulator-5554
```

The development client uses Metro on port 8081. Reuse the Metro server from the
build helper. If it has stopped, restart it in a separate terminal and leave it
running.

```bash
./script/development/start_dev_client.sh --dev-client
```

## Run a flow

Check **Select mock location app** in Developer options before picking a
simulation test. [Resolve a milestone with location access](journeys/mock-phone-location.yaml)
expects AROW to be unselected and checks the start error.
[Simulate milestones across permission API changes](features/manage-location-accuracy.yaml)
requires AROW to be selected and checks the running and stopped controls.

In the terminal with the confirmed serial, replace the example path with the
repository-relative path of your flow.

```bash
export AROW_FLOW=".maestro/<directory>/<flow>.yaml"
maestro --device "$AROW_EMULATOR_SERIAL" test "$AROW_FLOW"
```

## Flows with special prerequisites

When testing a permission transition through Android Settings, check that the
flow performs that transition through Settings. A permission API call can
establish the same device state while skipping the interaction under test.

When a simulation flow needs the first notification permission prompt, select
AROW as the mock-location app and reset notification consent on the confirmed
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
