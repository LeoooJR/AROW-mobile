package expo.modules.arowmocklocation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Test

class SimulationRefreshTest {
  private val running = NativeRunningSnapshot(MockCoordinates(45.74744, 4.85933))

  /** Schedule another update only after the current fix has been applied. */
  @Test
  fun healthyMockedReadinessInjectsBeforeScheduling(): Unit {
    val events = mutableListOf<String>()
    refreshSimulation(running,
      { events.add("check"); NativeReadiness.Ready },
      { events.add("inject") },
      { error("No failure expected") },
      { events.add("schedule") },
      { error("No interruption expected") },
    )
    assertEquals(listOf("check", "inject", "schedule"), events)
  }

  /** Losing a prerequisite requires cleanup before the service can publish another fix. */
  @Test
  fun mockedPrerequisiteFailuresRequestCleanupWithoutInjectionOrScheduling(): Unit {
    for (code in NativeReadinessErrorCode.entries) {
      val events = mutableListOf<String>()
      refreshSimulation(running,
        { NativeReadiness.Failed(code) },
        { error("Must not inject") },
        { assertEquals(code.executionCode, it); events.add("cleanup"); NativeErrorSnapshot(it, NativeProviderOwnership.RELEASED) },
        { error("Must not schedule") },
        { assertEquals(code.executionCode, it.code); assertFalse(it.ownsProviders); events.add("warn") },
      )
      assertEquals(listOf("cleanup", "warn"), events)
    }
  }

  /** Preserve the distinction between an unavailable readiness check and a failed location update. */
  @Test
  fun mockedReadinessExceptionIsNotReportedAsInjectionFailure(): Unit {
    refreshSimulation(running,
      { error("check unavailable") },
      { error("Must not inject") },
      { assertEquals(NativeErrorCode.READINESS_CHECK_FAILED, it); NativeErrorSnapshot(it, NativeProviderOwnership.RELEASED) },
      { error("Must not schedule") },
      { assertEquals(NativeErrorCode.READINESS_CHECK_FAILED, it.code) },
    )
  }

  /** An injection exception ends the current refresh sequence and releases resources. */
  @Test
  fun mockedInjectionExceptionCleansUpAndTerminatesRefreshes(): Unit {
    refreshSimulation(running,
      { NativeReadiness.Ready },
      { error("injection failed") },
      { assertEquals(NativeErrorCode.APPLY_FAILED, it); NativeErrorSnapshot(it, NativeProviderOwnership.RELEASED) },
      { error("Must not schedule") },
      { assertEquals(NativeErrorCode.APPLY_FAILED, it.code) },
    )
  }

  /** A failed cleanup must remain actionable and leave no future tick scheduled. */
  @Test
  fun mockedCleanupFailureRetainsActionableOwnershipAndNeverSchedules(): Unit {
    val cleanup = NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RETAINED)
    refreshSimulation(running,
      { NativeReadiness.Failed(NativeReadinessErrorCode.LOCATION_SERVICES_DISABLED) },
      { error("Must not inject") },
      { cleanup },
      { error("Must not schedule") },
      { assertSame(cleanup, it) },
    )
  }

  /** An already queued callback cannot reactivate a stopped or interrupted simulation. */
  @Test
  fun queuedTickAfterInterruptionOrStopDoesNothing(): Unit {
    for (state in listOf(NativeStoppedSnapshot, NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RETAINED))) {
      refreshSimulation(state,
        { error("Must not check") },
        { error("Must not inject") },
        { error("Must not clean up twice") },
        { error("Must not schedule") },
        { error("Must not warn twice") },
      )
    }
  }
}
