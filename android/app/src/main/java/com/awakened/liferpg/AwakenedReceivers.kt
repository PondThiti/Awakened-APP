package com.awakened.liferpg

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Fires reminders / the daily alarm and handles dismiss & snooze actions cleanly. */
class AwakenedAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    try {
      when (intent?.action) {
        AwakenedScheduler.ACTION_REMINDER -> handleReminder(context, intent)
        AwakenedScheduler.ACTION_ALARM -> handleAlarm(context, intent)
        AwakenedScheduler.ACTION_SNOOZE -> handleSnooze(context, intent)
        AwakenedScheduler.ACTION_DISMISS -> handleDismiss(context)
      }
    } catch (_: Throwable) {
    }
  }

  private fun handleReminder(context: Context, intent: Intent) {
    val id = intent.getStringExtra(AwakenedScheduler.EXTRA_ID)
    if (id.isNullOrBlank()) {
      // Legacy numeric reminder broadcast from pre-v0.10.8: purge and ignore.
      AwakenedScheduler.cleanupLegacyArtifacts(context)
      return
    }
    // Cancelled (stale) reminders have no stored entry any more.
    val saved = AwakenedScheduler.loadReminder(context, id) ?: return
    val hour = saved.optInt("hour", 9)
    val minute = saved.optInt("minute", 0)
    val title = saved.optString("title", intent.getStringExtra(AwakenedScheduler.EXTRA_TITLE) ?: "Awakened")
    val body = saved.optString("body", intent.getStringExtra(AwakenedScheduler.EXTRA_BODY) ?: "")
    val dateKey = saved.optString("dateKey", "").ifBlank { null }
    val daysArr = saved.optJSONArray("days")
    val daysSet = mutableSetOf<Int>()
    if (daysArr != null) {
      for (i in 0 until daysArr.length()) {
        daysSet.add(daysArr.optInt(i))
      }
    }

    // Re-arm the next occurrence first (for recurring reminders) or remove expired dated one-shot.
    try {
      if (dateKey != null) {
        AwakenedScheduler.cancelItem(context, id)
      } else {
        AwakenedScheduler.armReminder(
          context = context,
          id = id,
          hour = hour,
          minute = minute,
          days = daysSet,
          dateKey = null,
          title = title,
          body = body,
          skipToday = false,
          minLeadMs = 60_000L
        )
      }
    } catch (_: Throwable) {
    }

    // Rule 1 & Rule 6: Do not stack a normal reminder notification on top of an active/same-minute alarm.
    if (AwakenedScheduler.shouldSuppressReminder(context, hour, minute)) {
      return
    }

    try {
      AwakenedScheduler.postReminderNotification(context, id, title, body)
    } catch (_: Throwable) {
    }
  }

  private fun handleAlarm(context: Context, intent: Intent) {
    val isSnooze = intent.getBooleanExtra(AwakenedScheduler.EXTRA_IS_SNOOZE, false)
    val alarmId = intent.getStringExtra(AwakenedScheduler.EXTRA_ID)
      ?: AwakenedScheduler.DEFAULT_ALARM_ID
    val title = intent.getStringExtra(AwakenedScheduler.EXTRA_TITLE)
      ?: AwakenedScheduler.savedAlarmString(context, "title", "Awakened")
    val body = intent.getStringExtra(AwakenedScheduler.EXTRA_BODY)
      ?: AwakenedScheduler.savedAlarmString(context, "body", "")
    val snoozeLabel = intent.getStringExtra(AwakenedScheduler.EXTRA_SNOOZE_LABEL)
      ?: AwakenedScheduler.savedAlarmString(
        context,
        "snoozeLabel",
        AwakenedScheduler.defaultSnoozeLabel(context)
      )
    val dismissLabel = intent.getStringExtra(AwakenedScheduler.EXTRA_DISMISS_LABEL)
      ?: AwakenedScheduler.savedAlarmString(
        context,
        "dismissLabel",
        AwakenedScheduler.defaultDismissLabel(context)
      )

    if (isSnooze) {
      // Verify the snooze wasn't cancelled by turning off or editing the alarm.
      if (!AwakenedScheduler.isSnoozeActive(context) || !AwakenedScheduler.isAlarmEnabled(context)) {
        return
      }
      AwakenedScheduler.clearSnoozeActive(context)
    } else {
      // Alarm may have been disabled: armAlarm returns "skipped" -> do not fire.
      val armStatus = try {
        AwakenedScheduler.armAlarm(context, minLeadMs = 60_000L)
      } catch (_: Throwable) {
        "skipped"
      }
      if (armStatus == "skipped") return
    }

    try {
      AwakenedScheduler.triggerAlarmPresentation(
        context = context,
        alarmId = alarmId,
        title = title,
        body = body,
        snoozeLabel = snoozeLabel,
        dismissLabel = dismissLabel
      )
    } catch (_: Throwable) {
    }
  }

  private fun handleSnooze(context: Context, intent: Intent) {
    AwakenedScheduler.snoozeActiveAlarm(
      context = context,
      alarmId = intent.getStringExtra(AwakenedScheduler.EXTRA_ID) ?: AwakenedScheduler.DEFAULT_ALARM_ID,
      title = intent.getStringExtra(AwakenedScheduler.EXTRA_TITLE),
      body = intent.getStringExtra(AwakenedScheduler.EXTRA_BODY),
      snoozeLabel = intent.getStringExtra(AwakenedScheduler.EXTRA_SNOOZE_LABEL),
      dismissLabel = intent.getStringExtra(AwakenedScheduler.EXTRA_DISMISS_LABEL)
    )
  }

  private fun handleDismiss(context: Context) {
    AwakenedScheduler.dismissActiveAlarm(context)
  }
}

/** Re-arms saved reminders + alarm after reboot, app update, time/timezone change, or exact-alarm grant. */
class AwakenedBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    try {
      when (intent?.action) {
        Intent.ACTION_BOOT_COMPLETED,
        Intent.ACTION_MY_PACKAGE_REPLACED,
        Intent.ACTION_TIME_CHANGED,
        Intent.ACTION_TIMEZONE_CHANGED,
        Intent.ACTION_DATE_CHANGED,
        AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED -> {
          AwakenedScheduler.rearmAll(context)
          AwakenedWidgetProvider.updateAll(context)
        }
      }
    } catch (_: Throwable) {
    }
  }
}
