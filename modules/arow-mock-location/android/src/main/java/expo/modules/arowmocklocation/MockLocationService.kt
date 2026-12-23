package expo.modules.arowmocklocation

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log

class MockLocationService : Service() {
  companion object {
    const val ACTION_START = "expo.modules.arowmocklocation.START"
    internal const val ACTION_STOP = "expo.modules.arowmocklocation.STOP"
    internal const val CHANNEL_ID = "arow_simulation"
    private const val NOTIFICATION_ID = 8051
    private const val REFRESH_INTERVAL_MS = 1_000L
  }

  private val handler = Handler(Looper.getMainLooper())
  private var notificationStartedAt = 0L
  private val refresh = object : Runnable {
    /** End refreshes when a readiness or injection failure interrupts the running simulation. */
    override fun run(): Unit {
      MockLocationEngine.refresh(
        this@MockLocationService,
        { handler.postDelayed(this, REFRESH_INTERVAL_MS) },
        { failure ->
          try {
            SimulationInterruptionNotification.postIfBackground(this@MockLocationService, failure)
          } finally {
            stopSelf()
          }
        },
      )
    }
  }

  /** Keep the mock-location service command-driven with no binder interface. */
  override fun onBind(intent: Intent?): IBinder? = null

  /** Keep the active notification readable after an Android configuration change. */
  override fun onConfigurationChanged(newConfig: Configuration): Unit {
    super.onConfigurationChanged(newConfig)
    if (MockLocationEngine.snapshot() !is NativeRunningSnapshot) return
    try {
      val notifications = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
      notifications.notify(
        NOTIFICATION_ID,
        ActiveSimulationNotification.build(this, CHANNEL_ID, NOTIFICATION_ID, notificationStartedAt),
      )
    } catch (exception: Exception) {
      Log.w("AROWNotification", "Could not refresh simulation notification", exception)
    }
  }

  /** Separate an explicit Stop from startup and require fresh intent after process restart. */
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (handleSimulationStopCommand(intent?.action, stopActions)) return START_NOT_STICKY

    if (intent?.action != ACTION_START) {
      stopSelf()
      return START_NOT_STICKY
    }

    try {
      promoteToForeground()
      MockLocationEngine.activate(this)
      if (MockLocationEngine.snapshot() is NativeRunningSnapshot) {
        // Clear before ticking: a delayed Start response must not erase a newer interruption.
        SimulationInterruptionNotification.clear(this)
        handler.removeCallbacks(refresh)
        handler.postDelayed(refresh, REFRESH_INTERVAL_MS)
      } else {
        stopSelf()
      }
    } catch (exception: Exception) {
      MockLocationEngine.fail(this, NativeErrorCode.START_FAILED)
      stopSelf()
    }
    return START_NOT_STICKY
  }

  private val stopActions = SimulationStopActions(
    cancelRefreshes = ::cancelLocationRefresh,
    stop = ::releaseMockProviders,
    clearInterruption = ::clearInterruptionNotification,
    reportFailure = ::postCleanupFailure,
    terminateService = ::finishStopCommand,
  )

  /** Prevent a pending tick from applying a fix during cleanup. */
  private fun cancelLocationRefresh(): Unit {
    handler.removeCallbacks(refresh)
  }

  /** Release the mock providers and return the resulting ownership state. */
  private fun releaseMockProviders(): NativeStopResult = MockLocationEngine.stop(this)

  /** Remove obsolete interruption feedback after the providers are released. */
  private fun clearInterruptionNotification(): Unit {
    SimulationInterruptionNotification.clear(this)
  }

  /** Leave a cleanup failure visible even after the service terminates. */
  private fun postCleanupFailure(failure: NativeErrorSnapshot): Unit {
    SimulationInterruptionNotification.post(this, failure)
  }

  /** Remove the active notification and end the service after an explicit Stop. */
  private fun finishStopCommand(): Unit {
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  /** Clear queued fixes and foreground resources before returning control to Android. */
  override fun onDestroy(): Unit {
    handler.removeCallbacks(refresh)
    try {
      if (MockLocationEngine.snapshot() is NativeRunningSnapshot ||
        MockLocationEngine.snapshot() is NativeStartingSnapshot) {
        MockLocationEngine.stop(this)
      }
    } finally {
      try {
        stopForeground(STOP_FOREGROUND_REMOVE)
      } finally {
        super.onDestroy()
      }
    }
  }

  /** Satisfy Android's foreground service requirements before applying a mock fix. */
  private fun promoteToForeground(): Unit {
    val notifications = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      notifications.createNotificationChannel(
        NotificationChannel(
          CHANNEL_ID,
          "Simulation de position AROW",
          NotificationManager.IMPORTANCE_LOW,
        ),
      )
    }

    if (notificationStartedAt == 0L) {
      notificationStartedAt = System.currentTimeMillis()
    }
    val notification = ActiveSimulationNotification.build(
      this,
      CHANNEL_ID,
      NOTIFICATION_ID,
      notificationStartedAt,
    )

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }
}
