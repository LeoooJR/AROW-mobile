package expo.modules.arowmocklocation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class SimulationStopCommandTest {
  /** Prevent a queued refresh from installing a fix during notification Stop. */
  @Test
  fun mockedSuccessfulStopCancelsRefreshesBeforeCleanupAndTermination(): Unit {
    val events = mutableListOf<String>()
    val handled = handleSimulationStopCommand(MockLocationService.ACTION_STOP, SimulationStopActions(
      cancelRefreshes = { events.add("cancel") },
      stop = {
        events.add("cleanup")
        NativeStoppedSnapshot
      },
      clearInterruption = { events.add("clear") },
      reportFailure = { error("No failure expected") },
      terminateService = { events.add("terminate") },
    ))
    assertTrue(handled)
    assertEquals(listOf("cancel", "cleanup", "clear", "terminate"), events)
  }

  /** Keep the failed provider claim visible to the user after notification Stop. */
  @Test
  fun mockedCleanupFailureIsReportedWithOwnershipInsteadOfClaimingSuccess(): Unit {
    val failure = NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RETAINED)
    val events = mutableListOf<String>()
    assertTrue(handleSimulationStopCommand(MockLocationService.ACTION_STOP, SimulationStopActions(
      cancelRefreshes = { events.add("cancel") },
      stop = { failure },
      clearInterruption = { error("Must not clear failure feedback") },
      reportFailure = { reported ->
        assertSame(failure, reported)
        events.add("warn")
      },
      terminateService = { events.add("terminate") },
    )))
    assertEquals(listOf("cancel", "warn", "terminate"), events)
  }

  /** A repeated Stop cannot be mistaken for an activation request. */
  @Test
  fun repeatedMockedStopsAndStaleRequestsNeverFallThroughToActivation(): Unit {
    var cleanups = 0
    var terminations = 0
    val repeatCount = 3
    val actions = SimulationStopActions(
      cancelRefreshes = {},
      stop = {
        cleanups++
        NativeStoppedSnapshot
      },
      clearInterruption = {},
      reportFailure = { error("No failure expected") },
      terminateService = { terminations++ },
    )
    repeat(repeatCount) {
      assertTrue(handleSimulationStopCommand(MockLocationService.ACTION_STOP, actions))
    }
    assertEquals(repeatCount, cleanups)
    assertEquals(repeatCount, terminations)
  }

  /** Stop handling must leave other service actions to their owning branch. */
  @Test
  fun unrelatedCommandsDoNotRunMockedStopOperations(): Unit {
    val actions = SimulationStopActions(
      cancelRefreshes = { error("Must not cancel") },
      stop = { error("Must not stop") },
      clearInterruption = { error("Must not clear") },
      reportFailure = { error("Must not warn") },
      terminateService = { error("Must not terminate") },
    )
    for (action in listOf(null, MockLocationService.ACTION_START, "unknown")) {
      assertFalse(handleSimulationStopCommand(action, actions))
    }
  }

  /** Terminate the service even if Android cannot post the cleanup notification. */
  @Test
  fun mockedFeedbackFailureStillTerminatesTheService(): Unit {
    var terminated = false
    try {
      handleSimulationStopCommand(MockLocationService.ACTION_STOP, SimulationStopActions(
        cancelRefreshes = {},
        stop = { NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RETAINED) },
        clearInterruption = {},
        reportFailure = { throw IllegalStateException("Notification unavailable") },
        terminateService = { terminated = true },
      ))
      error("Expected mocked failure")
    } catch (exception: IllegalStateException) {
      assertEquals("Notification unavailable", exception.message)
      assertTrue(terminated)
    }
  }
}
