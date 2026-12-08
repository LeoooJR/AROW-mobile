# Maestro test context

These instructions apply to the Maestro configuration and flows under
`.maestro/`.

## Journey maintenance

- Use `journeys/` for end-to-end user goals, `features/` for focused regression
  checks, `subflows/` for reusable units, and `setup/` for system preparation.
  Give executable flows a unique name and the matching `journey`, `feature`, or
  `setup` tag. Subflows are never suite entry points. Include setup in the suite
  only by explicit filename. `npm run check:validation` enforces this layout,
  parses YAML, and checks flow references, cycles, and ordered names.
- State preconditions and persistent device changes in each executable flow.
  Include cleanup for temporary changes on success and failure, or explicitly
  document the manual restoration required. Setup flows intentionally establish
  state; name that state. Do not depend on an undocumented preceding test.
- Shared preparation must fail when startup fails. Do not add retries or press
  Retry in subflows. Recovery belongs in a named scenario with assertions before
  and after the user retries. Do not relax assertions to accommodate tool hangs.
- Shared preparation performs only the steps needed to establish its state.
  Put feature regressions such as plus/minus interactions in named feature flows.
- Choose permission-change mechanisms explicitly in the parent flow. Settings
  helpers must fail when Android blocks the operation; never fall back to the
  permission test API. Keep API-driven transitions in separately named flows.
- Use `launchApp` with `permissions: {}` when permission state is under test,
  then the strict map-ready subflow. Connect a development client to its saved
  project once. Do not send repeated Expo development URLs to recover startup;
  they can restart the runtime and confound the scenario.
- Keep device diagnostics separate from UI assertions. A visible running label
  does not prove injection; a Stop button disappearing does not prove native
  cleanup. Describe the guarantees of each maintained command and any separate
  local checks. Never link maintained coverage to ignored diagnostic scripts.
- Selector `checked` values must be literal booleans. For an environment-driven
  choice, branch using `runFlow.when.true` and use a literal selector in each branch.

- Model tests as durable, goal-driven user journeys. Evolve an existing flow as
  its product workflow grows instead of documenting or naming it after one
  temporary implementation stage.
- Treat `.maestro/config.yaml` as the source of truth for the configured suite
  and execution order.
- Follow the [Android validation guide](../docs/agents/android.md#maestro-validation) to select flows and report coverage.
- Keep device selection explicit when more than one Android target may be
  connected. Automated local runs must target an `emulator-*` serial and must
  not select a physical device.

## Recording

Follow the requested evidence format. For video, record the selected feature
after all selected validation flows pass. Use the confirmed emulator serial
and flow path from [Run a flow](README.md#run-a-flow). Run these commands
from the repository root with `maestro` and `adb` on `PATH`.

```bash
mkdir -p .maestro/artifacts
AROW_VIDEO="$(basename "$AROW_FLOW" .yaml)-recording.mp4"
maestro --device "$AROW_EMULATOR_SERIAL" record --local "$AROW_FLOW" ".maestro/artifacts/$AROW_VIDEO"
```

If Maestro cannot produce a usable video, start ADB recording on the same emulator:

```bash
adb -s "$AROW_EMULATOR_SERIAL" shell screenrecord --bit-rate 2000000 "/sdcard/$AROW_VIDEO"
```

Run the same flow in a second terminal with the same serial and flow path.
When it finishes, stop recording with Ctrl+C in the first terminal. If the flow
passed, copy the video for review:

```bash
adb -s "$AROW_EMULATOR_SERIAL" pull "/sdcard/$AROW_VIDEO" ".maestro/artifacts/$AROW_VIDEO"
```

Present only a passing run. Keep recordings in the ignored artifacts directory.
