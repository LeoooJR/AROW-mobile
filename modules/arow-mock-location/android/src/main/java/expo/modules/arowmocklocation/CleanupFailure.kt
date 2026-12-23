package expo.modules.arowmocklocation

/** Identify a confirmed remedy without weakening the retained cleanup claim. */
internal fun diagnoseCleanupFailure(
  ownedProviders: Set<String>,
  mockProviderSelected: () -> Boolean?,
): NativeErrorSnapshot {
  val providerOwnership = NativeProviderOwnership.fromProviders(ownedProviders)
  val selected = if (providerOwnership == NativeProviderOwnership.RETAINED) {
    try {
      mockProviderSelected()
    } catch (exception: Exception) {
      null
    }
  } else null
  val code = if (selected == false) NativeErrorCode.MOCK_PROVIDER_NOT_SELECTED
    else NativeErrorCode.CLEANUP_FAILED
  return NativeErrorSnapshot(code, providerOwnership)
}
