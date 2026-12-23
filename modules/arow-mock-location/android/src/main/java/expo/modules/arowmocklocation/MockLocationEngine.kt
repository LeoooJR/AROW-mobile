package expo.modules.arowmocklocation

import android.Manifest
import android.app.AppOpsManager
import android.content.Context
import android.content.pm.PackageManager
import android.location.Criteria
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.SystemClock
import kotlinx.coroutines.CompletableDeferred

internal object MockLocationEngine {
  private const val OWNERSHIP_PREFERENCES = "arow_mock_location"
  private const val OWNED_PROVIDERS_KEY = "owned_providers"
  private const val INJECTED_ACCURACY_METRES = 3f
  private val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
  private var ownership: MockProviderOwnership? = null
  private val ownedProviders: Set<String>
    get() = ownership?.providers ?: emptySet()
  private var pendingStart: CompletableDeferred<NativeStartResult>? = null
  private var state: NativeSnapshot = NativeStoppedSnapshot

  /** Give the service the applied state without initiating ownership recovery. */
  @Synchronized
  fun snapshot(): NativeSnapshot = state

  /** Recover durable provider claims before accepting a new operation after process death. */
  @Synchronized
  fun restore(context: Context): NativeSnapshot {
    if (ownership != null) return state
    try {
      val preferences = context.getSharedPreferences(OWNERSHIP_PREFERENCES, Context.MODE_PRIVATE)
      val recovered = preferences.getStringSet(OWNED_PROVIDERS_KEY, emptySet()).orEmpty()
        .filter { it in providers }.toSet()
      ownership = MockProviderOwnership(recovered) { claimed ->
        check(preferences.edit().putStringSet(OWNED_PROVIDERS_KEY, claimed.toSet()).commit()) {
          "Could not persist mock-provider ownership"
        }
      }
      if (ownedProviders.isNotEmpty()) {
        val error = removeProviders(context)
        state = if (error == null) NativeStoppedSnapshot else cleanupFailure(context)
      } else {
        state = NativeStoppedSnapshot
      }
    } catch (exception: Exception) {
      state = NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RETAINED)
    }
    return state
  }

  /** Expose failed readiness without losing an existing claim that still needs cleanup. */
  @Synchronized
  fun rejection(code: NativeReadinessErrorCode): NativeErrorSnapshot =
    NativeErrorSnapshot(code.executionCode, NativeProviderOwnership.fromProviders(ownedProviders))

  /** Keep a confirmed mock-provider denial distinct from an unknown AppOps result. */
  private fun mockProviderSelected(context: Context): Boolean? {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = appOps.checkOpNoThrow(
      AppOpsManager.OPSTR_MOCK_LOCATION,
      android.os.Process.myUid(),
      context.packageName,
    )
    return when (mode) {
      AppOpsManager.MODE_ALLOWED -> true
      AppOpsManager.MODE_IGNORED, AppOpsManager.MODE_ERRORED -> false
      else -> null
    }
  }

  /** Check current Android prerequisites before attempting provider installation or injection. */
  fun readiness(context: Context): NativeReadiness {
    if (mockProviderSelected(context) != true) {
      return NativeReadiness.Failed(NativeReadinessErrorCode.MOCK_PROVIDER_NOT_SELECTED)
    }

    val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val enabled = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      manager.isLocationEnabled
    } else {
      manager.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
        manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
    }
    if (!enabled) {
      return NativeReadiness.Failed(NativeReadinessErrorCode.LOCATION_SERVICES_DISABLED)
    }
    val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
    val coarse = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
    if (fine != PackageManager.PERMISSION_GRANTED && coarse != PackageManager.PERMISSION_GRANTED) {
      return NativeReadiness.Failed(NativeReadinessErrorCode.LOCATION_PERMISSION_REQUIRED)
    }
    return NativeReadiness.Ready
  }

  /** Reserve the single simulation slot before the foreground service starts. */
  @Synchronized
  fun beginStart(coordinates: MockCoordinates): CompletableDeferred<NativeStartResult> {
    val canReserveStart = state is NativeStoppedSnapshot || state is NativeErrorSnapshot
    if (!canReserveStart || ownedProviders.isNotEmpty()) {
      throw IllegalStateException("Simulation is already active")
    }
    state = NativeStartingSnapshot(coordinates)
    return CompletableDeferred<NativeStartResult>().also { pendingStart = it }
  }

  /** Write provider claims ahead of installation so a partial start remains recoverable. */
  @Synchronized
  fun activate(context: Context): Unit {
    val starting = state
    if (starting !is NativeStartingSnapshot) return
    val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    try {
      for (provider in providers) {
        checkNotNull(ownership).claim(provider)
        @Suppress("DEPRECATION")
        manager.addTestProvider(
          provider,
          false,
          provider == LocationManager.GPS_PROVIDER,
          false,
          false,
          false,
          false,
          false,
          Criteria.POWER_LOW,
          if (provider == LocationManager.GPS_PROVIDER) Criteria.ACCURACY_FINE else Criteria.ACCURACY_COARSE,
        )
        @Suppress("DEPRECATION")
        manager.setTestProviderEnabled(provider, true)
      }
      inject(context)
      val running = NativeRunningSnapshot(starting.target)
      state = running
      pendingStart?.complete(running)
      pendingStart = null
    } catch (exception: Exception) {
      fail(context, NativeErrorCode.APPLY_FAILED)
    }
  }

  /** Recheck prerequisites before each scheduled update because Android permissions can change mid-run. */
  @Synchronized
  fun refresh(context: Context, scheduleNext: () -> Unit, interrupted: (NativeErrorSnapshot) -> Unit): Unit {
    refreshSimulation(
      state,
      { readiness(context) },
      { inject(context) },
      { fail(context, it) },
      scheduleNext,
      interrupted,
    )
  }

  /** Publish the selected coordinates with fresh Android timestamps to every owned provider. */
  @Synchronized
  fun inject(context: Context): Unit {
    val current = state
    val coordinates = when (current) {
      is NativeStartingSnapshot -> current.target
      is NativeRunningSnapshot -> current.position
      else -> return
    }
    val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    for (provider in ownedProviders) {
      val fix = Location(provider).apply {
        this.latitude = coordinates.latitude
        this.longitude = coordinates.longitude
        accuracy = INJECTED_ACCURACY_METRES
        time = System.currentTimeMillis()
        elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
      }
      manager.setTestProviderLocation(provider, fix)
    }
  }

  /** Release owned resources and report whether a failed execution still has cleanup work. */
  @Synchronized
  fun fail(context: Context, code: NativeErrorCode): NativeErrorSnapshot {
    val cleanupError = removeProviders(context)
    val failure = if (cleanupError == null) {
      NativeErrorSnapshot(code, NativeProviderOwnership.fromProviders(ownedProviders))
    } else cleanupFailure(context)
    state = failure
    pendingStart?.complete(failure)
    pendingStart = null
    return failure
  }

  /** Complete pending startup and release only the providers recorded as owned by AROW. */
  @Synchronized
  fun stop(context: Context): NativeStopResult {
    restore(context)
    if (ownership == null) return NativeErrorSnapshot(NativeErrorCode.CLEANUP_FAILED, NativeProviderOwnership.RETAINED)
    val cleanupError = removeProviders(context)
    val result: NativeStopResult = if (cleanupError == null) {
      NativeStoppedSnapshot
    } else {
      cleanupFailure(context)
    }
    state = result
    pendingStart?.complete(result)
    pendingStart = null
    return result
  }

  /** Identify a confirmed change to the mock-provider selection while keeping cleanup retryable. */
  private fun cleanupFailure(context: Context): NativeErrorSnapshot =
    diagnoseCleanupFailure(ownedProviders) { mockProviderSelected(context) }

  /** Remove owned providers and leave failed removal claims available for the next stop. */
  private fun removeProviders(context: Context): NativeErrorCode? {
    return try {
      val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
      val released = ownership?.releaseAll { provider ->
        manager.removeTestProvider(provider)
      }
      if (released == true) null else NativeErrorCode.CLEANUP_FAILED
    } catch (exception: Exception) {
      NativeErrorCode.CLEANUP_FAILED
    }
  }
}
