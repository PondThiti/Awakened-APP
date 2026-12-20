package com.awakened.liferpg

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

/**
 * Shared in-process state for coordinating foreground suppression and single-instance alarm UI.
 */
object AwakenedAlarmState {
  @Volatile var isMainActivityForeground: Boolean = false
  @Volatile var isAlarmScreenVisible: Boolean = false
  @Volatile var activeAlarmId: String? = null
  @Volatile var lastAlarmTriggeredAtMs: Long = 0L

  fun isAlarmActiveOrVisible(): Boolean =
    isAlarmScreenVisible || AwakenedAlarmPlayer.isRingingAlarm()
}

/**
 * Single exclusive owner of alarm audio (USAGE_ALARM), alarm vibration, and alarm WakeLock.
 * Because the alarm NotificationChannel (`awakened_alarm_v4`) is explicitly silent,
 * there is NEVER double-layered audio between NotificationManager and Ringtone.
 */
object AwakenedAlarmPlayer {
  private var activeRingtone: Ringtone? = null
  private var activeVibrator: Vibrator? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var isRealAlarm: Boolean = false
  private var timeoutCallback: (() -> Unit)? = null
  private val handler = Handler(Looper.getMainLooper())
  private val stopRunnable = Runnable {
    val cb = synchronized(this) {
      val callback = timeoutCallback
      stopInternal()
      callback
    }
    try {
      cb?.invoke()
    } catch (_: Throwable) {
    }
  }

  private val VIBRATION_PATTERN = longArrayOf(0, 600, 400, 600, 400, 600)

  private fun alarmAudioAttributes(): AudioAttributes =
    AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

  private fun getVibrator(context: Context): Vibrator? {
    return try {
      if (Build.VERSION.SDK_INT >= 31) {
        val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
        vm?.defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
      }
    } catch (_: Throwable) {
      null
    }
  }

  private fun startVibration(context: Context) {
    try {
      val vibrator = getVibrator(context) ?: return
      if (!vibrator.hasVibrator()) return
      if (Build.VERSION.SDK_INT >= 33) {
        val effect = VibrationEffect.createWaveform(VIBRATION_PATTERN, 0)
        val attrs = VibrationAttributes.Builder()
          .setUsage(VibrationAttributes.USAGE_ALARM)
          .build()
        vibrator.vibrate(effect, attrs)
      } else if (Build.VERSION.SDK_INT >= 26) {
        val effect = VibrationEffect.createWaveform(VIBRATION_PATTERN, 0)
        @Suppress("DEPRECATION")
        vibrator.vibrate(effect, alarmAudioAttributes())
      } else {
        @Suppress("DEPRECATION")
        vibrator.vibrate(VIBRATION_PATTERN, 0)
      }
      activeVibrator = vibrator
    } catch (_: Throwable) {
    }
  }

  @SuppressLint("WakelockTimeout")
  private fun acquireWakeLock(context: Context, durationMs: Long) {
    try {
      releaseWakeLock()
      val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      val wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Awakened:AlarmWakeLock")
      wl.setReferenceCounted(false)
      val timeout = (if (durationMs > 0L) durationMs else 60_000L) + 5_000L
      wl.acquire(timeout)
      wakeLock = wl
    } catch (_: Throwable) {
    }
  }

  private fun releaseWakeLock() {
    try {
      val wl = wakeLock
      wakeLock = null
      if (wl != null && wl.isHeld) {
        wl.release()
      }
    } catch (_: Throwable) {
    }
  }

  private fun playRingtone(context: Context, loop: Boolean) {
    val alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
      ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
      ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    val r = RingtoneManager.getRingtone(context.applicationContext, alarmUri)
    if (r != null) {
      r.audioAttributes = alarmAudioAttributes()
      if (Build.VERSION.SDK_INT >= 28) {
        r.isLooping = loop
      }
      r.play()
      activeRingtone = r
    }
  }

  private fun stopInternal() {
    try {
      handler.removeCallbacks(stopRunnable)
    } catch (_: Throwable) {
    }
    try {
      activeRingtone?.stop()
    } catch (_: Throwable) {
    }
    activeRingtone = null
    try {
      activeVibrator?.cancel()
    } catch (_: Throwable) {
    }
    activeVibrator = null
    releaseWakeLock()
    isRealAlarm = false
    timeoutCallback = null
  }

  /** Starts a real ringing alarm (sound + vibration + partial WakeLock). */
  @Synchronized
  fun startAlarm(context: Context, durationMs: Long = 60_000L, onTimeout: (() -> Unit)? = null) {
    try {
      stopInternal()
      acquireWakeLock(context, durationMs)
      playRingtone(context, loop = true)
      startVibration(context)
      isRealAlarm = true
      timeoutCallback = onTimeout
      if (durationMs > 0L) {
        handler.postDelayed(stopRunnable, durationMs)
      }
    } catch (_: Throwable) {
    }
  }

  /** Plays a short test preview (audio only, no notification, does not mark active alarm). */
  @Synchronized
  fun playTest(context: Context, durationMs: Long = 15_000L) {
    try {
      stopInternal()
      playRingtone(context, loop = false)
      isRealAlarm = false
      timeoutCallback = null
      if (durationMs > 0L) {
        handler.postDelayed(stopRunnable, durationMs)
      }
    } catch (_: Throwable) {
    }
  }

  @Synchronized
  fun stop() {
    stopInternal()
  }

  @Synchronized
  fun isRingingAlarm(): Boolean = isRealAlarm

  @Synchronized
  fun isPlaying(): Boolean = activeRingtone?.isPlaying == true
}

/**
 * Single native scheduler for Awakened alarms and reminders.
 *
 * Guarantees:
 * - Deterministic string IDs (`alarm:daily`, `alarm:daily:snooze`, `reminder:morning`, etc.)
 * - Strict cancel-before-schedule idempotency
 * - Channel separation (`awakened_alarm_v4` silent high-importance for alarms vs `awakened_reminders` default for reminders)
 * - Legacy migration (cancels old integer IDs 1..3 and removes noisy channels awakened_alarm_v1..v3)
 * - Foreground & same-minute collision suppression
 */
object AwakenedScheduler {
  const val KIND_ALARM = "alarm"
  const val KIND_REMINDER = "reminder"

  const val CHANNEL_REMINDERS = "awakened_reminders"
  const val CHANNEL_ALARM = "awakened_alarm_v4"

  private val LEGACY_ALARM_CHANNELS = listOf(
    "awakened_alarm",
    "awakened_alarm_v2",
    "awakened_alarm_v3"
  )

  const val ACTION_REMINDER = "com.awakened.liferpg.action.REMINDER"
  const val ACTION_ALARM = "com.awakened.liferpg.action.ALARM"
  const val ACTION_SNOOZE = "com.awakened.liferpg.action.SNOOZE"
  const val ACTION_DISMISS = "com.awakened.liferpg.action.DISMISS"

  const val EXTRA_ID = "id"
  const val EXTRA_LEGACY_ID = "legacy_id"
  const val EXTRA_TITLE = "title"
  const val EXTRA_BODY = "body"
  const val EXTRA_SNOOZE_LABEL = "snoozeLabel"
  const val EXTRA_DISMISS_LABEL = "dismissLabel"
  const val EXTRA_IS_SNOOZE = "isSnooze"
  const val EXTRA_TIME_TEXT = "timeText"

  const val DEFAULT_ALARM_ID = "alarm:daily"
  const val DEFAULT_SNOOZE_ID = "alarm:daily:snooze"

  const val PREFS_SCHEDULES = "awakened_schedules"
  const val PREFS_ALARM = "awakened_alarm"

  private const val ITEM_KEY_PREFIX = "item:"
  private const val LEGACY_REMINDER_KEY_PREFIX = "reminder_"
  private const val KEY_LEGACY_MIGRATED = "__legacy_v1_migrated"

  private const val ALARM_SHOW_REQUEST_CODE = 7003
  private const val ALARM_SNOOZE_ACTION_REQUEST_CODE = 7004
  private const val ALARM_DISMISS_ACTION_REQUEST_CODE = 7005
  private const val ALARM_DELETE_ACTION_REQUEST_CODE = 7006
  private const val ALARM_ACTIVITY_REQUEST_CODE = 7007
  private const val CONTENT_REQUEST_CODE_BASE = 7200
  private const val ALARM_NOTIFICATION_ID = 9001

  private const val DEFAULT_SNOOZE_MINUTES = 10
  private const val DEFAULT_SNOOZE_LABEL = "Snooze 10 min"
  private const val DEFAULT_DISMISS_LABEL = "Dismiss"
  private const val ALARM_RING_DURATION_MS = 60_000L
  private const val COLLISION_WINDOW_MS = 120_000L

  private const val IMMUTABLE_UPDATE =
    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT

  // ---------------------------------------------------------------- deterministic IDs

  /** Deterministic cross-language FNV-1a 32-bit hash for stable requestCode / notificationId. */
  fun stableCodeForId(id: String): Int {
    return when (id) {
      DEFAULT_ALARM_ID -> 7001
      DEFAULT_SNOOZE_ID -> 7002
      "reminder:morning" -> 10101
      "reminder:noon" -> 10102
      "reminder:evening" -> 10103
      else -> {
        var hash = 0x811c9dc5.toInt()
        for (ch in id) {
          hash = hash xor ch.code
          hash *= 0x01000193
        }
        20000 + ((hash and 0x7FFFFFFF) % 980000)
      }
    }
  }

  fun notificationIdForId(id: String): Int {
    return if (id.startsWith("alarm:")) ALARM_NOTIFICATION_ID else stableCodeForId(id)
  }

  // ---------------------------------------------------------------- permissions & diagnostics

  fun canPostNotifications(context: Context): Boolean {
    return try {
      if (Build.VERSION.SDK_INT >= 33 &&
        context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
        PackageManager.PERMISSION_GRANTED
      ) {
        false
      } else {
        NotificationManagerCompat.from(context).areNotificationsEnabled()
      }
    } catch (_: Throwable) {
      false
    }
  }

  fun canScheduleExactAlarms(context: Context): Boolean {
    return try {
      if (Build.VERSION.SDK_INT >= 31) {
        alarmManager(context).canScheduleExactAlarms()
      } else {
        true
      }
    } catch (_: Throwable) {
      false
    }
  }

  fun canUseFullScreenIntent(context: Context): Boolean {
    return try {
      if (Build.VERSION.SDK_INT >= 34) {
        notificationManager(context).canUseFullScreenIntent()
      } else {
        true
      }
    } catch (_: Throwable) {
      false
    }
  }

  fun isIgnoringBatteryOptimizations(context: Context): Boolean {
    return try {
      if (Build.VERSION.SDK_INT >= 23) {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        pm?.isIgnoringBatteryOptimizations(context.packageName) == true
      } else {
        true
      }
    } catch (_: Throwable) {
      false
    }
  }

  // ---------------------------------------------------------------- time math

  private fun isoDay(cal: Calendar): Int = (cal.get(Calendar.DAY_OF_WEEK) + 5) % 7 + 1

  /**
   * Computes the next local trigger timestamp for hour:minute (and optional days ISO 1..7 or dateKey YYYY-MM-DD).
   */
  fun nextTrigger(
    hour: Int,
    minute: Int,
    days: Set<Int>,
    skipToday: Boolean,
    minLeadMs: Long,
    dateKey: String? = null
  ): Long? {
    val now = System.currentTimeMillis()
    val safeHour = hour.coerceIn(0, 23)
    val safeMinute = minute.coerceIn(0, 59)

    if (!dateKey.isNullOrBlank()) {
      val parts = dateKey.split("-")
      if (parts.size == 3) {
        val y = parts[0].toIntOrNull()
        val m = parts[1].toIntOrNull()
        val d = parts[2].toIntOrNull()
        if (y != null && m != null && d != null) {
          val cal = Calendar.getInstance()
          cal.set(Calendar.YEAR, y)
          cal.set(Calendar.MONTH, (m - 1).coerceIn(0, 11))
          cal.set(Calendar.DAY_OF_MONTH, d.coerceIn(1, 31))
          cal.set(Calendar.HOUR_OF_DAY, safeHour)
          cal.set(Calendar.MINUTE, safeMinute)
          cal.set(Calendar.SECOND, 0)
          cal.set(Calendar.MILLISECOND, 0)
          return if (cal.timeInMillis > now + minLeadMs) cal.timeInMillis else null
        }
      }
    }

    val cal = Calendar.getInstance()
    for (offset in 0..14) {
      cal.timeInMillis = now
      cal.add(Calendar.DAY_OF_YEAR, offset)
      cal.set(Calendar.HOUR_OF_DAY, safeHour)
      cal.set(Calendar.MINUTE, safeMinute)
      cal.set(Calendar.SECOND, 0)
      cal.set(Calendar.MILLISECOND, 0)
      if (offset == 0 && skipToday) continue
      if (cal.timeInMillis <= now + minLeadMs) continue
      if (days.isNotEmpty() && isoDay(cal) !in days) continue
      return cal.timeInMillis
    }
    return now + 24L * 60 * 60 * 1000
  }

  private fun formatTimeText(hour: Int, minute: Int): String =
    "%02d:%02d".format(hour.coerceIn(0, 23), minute.coerceIn(0, 59))

  // ---------------------------------------------------------------- intents & pending intents

  private fun alarmManager(context: Context): AlarmManager =
    context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  private fun notificationManager(context: Context): NotificationManager =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun mainActivityIntent(context: Context): Intent =
    Intent(context, MainActivity::class.java).apply {
      action = Intent.ACTION_MAIN
      addCategory(Intent.CATEGORY_LAUNCHER)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }

  private fun contentPendingIntent(context: Context, requestCode: Int): PendingIntent =
    PendingIntent.getActivity(context, requestCode, mainActivityIntent(context), IMMUTABLE_UPDATE)

  fun alarmActivityIntent(
    context: Context,
    alarmId: String,
    title: String,
    body: String,
    snoozeLabel: String,
    dismissLabel: String,
    timeText: String
  ): Intent =
    Intent(context, AwakenedAlarmActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or
        Intent.FLAG_ACTIVITY_SINGLE_TOP or
        Intent.FLAG_ACTIVITY_CLEAR_TOP or
        Intent.FLAG_ACTIVITY_NO_USER_ACTION
      putExtra(EXTRA_ID, alarmId)
      putExtra(EXTRA_TITLE, title)
      putExtra(EXTRA_BODY, body)
      putExtra(EXTRA_SNOOZE_LABEL, snoozeLabel)
      putExtra(EXTRA_DISMISS_LABEL, dismissLabel)
      putExtra(EXTRA_TIME_TEXT, timeText)
    }

  private fun alarmActivityPendingIntent(
    context: Context,
    alarmId: String,
    title: String,
    body: String,
    snoozeLabel: String,
    dismissLabel: String,
    timeText: String
  ): PendingIntent =
    PendingIntent.getActivity(
      context,
      ALARM_ACTIVITY_REQUEST_CODE,
      alarmActivityIntent(context, alarmId, title, body, snoozeLabel, dismissLabel, timeText),
      IMMUTABLE_UPDATE
    )

  private fun receiverIntent(context: Context, action: String, data: String): Intent =
    Intent(context, AwakenedAlarmReceiver::class.java).apply {
      this.action = action
      this.data = Uri.parse(data)
    }

  private fun reminderPendingIntent(
    context: Context,
    id: String,
    title: String? = null,
    body: String? = null
  ): PendingIntent {
    val intent = receiverIntent(context, ACTION_REMINDER, "awakened://schedule/$id").apply {
      putExtra(EXTRA_ID, id)
      if (title != null) putExtra(EXTRA_TITLE, title)
      if (body != null) putExtra(EXTRA_BODY, body)
    }
    return PendingIntent.getBroadcast(context, stableCodeForId(id), intent, IMMUTABLE_UPDATE)
  }

  private fun alarmPendingIntent(context: Context, alarmId: String = DEFAULT_ALARM_ID): PendingIntent {
    val intent = receiverIntent(context, ACTION_ALARM, "awakened://schedule/$alarmId").apply {
      putExtra(EXTRA_ID, alarmId)
      putExtra(EXTRA_IS_SNOOZE, false)
    }
    return PendingIntent.getBroadcast(context, stableCodeForId(alarmId), intent, IMMUTABLE_UPDATE)
  }

  private fun snoozeFirePendingIntent(
    context: Context,
    alarmId: String = DEFAULT_ALARM_ID,
    title: String? = null,
    body: String? = null,
    snoozeLabel: String? = null,
    dismissLabel: String? = null
  ): PendingIntent {
    val snoozeId = "$alarmId:snooze"
    val intent = receiverIntent(context, ACTION_ALARM, "awakened://schedule/$snoozeId").apply {
      putExtra(EXTRA_ID, alarmId)
      putExtra(EXTRA_IS_SNOOZE, true)
      if (title != null) putExtra(EXTRA_TITLE, title)
      if (body != null) putExtra(EXTRA_BODY, body)
      if (snoozeLabel != null) putExtra(EXTRA_SNOOZE_LABEL, snoozeLabel)
      if (dismissLabel != null) putExtra(EXTRA_DISMISS_LABEL, dismissLabel)
    }
    return PendingIntent.getBroadcast(context, stableCodeForId(snoozeId), intent, IMMUTABLE_UPDATE)
  }

  // ---------------------------------------------------------------- legacy migration

  /**
   * Cancels and purges pre-v0.10.8 numeric reminder alarms (IDs 1..3) and old noisy alarm channels
   * so users upgrading in-place never suffer ghost/duplicate alerts.
   */
  fun cleanupLegacyArtifacts(context: Context) {
    try {
      if (Build.VERSION.SDK_INT >= 26) {
        val nm = notificationManager(context)
        for (legacyChannel in LEGACY_ALARM_CHANNELS) {
          try {
            nm.deleteNotificationChannel(legacyChannel)
          } catch (_: Throwable) {
          }
        }
      }
    } catch (_: Throwable) {
    }

    try {
      val prefs = schedulePrefs(context)
      if (!prefs.getBoolean(KEY_LEGACY_MIGRATED, false)) {
        val am = alarmManager(context)
        val nm = notificationManager(context)
        for (legacyId in 1..5) {
          try {
            val legacyIntent = receiverIntent(
              context,
              ACTION_REMINDER,
              "awakened://reminder/$legacyId"
            ).apply {
              putExtra(EXTRA_ID, legacyId)
            }
            val pi = PendingIntent.getBroadcast(context, legacyId, legacyIntent, IMMUTABLE_UPDATE)
            am.cancel(pi)
            pi.cancel()
            nm.cancel(10000 + legacyId)
          } catch (_: Throwable) {
          }
        }
        // Also cancel old v0.10.7 alarm/snooze URIs ("awakened://alarm/main" & "awakened://alarm/snooze")
        try {
          val oldAlarm = PendingIntent.getBroadcast(
            context,
            7001,
            receiverIntent(context, ACTION_ALARM, "awakened://alarm/main"),
            IMMUTABLE_UPDATE
          )
          am.cancel(oldAlarm)
          oldAlarm.cancel()
        } catch (_: Throwable) {
        }
        try {
          val oldSnooze = PendingIntent.getBroadcast(
            context,
            7002,
            receiverIntent(context, ACTION_ALARM, "awakened://alarm/snooze"),
            IMMUTABLE_UPDATE
          )
          am.cancel(oldSnooze)
          oldSnooze.cancel()
        } catch (_: Throwable) {
        }

        val editor = prefs.edit()
        for (key in prefs.all.keys) {
          if (key.startsWith(LEGACY_REMINDER_KEY_PREFIX)) {
            editor.remove(key)
          }
        }
        editor.putBoolean(KEY_LEGACY_MIGRATED, true).apply()
      }
    } catch (_: Throwable) {
    }
  }

  // ---------------------------------------------------------------- storage

  private fun schedulePrefs(context: Context) =
    context.getSharedPreferences(PREFS_SCHEDULES, Context.MODE_PRIVATE)

  private fun alarmPrefs(context: Context) =
    context.getSharedPreferences(PREFS_ALARM, Context.MODE_PRIVATE)

  private fun parseDays(csv: String?): Set<Int> {
    if (csv.isNullOrBlank()) return emptySet()
    return csv.split(",").mapNotNull { it.trim().toIntOrNull() }.filter { it in 1..7 }.toSet()
  }

  fun loadReminder(context: Context, id: String): JSONObject? {
    return try {
      val raw = schedulePrefs(context).getString(ITEM_KEY_PREFIX + id, null) ?: return null
      JSONObject(raw)
    } catch (_: Throwable) {
      null
    }
  }

  fun loadAllReminders(context: Context): List<JSONObject> {
    val out = ArrayList<JSONObject>()
    try {
      for ((key, value) in schedulePrefs(context).all) {
        if (key.startsWith(ITEM_KEY_PREFIX) && value is String) {
          try {
            out.add(JSONObject(value))
          } catch (_: Throwable) {
          }
        }
      }
    } catch (_: Throwable) {
    }
    return out
  }

  fun getScheduledIds(context: Context): List<String> {
    cleanupLegacyArtifacts(context)
    val ids = mutableListOf<String>()
    for (r in loadAllReminders(context)) {
      val id = r.optString("id", "")
      if (id.isNotBlank()) ids.add(id)
    }
    val ap = alarmPrefs(context)
    if (ap.getBoolean("enabled", false)) {
      val alarmId = ap.optStringSafe("id", DEFAULT_ALARM_ID)
      ids.add(alarmId)
      if (ap.getBoolean("snoozeActive", false)) {
        ids.add("$alarmId:snooze")
      }
    }
    return ids
  }

  private fun android.content.SharedPreferences.optStringSafe(key: String, default: String): String =
    getString(key, default)?.ifBlank { default } ?: default

  // ---------------------------------------------------------------- schedule / cancel (idempotent)

  /**
   * Unified idempotent scheduling entry point. Always cancels any existing schedule for [id] first.
   * Returns "exact", "inexact", or "skipped".
   */
  @SuppressLint("ScheduleExactAlarm")
  fun scheduleItem(
    context: Context,
    id: String,
    kind: String,
    hour: Int,
    minute: Int,
    days: Set<Int>,
    dateKey: String?,
    title: String,
    body: String,
    snoozeLabel: String,
    dismissLabel: String,
    skipToday: Boolean
  ): String {
    cleanupLegacyArtifacts(context)
    ensureChannels(context)

    val safeHour = hour.coerceIn(0, 23)
    val safeMinute = minute.coerceIn(0, 59)

    return if (kind == KIND_ALARM) {
      // Idempotent: cancel existing alarm + any pending snooze + stale active notification
      cancelAlarmInternal(context, id, clearPrefs = false)

      alarmPrefs(context).edit()
        .putString("id", id)
        .putBoolean("enabled", true)
        .putInt("hour", safeHour)
        .putInt("minute", safeMinute)
        .putString("days", days.sorted().joinToString(","))
        .putString("title", title)
        .putString("body", body)
        .putString("snoozeLabel", snoozeLabel.ifBlank { defaultSnoozeLabel(context) })
        .putString("dismissLabel", dismissLabel.ifBlank { defaultDismissLabel(context) })
        .putBoolean("snoozeActive", false)
        .apply()

      armAlarm(context, minLeadMs = 0L)
    } else {
      // Idempotent: cancel existing reminder for this ID before re-arming
      cancelReminderAlarmOnly(context, id)

      val json = JSONObject()
        .put("id", id)
        .put("kind", KIND_REMINDER)
        .put("hour", safeHour)
        .put("minute", safeMinute)
        .put("days", JSONArray(days.sorted()))
        .put("dateKey", dateKey ?: "")
        .put("title", title)
        .put("body", body)
      schedulePrefs(context).edit().putString(ITEM_KEY_PREFIX + id, json.toString()).apply()

      armReminder(
        context = context,
        id = id,
        hour = safeHour,
        minute = safeMinute,
        days = days,
        dateKey = dateKey,
        title = title,
        body = body,
        skipToday = skipToday,
        minLeadMs = 0L
      )
    }
  }

  @SuppressLint("ScheduleExactAlarm")
  fun armReminder(
    context: Context,
    id: String,
    hour: Int,
    minute: Int,
    days: Set<Int>,
    dateKey: String?,
    title: String,
    body: String,
    skipToday: Boolean,
    minLeadMs: Long
  ): String {
    val triggerAt = nextTrigger(hour, minute, days, skipToday, minLeadMs, dateKey)
      ?: return "skipped"
    cancelReminderAlarmOnly(context, id)
    val pi = reminderPendingIntent(context, id, title, body)
    val am = alarmManager(context)
    val exactOk = canScheduleExactAlarms(context)
    return try {
      if (exactOk) {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
        "exact"
      } else {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
        "inexact"
      }
    } catch (_: SecurityException) {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
      "inexact"
    }
  }

  @SuppressLint("ScheduleExactAlarm")
  fun armAlarm(context: Context, minLeadMs: Long): String {
    val prefs = alarmPrefs(context)
    if (!prefs.getBoolean("enabled", false)) return "skipped"
    val alarmId = prefs.getString("id", DEFAULT_ALARM_ID) ?: DEFAULT_ALARM_ID
    val hour = prefs.getInt("hour", 7)
    val minute = prefs.getInt("minute", 0)
    val days = parseDays(prefs.getString("days", ""))
    val triggerAt = nextTrigger(hour, minute, days, false, minLeadMs) ?: return "skipped"

    val am = alarmManager(context)
    val pi = alarmPendingIntent(context, alarmId)
    am.cancel(pi)

    val exactOk = canScheduleExactAlarms(context)
    return try {
      if (exactOk) {
        val info = AlarmManager.AlarmClockInfo(
          triggerAt,
          contentPendingIntent(context, ALARM_SHOW_REQUEST_CODE)
        )
        am.setAlarmClock(info, pi)
        "exact"
      } else {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
        "inexact"
      }
    } catch (_: SecurityException) {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
      "inexact"
    }
  }

  private fun cancelReminderAlarmOnly(context: Context, id: String) {
    try {
      val pi = reminderPendingIntent(context, id)
      alarmManager(context).cancel(pi)
      pi.cancel()
    } catch (_: Throwable) {
    }
  }

  private fun cancelAlarmInternal(context: Context, alarmId: String, clearPrefs: Boolean) {
    try {
      AwakenedAlarmPlayer.stop()
      AwakenedAlarmActivity.finishActive()
      AwakenedAlarmState.activeAlarmId = null
      val am = alarmManager(context)
      val main = alarmPendingIntent(context, alarmId)
      am.cancel(main)
      main.cancel()
      val snooze = snoozeFirePendingIntent(context, alarmId)
      am.cancel(snooze)
      snooze.cancel()
      notificationManager(context).cancel(ALARM_NOTIFICATION_ID)
      AwakenedNativeModule.notifyAlarmStateChanged(false, false, null)
    } catch (_: Throwable) {
    }
    if (clearPrefs) {
      alarmPrefs(context).edit().clear().apply()
    } else {
      alarmPrefs(context).edit().putBoolean("snoozeActive", false).apply()
    }
  }

  fun cancelItem(context: Context, id: String) {
    cleanupLegacyArtifacts(context)
    if (id.startsWith("alarm:")) {
      val baseId = if (id.endsWith(":snooze")) id.removeSuffix(":snooze") else id
      if (id.endsWith(":snooze")) {
        try {
          val snooze = snoozeFirePendingIntent(context, baseId)
          alarmManager(context).cancel(snooze)
          snooze.cancel()
          alarmPrefs(context).edit().putBoolean("snoozeActive", false).apply()
        } catch (_: Throwable) {
        }
      } else {
        cancelAlarmInternal(context, baseId, clearPrefs = true)
      }
    } else {
      cancelReminderAlarmOnly(context, id)
      schedulePrefs(context).edit().remove(ITEM_KEY_PREFIX + id).apply()
      try {
        notificationManager(context).cancel(notificationIdForId(id))
      } catch (_: Throwable) {
      }
    }
  }

  fun cancelAll(context: Context) {
    cleanupLegacyArtifacts(context)
    for (id in getScheduledIds(context)) {
      cancelItem(context, id)
    }
    cancelAlarmInternal(context, DEFAULT_ALARM_ID, clearPrefs = true)
    schedulePrefs(context).edit().clear().putBoolean(KEY_LEGACY_MIGRATED, true).apply()
  }

  /**
   * Immediately stops ringing audio/vibration, releases WakeLock, clears the alarm notification,
   * and closes AwakenedAlarmActivity. Does NOT delete the recurring daily schedule.
   */
  fun dismissActiveAlarm(context: Context) {
    try {
      AwakenedAlarmPlayer.stop()
      AwakenedAlarmState.activeAlarmId = null
      notificationManager(context).cancel(ALARM_NOTIFICATION_ID)
      AwakenedAlarmActivity.finishActive()
      AwakenedNativeModule.notifyAlarmStateChanged(false, false, null)
    } catch (_: Throwable) {
    }
  }

  /**
   * Immediately clears the current alarm notification & sound, closes AwakenedAlarmActivity,
   * and schedules a single deterministic snooze alarm (+[minutes] minutes).
   */
  @SuppressLint("ScheduleExactAlarm")
  fun snoozeActiveAlarm(
    context: Context,
    alarmId: String = DEFAULT_ALARM_ID,
    title: String? = null,
    body: String? = null,
    snoozeLabel: String? = null,
    dismissLabel: String? = null,
    minutes: Int = DEFAULT_SNOOZE_MINUTES
  ) {
    dismissActiveAlarm(context)
    val safeMinutes = minutes.coerceIn(1, 60)
    val triggerAt = System.currentTimeMillis() + safeMinutes * 60_000L

    val resolvedTitle = title ?: savedAlarmString(context, "title", "Awakened")
    val resolvedBody = body ?: savedAlarmString(context, "body", "")
    val resolvedSnooze = snoozeLabel ?: savedAlarmString(context, "snoozeLabel", defaultSnoozeLabel(context))
    val resolvedDismiss = dismissLabel ?: savedAlarmString(context, "dismissLabel", defaultDismissLabel(context))

    val am = alarmManager(context)
    val oldSnooze = snoozeFirePendingIntent(context, alarmId)
    am.cancel(oldSnooze)
    oldSnooze.cancel()

    alarmPrefs(context).edit().putBoolean("snoozeActive", true).apply()

    val snoozePi = snoozeFirePendingIntent(
      context,
      alarmId,
      resolvedTitle,
      resolvedBody,
      resolvedSnooze,
      resolvedDismiss
    )
    try {
      if (canScheduleExactAlarms(context)) {
        val info = AlarmManager.AlarmClockInfo(
          triggerAt,
          contentPendingIntent(context, ALARM_SHOW_REQUEST_CODE)
        )
        am.setAlarmClock(info, snoozePi)
      } else {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, snoozePi)
      }
    } catch (_: SecurityException) {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, snoozePi)
    }
  }

  /**
   * Re-arms every stored reminder and alarm (boot, app update, time/timezone change, exact alarm grant).
   * Always cancels before arming so duplicates can never accumulate.
   */
  fun rearmAll(context: Context) {
    cleanupLegacyArtifacts(context)
    ensureChannels(context)

    for (r in loadAllReminders(context)) {
      try {
        val id = r.optString("id", "")
        if (id.isBlank()) continue
        val daysArr = r.optJSONArray("days")
        val daysSet = mutableSetOf<Int>()
        if (daysArr != null) {
          for (i in 0 until daysArr.length()) {
            daysSet.add(daysArr.optInt(i))
          }
        }
        val dateKey = r.optString("dateKey", "").ifBlank { null }
        val status = armReminder(
          context = context,
          id = id,
          hour = r.optInt("hour", 9),
          minute = r.optInt("minute", 0),
          days = daysSet,
          dateKey = dateKey,
          title = r.optString("title", "Awakened"),
          body = r.optString("body", ""),
          skipToday = false,
          minLeadMs = 0L
        )
        if (status == "skipped" && dateKey != null) {
          // Expired one-shot dated reminder: prune it cleanly
          schedulePrefs(context).edit().remove(ITEM_KEY_PREFIX + id).apply()
        }
      } catch (_: Throwable) {
      }
    }
    try {
      armAlarm(context, minLeadMs = 0L)
    } catch (_: Throwable) {
    }
  }

  // ---------------------------------------------------------------- collision & foreground guards

  /**
   * Returns true if a reminder firing right now should be suppressed to prevent
   * overlapping with an active alarm screen, ringing alarm, or same-minute alarm.
   */
  fun shouldSuppressReminder(context: Context, reminderHour: Int, reminderMinute: Int): Boolean {
    // 1. Suppress if alarm screen is currently visible or alarm is actively ringing
    if (AwakenedAlarmState.isAlarmActiveOrVisible()) return true

    // 2. Suppress if an alarm fired within the last 2 minutes
    val elapsed = System.currentTimeMillis() - AwakenedAlarmState.lastAlarmTriggeredAtMs
    if (elapsed in 0..COLLISION_WINDOW_MS) return true

    // 3. Suppress if daily alarm is enabled for today at the exact same hour:minute
    val ap = alarmPrefs(context)
    if (ap.getBoolean("enabled", false)) {
      val alarmHour = ap.getInt("hour", -1)
      val alarmMinute = ap.getInt("minute", -1)
      if (alarmHour == reminderHour && alarmMinute == reminderMinute) {
        val days = parseDays(ap.getString("days", ""))
        val todayIso = isoDay(Calendar.getInstance())
        if (days.isEmpty() || todayIso in days) {
          return true
        }
      }
    }
    return false
  }

  // ---------------------------------------------------------------- notification channels

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < 26) return
    val nm = notificationManager(context)

    // Delete legacy noisy alarm channels so old settings don't confuse users
    for (legacy in LEGACY_ALARM_CHANNELS) {
      try {
        nm.deleteNotificationChannel(legacy)
      } catch (_: Throwable) {
      }
    }

    // Channel 1: Regular Reminders (IMPORTANCE_DEFAULT, standard notification sound, NO alarm sound)
    val reminderChannel = NotificationChannel(
      CHANNEL_REMINDERS,
      AwakenedL10n.getString(context, R.string.notif_channel_reminders_name),
      NotificationManager.IMPORTANCE_DEFAULT
    ).apply {
      description = AwakenedL10n.getString(context, R.string.notif_channel_reminders_desc)
      setSound(
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_NOTIFICATION)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
      )
      enableVibration(true)
    }
    nm.createNotificationChannel(reminderChannel)

    // Channel 2: Mission Alarm (IMPORTANCE_HIGH, full-screen capable, SILENT channel
    // because AwakenedAlarmPlayer exclusively owns the single USAGE_ALARM sound & vibration)
    val alarmChannel = NotificationChannel(
      CHANNEL_ALARM,
      AwakenedL10n.getString(context, R.string.notif_channel_alarm_name),
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = AwakenedL10n.getString(context, R.string.notif_channel_alarm_desc)
      setSound(null, null)
      enableVibration(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      setBypassDnd(true)
    }
    nm.createNotificationChannel(alarmChannel)
  }

  // ---------------------------------------------------------------- notification posting

  @SuppressLint("MissingPermission")
  fun postReminderNotification(context: Context, id: String, title: String, body: String) {
    if (!canPostNotifications(context)) return
    ensureChannels(context)
    val data = AwakenedWidgetProvider.readData(context)
    val theme = AwakenedWidgetTheme.resolve(context, data)
    val rankId = data?.optString("rankId", "E")?.ifBlank { "E" } ?: "E"
    val mood = if (id.contains("evening")) "calm" else "happy"
    val largeIcon = AwakenedCharacters.renderBitmap(
      context, theme.characterId, mood, rankId, 160, theme.primaryContainer, theme.cardBorder
    )
    val notifId = notificationIdForId(id)
    val builder = NotificationCompat.Builder(context, CHANNEL_REMINDERS)
      .setSmallIcon(R.drawable.ic_stat_awakened)
      .setColor(theme.primary)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .setContentIntent(contentPendingIntent(context, CONTENT_REQUEST_CODE_BASE))
      .setAutoCancel(true)
      .setOnlyAlertOnce(true)
    if (largeIcon != null) {
      builder.setLargeIcon(largeIcon)
    }
    notificationManager(context).notify(notifId, builder.build())
  }

  /**
   * Posts the single SILENT high-priority alarm notification with fullScreenIntent + Dismiss + Snooze.
   * Does NOT play notification sound (AwakenedAlarmPlayer plays the single USAGE_ALARM stream).
   */
  @SuppressLint("MissingPermission")
  fun postAlarmNotification(
    context: Context,
    alarmId: String,
    title: String,
    body: String,
    snoozeLabel: String,
    dismissLabel: String,
    timeText: String
  ) {
    if (!canPostNotifications(context)) return
    ensureChannels(context)

    val activityPi = alarmActivityPendingIntent(
      context, alarmId, title, body, snoozeLabel, dismissLabel, timeText
    )

    val dismissIntent = receiverIntent(context, ACTION_DISMISS, "awakened://alarm/dismiss-action").apply {
      putExtra(EXTRA_ID, alarmId)
    }
    val dismissPi = PendingIntent.getBroadcast(
      context,
      ALARM_DISMISS_ACTION_REQUEST_CODE,
      dismissIntent,
      IMMUTABLE_UPDATE
    )

    val deleteIntent = receiverIntent(context, ACTION_DISMISS, "awakened://alarm/delete-action").apply {
      putExtra(EXTRA_ID, alarmId)
    }
    val deletePi = PendingIntent.getBroadcast(
      context,
      ALARM_DELETE_ACTION_REQUEST_CODE,
      deleteIntent,
      IMMUTABLE_UPDATE
    )

    val snoozeIntent = receiverIntent(context, ACTION_SNOOZE, "awakened://alarm/snooze-action").apply {
      putExtra(EXTRA_ID, alarmId)
      putExtra(EXTRA_TITLE, title)
      putExtra(EXTRA_BODY, body)
      putExtra(EXTRA_SNOOZE_LABEL, snoozeLabel)
      putExtra(EXTRA_DISMISS_LABEL, dismissLabel)
    }
    val snoozePi = PendingIntent.getBroadcast(
      context,
      ALARM_SNOOZE_ACTION_REQUEST_CODE,
      snoozeIntent,
      IMMUTABLE_UPDATE
    )

    val data = AwakenedWidgetProvider.readData(context)
    val theme = AwakenedWidgetTheme.resolve(context, data)
    val rankId = data?.optString("rankId", "E")?.ifBlank { "E" } ?: "E"
    val largeIcon = AwakenedCharacters.renderBitmap(
      context, theme.characterId, "happy", rankId, 160, theme.primaryContainer, theme.cardBorder
    )
    val builder = NotificationCompat.Builder(context, CHANNEL_ALARM)
      .setSmallIcon(R.drawable.ic_stat_awakened)
      .setColor(theme.primary)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setSilent(true)
      .setSound(null)
      .setContentIntent(activityPi)
      .setFullScreenIntent(activityPi, true)
      .setDeleteIntent(deletePi)
      .setAutoCancel(false)
      .setTimeoutAfter(ALARM_RING_DURATION_MS)
      .addAction(0, dismissLabel.ifBlank { defaultDismissLabel(context) }, dismissPi)
      .addAction(0, snoozeLabel.ifBlank { defaultSnoozeLabel(context) }, snoozePi)
    if (largeIcon != null) {
      builder.setLargeIcon(largeIcon)
    }
    notificationManager(context).notify(ALARM_NOTIFICATION_ID, builder.build())
  }

  /**
   * Triggers a single alarm presentation (ONE audio stream + ONE UI surface).
   * - If alarm screen is already visible -> suppress completely.
   * - If MainActivity is already in foreground -> open AwakenedAlarmActivity directly without
   *   posting a duplicate notification in the shade.
   * - Otherwise (background / locked / killed) -> post the single silent fullScreenIntent
   *   notification which launches AwakenedAlarmActivity over lockscreen (or heads-up if unlocked).
   */
  fun triggerAlarmPresentation(
    context: Context,
    alarmId: String,
    title: String,
    body: String,
    snoozeLabel: String,
    dismissLabel: String
  ) {
    val now = System.currentTimeMillis()
    if (AwakenedAlarmState.isAlarmScreenVisible) return
    if (AwakenedAlarmPlayer.isRingingAlarm() && (now - AwakenedAlarmState.lastAlarmTriggeredAtMs) < 5_000L) {
      return
    }

    AwakenedAlarmState.activeAlarmId = alarmId
    AwakenedAlarmState.lastAlarmTriggeredAtMs = now
    AwakenedNativeModule.notifyAlarmStateChanged(true, AwakenedAlarmState.isAlarmScreenVisible, alarmId)

    val cal = Calendar.getInstance()
    val timeText = formatTimeText(cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE))

    // Start single audio + vibration + partial WakeLock
    AwakenedAlarmPlayer.startAlarm(context, ALARM_RING_DURATION_MS) {
      dismissActiveAlarm(context)
    }

    if (AwakenedAlarmState.isMainActivityForeground) {
      // Foreground handler: open dedicated alarm screen directly; do NOT post duplicate shade notification
      try {
        notificationManager(context).cancel(ALARM_NOTIFICATION_ID)
        context.startActivity(
          alarmActivityIntent(context, alarmId, title, body, snoozeLabel, dismissLabel, timeText)
        )
      } catch (_: Throwable) {
        postAlarmNotification(context, alarmId, title, body, snoozeLabel, dismissLabel, timeText)
      }
    } else {
      // Background / Lockscreen: single silent fullScreenIntent notification (launches AwakenedAlarmActivity on lockscreen)
      if (canPostNotifications(context)) {
        postAlarmNotification(context, alarmId, title, body, snoozeLabel, dismissLabel, timeText)
      } else {
        // Fallback if user revoked POST_NOTIFICATIONS: attempt direct launch under setAlarmClock exemption
        try {
          context.startActivity(
            alarmActivityIntent(context, alarmId, title, body, snoozeLabel, dismissLabel, timeText)
          )
        } catch (_: Throwable) {
        }
      }
    }
  }

  fun defaultSnoozeLabel(context: Context? = null): String =
    if (context != null) AwakenedL10n.getString(context, R.string.alarm_snooze_label) else DEFAULT_SNOOZE_LABEL

  fun defaultDismissLabel(context: Context? = null): String =
    if (context != null) AwakenedL10n.getString(context, R.string.alarm_dismiss_label) else DEFAULT_DISMISS_LABEL

  fun savedAlarmString(context: Context, key: String, default: String): String =
    alarmPrefs(context).getString(key, default) ?: default

  fun isAlarmEnabled(context: Context): Boolean =
    alarmPrefs(context).getBoolean("enabled", false)

  fun isSnoozeActive(context: Context): Boolean =
    alarmPrefs(context).getBoolean("snoozeActive", false)

  fun clearSnoozeActive(context: Context) {
    alarmPrefs(context).edit().putBoolean("snoozeActive", false).apply()
  }
}
