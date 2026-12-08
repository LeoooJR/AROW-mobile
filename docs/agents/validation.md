# Validate a change

Start with the smallest check that exercises the change. Apply each relevant
rule below. Run commands from the repository root.

- **Formatting.** Check changed human-authored files supported by Prettier with
  `npx prettier --check <files>`. For Markdown, use
  `npx prettier --check --ignore-path /dev/null <files>`. For prose-only edits,
  verify affected links and finish here. If an executable example or
  configuration changed, validate that change too.
- **JavaScript, TypeScript or architecture.** Run the relevant tests and
  `npm run check`. Choose the [test suite](../development.md#code-quality-and-testing)
  that includes the affected behavior, especially when it depends on bundled railway data.
- **Dependencies or Expo configuration.** Run `npx expo install --check` and
  the diagnostic for the changed configuration.
- **Metro, styling, routing, native modules or platform boundaries.** Verify
  the bundle for each affected platform.
- **Application behavior.** Exercise the changed path on an Android virtual
  device. For device-only behavior, try Expo Go first when it supports the
  feature. Use a development build when it requires custom native modules.
  Follow the [Android workflow](android.md) before operating the device and
  for Maestro flow selection, recording and build-specific scenarios.

If test infrastructure fails, isolate the failure before changing shared test
setup. Preserve the expected application behavior and rerun affected callers
after a fix.

Report what each check established. Distinguish unit, UI, native and manual
evidence. For device checks, name the build, any retries and any simulated
substitute for a user action. A mocked platform call establishes only what the
caller requested. If an applicable check failed, was skipped or was unavailable,
explain why and identify the behavior that remains unverified.
