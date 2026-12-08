# Android workflow and validation

Read this guide before operating an Android device, emulator, ADB, Metro, or the
Android SDK for a task. Build and launch commands live in the
[development guide](../development.md).

## Emulator authorization

Treat a running Android emulator as disposable development infrastructure, not
as a user-owned physical device. Once the target has been confirmed as an
emulator (for example, its ADB serial starts with `emulator-`), agents have
standing authorization to perform reversible testing operations without asking
the user for approval.

Emulator operations that do not require approval include:

- listing, starting, stopping, and inspecting configured emulators;
- building, installing, reinstalling, uploading, and launching development or
  test APKs;
- starting, stopping, reconnecting, and reloading Metro or an Expo development
  client;
- using ADB to tap, type, swipe, navigate, press keys, open activities, force
  stop test apps, configure port forwarding, and read logs;
- inspecting the UI hierarchy and capturing or reading screenshots;
- setting temporary test state such as mock coordinates, theme, orientation,
  network conditions, and reversible runtime permissions.

Do not request approval merely because one of these commands needs access to
ADB, the Android SDK, emulator metadata, or the emulator process. When a real
device and an emulator are connected simultaneously, always pass the explicit
emulator serial or device identifier so commands cannot reach the real device.

This standing authorization does not cover:

- any operation targeting a physical Android device;
- wiping emulator or application data, factory resets, deleting an AVD,
  removing irreplaceable emulator files, or other destructive or irreversible
  actions;
- installing or updating host SDKs, tools, system packages, or dependencies;
- changing host security settings, credentials, signing material, or unrelated
  project state.

For those operations, follow the normal approval and destructive-action rules.
If the target cannot be proven to be an emulator, treat it as a physical device
and ask before mutating it.

## Maestro validation

Before a long run, inspect tool versions, AVD API/boot state, available `/data`
storage, installed build type, and ADB connectivity. For a development client,
also check Metro and port forwarding. Try a short launch/input smoke check before
investing in a full journey. Do not install/update host tools without authorization.

Choose the build before testing: prefer a standalone preview for process-death,
cold-start, or connectivity scenarios where Metro/the development launcher would
confound the result. Use a development client for the edit loop. Record which
build supplied each result; a successful preview run is not a successful full
development-client journey.

After a repeated infrastructure failure, stop rerunning the whole scenario.
Capture the failure, reduce it to a small probe, identify app versus tool/build
behavior, then make one justified adjustment. Do not accumulate retries.

Before changing device settings, save their actual initial values in local
artifacts (including absent settings, not guessed defaults). Restore them on
success, failure, and interruption using a cleanup hook/trap where possible;
verify the resulting state independently. Never turn off Developer options or
USB debugging. Preserve application data. Stop simulation and verify native
service/provider cleanup before leaving the emulator. If a different build was
installed for validation, restore the original build type and its connection.

Read [`.maestro/CONTEXT.md`](../../.maestro/CONTEXT.md) before changing or running
journeys or creating recordings. It contains the commands and maintenance rules.

Find candidate flows in the [journeys](../../.maestro/journeys/) and
[features](../../.maestro/features/) by the changed user action or outcome.
Read their preconditions, assertions and any subflows they call. Before running
them, say which assertion reaches the changed path and which plausible
regressions the selection covers. Run the full suite when the scope warrants it
or the user requests it.

If the change affects native injection, verify the coordinates and advancing
timestamps on the emulator. For cleanup, verify service shutdown and removal
of owned providers. If cleanup fails, check that the user can retry.

Every selected flow must pass before reporting validation as successful. Report
any behavior the flows leave unverified and the result of any focused live check.

After validation passes, provide recordings of the changed behavior unless the
user requested a different evidence format. Follow the [recording procedure](../../.maestro/CONTEXT.md#recording).
