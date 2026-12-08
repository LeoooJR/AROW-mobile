# Codex command rules

Use these rules when running AROW development commands from the repository root.
Keep tool names resolvable through `PATH` so the same rules work across contributor
machines. Keep home directories, local SDK paths and host-specific temporary
paths out of shared rules.

## Android targets

Confirm the emulator before a device change and pass its supported serial
explicitly. Read-only `android screen capture` can inspect the Android CLI's
active target. Save screenshots and recordings in `.maestro/artifacts/`.
See the [Android workflow](../../docs/agents/android.md) for authorization and cleanup.

## Check a rule change

When changing the supported emulator range, update the serial lists and their
`match` and `not_match` examples together. Run `codex execpolicy check` with
a separate `--rules` argument for every rule file in this directory. Check both
an allowed emulator command and its physical-device counterpart. The emulator
command should match the intended rule and the physical-device command should
remain unmatched.
