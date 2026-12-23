package expo.modules.arowmocklocation

/** Group the cleanup and feedback actions owned by the active simulation service. */
internal class SimulationStopActions(
  val cancelRefreshes: () -> Unit,
  val stop: () -> NativeStopResult,
  val clearInterruption: () -> Unit,
  val reportFailure: (NativeErrorSnapshot) -> Unit,
  val terminateService: () -> Unit,
)

/** Handle notification Stop without entering the service's activation path. */
internal fun handleSimulationStopCommand(action: String?, actions: SimulationStopActions): Boolean {
  if (action != MockLocationService.ACTION_STOP) return false
  try {
    actions.cancelRefreshes()
    when (val result = actions.stop()) {
      is NativeStoppedSnapshot -> actions.clearInterruption()
      is NativeErrorSnapshot -> actions.reportFailure(result)
    }
  } finally {
    actions.terminateService()
  }
  return true
}
