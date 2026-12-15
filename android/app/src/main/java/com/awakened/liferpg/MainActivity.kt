package com.awakened.liferpg

import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.util.Calendar

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    setTheme(R.style.AppTheme)
    super.onCreate(null)
    dispatchWidgetRoute(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    dispatchWidgetRoute(intent)
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    try {
      AwakenedWidgetProvider.updateAll(this)
    } catch (_: Throwable) {
    }
  }

  private fun dispatchWidgetRoute(intent: Intent?) {
    val route = intent?.getStringExtra(AwakenedWidgetTheme.EXTRA_WIDGET_ROUTE)
    if (!route.isNullOrBlank()) {
      AwakenedNativeModule.setPendingWidgetRoute(route)
      intent.removeExtra(AwakenedWidgetTheme.EXTRA_WIDGET_ROUTE)
    }
  }

  override fun onResume() {
    super.onResume()
    AwakenedAlarmState.isMainActivityForeground = true
    // If an alarm is actively ringing and the user opened MainActivity directly,
    // surface the single-instance AwakenedAlarmActivity so they can Dismiss or Snooze cleanly.
    try {
      if (AwakenedAlarmPlayer.isRingingAlarm() && !AwakenedAlarmState.isAlarmScreenVisible) {
        val cal = Calendar.getInstance()
        val timeText = "%02d:%02d".format(cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE))
        startActivity(
          AwakenedScheduler.alarmActivityIntent(
            context = this,
            alarmId = AwakenedAlarmState.activeAlarmId ?: AwakenedScheduler.DEFAULT_ALARM_ID,
            title = AwakenedScheduler.savedAlarmString(this, "title", "Awakened"),
            body = AwakenedScheduler.savedAlarmString(this, "body", ""),
            snoozeLabel = AwakenedScheduler.savedAlarmString(this, "snoozeLabel", AwakenedScheduler.defaultSnoozeLabel()),
            dismissLabel = AwakenedScheduler.savedAlarmString(this, "dismissLabel", AwakenedScheduler.defaultDismissLabel()),
            timeText = timeText
          )
        )
      }
    } catch (_: Throwable) {
    }
  }

  override fun onPause() {
    AwakenedAlarmState.isMainActivityForeground = false
    super.onPause()
  }

  override fun getMainComponentName(): String = "main"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun invokeDefaultOnBackPressed() {
    if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
      if (!moveTaskToBack(false)) {
        super.invokeDefaultOnBackPressed()
      }
      return
    }
    super.invokeDefaultOnBackPressed()
  }
}
