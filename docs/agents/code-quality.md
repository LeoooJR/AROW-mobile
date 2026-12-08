# Choose the owning module

Before moving code or adding a cross-layer import, trace the caller and the
dependency. Keep the behavior with the layer that owns it. For example, when a
primitive needs feature state, let its caller supply the value or callback.

If ownership is unclear or an import is rejected, consult the
[architecture checker](../../script/ci/architecture/check.ts) and its
[boundary tests](../../script/ci/architecture/check.node.test.ts) for the
applicable rule and exceptions. For a tool that runs during EAS Build, check
[which dependencies ship in the build archive](../../script/README.md#dependencies-and-upload-boundary).

Run `npm run check:architecture` for focused feedback on a boundary change.
Use the [validation guide](validation.md) for the remaining checks.
