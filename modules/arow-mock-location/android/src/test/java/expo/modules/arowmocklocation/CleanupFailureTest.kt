package expo.modules.arowmocklocation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CleanupFailureTest {
  private val ownedProviders = setOf("gps", "network")

  /** A confirmed mock-provider revocation gives the user a remedy without discarding the claim. */
  @Test
  fun mockedRevocationRetainsOwnershipAndNamesTheMissingMockSelection(): Unit {
    assertEquals(NativeErrorSnapshot(NativeErrorCode.MOCK_PROVIDER_NOT_SELECTED, NativeProviderOwnership.RETAINED),
      diagnoseCleanupFailure(ownedProviders) { false })
  }

  /** Unconfirmed revocation must not be presented as the cause of failed cleanup. */
  @Test
  fun mockedRestoredOrUnknownSelectionKeepsGenericCleanupFailure(): Unit {
    for (selected in listOf(true, null)) {
      assertEquals(NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RETAINED),
        diagnoseCleanupFailure(ownedProviders) { selected })
    }
  }

  /** A failed diagnostic lookup cannot establish that the mock provider was revoked. */
  @Test
  fun mockedSelectionExceptionDoesNotInventARevocation(): Unit {
    assertEquals(NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RETAINED),
      diagnoseCleanupFailure(ownedProviders) { error("AppOps unavailable") })
  }

  /** There is no reason to query the platform after all provider claims have cleared. */
  @Test
  fun noRetainedClaimDoesNotRunTheMockedDiagnostic(): Unit {
    assertEquals(NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RELEASED),
      diagnoseCleanupFailure(emptySet()) { error("Must not check selection") })
  }

  /** Each cleanup retry uses the current platform state and preserves outstanding claims. */
  @Test
  fun mockedRetriesRecheckSelectionWithoutDiscardingFailedClaims(): Unit {
    val ownership = MockProviderOwnership(setOf("gps", "network")) {}
    var selected = false
    repeat(2) {
      assertFalse(ownership.releaseAll { error("Mock authority revoked") })
      assertEquals(NativeErrorCode.MOCK_PROVIDER_NOT_SELECTED,
        diagnoseCleanupFailure(ownership.providers) { selected }.code)
    }
    selected = true
    assertFalse(ownership.releaseAll { error("Other cleanup failure") })
    assertEquals(NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RETAINED),
      diagnoseCleanupFailure(ownership.providers) { selected })
    assertTrue(ownership.releaseAll {})
  }

  /** Recovered claims must produce the same actionable retry state as in-process claims. */
  @Test
  fun recoveredClaimsUseTheSameMockedDiagnosticAndRemainRetryable(): Unit {
    var saved = setOf("gps", "network")
    val recovered = MockProviderOwnership(saved) { saved = it }
    assertFalse(recovered.releaseAll { error("Authority still absent after restart") })
    assertEquals(NativeErrorSnapshot(NativeErrorCode.MOCK_PROVIDER_NOT_SELECTED, NativeProviderOwnership.RETAINED),
      diagnoseCleanupFailure(recovered.providers) { false })
    assertEquals(setOf("gps", "network"), saved)
    assertTrue(recovered.releaseAll {})
    assertTrue(saved.isEmpty())
  }
}
